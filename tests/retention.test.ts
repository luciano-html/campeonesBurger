import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import type { AppStateSnapshot, Order } from "@/types/domain";
import { login, req } from "./helpers";

const dbFile = () => path.join(process.env.CB_DATA_DIR!, "demo-db.json");
const DAY = 24 * 3600 * 1000;

describe("limpieza de datos personales a los 30 días", () => {
  it("anonimiza pedidos y cierres viejos, conserva importes y no toca los recientes", async () => {
    const cookie = await login();
    const { GET: getState } = await import("@/app/api/state/route");
    const { POST: createOrder } = await import("@/app/api/orders/route");
    const { PATCH } = await import("@/app/api/orders/[code]/route");
    const { POST: closeCash } = await import("@/app/api/cash-closures/route");
    const { PATCH: settings } = await import("@/app/api/settings/route");
    await settings(req("/api/settings", { method: "PATCH", body: { is_open: true }, cookie }));

    const state = (await (await getState(req("/api/state"))).json()) as AppStateSnapshot;
    const p = state.products.find((x) => !x.combo_items?.length && x.variants.some((v) => v.price > 0))!;
    const v = p.variants.find((x) => x.price > 0)!;
    const make = async (name: string, phone: string, ip: string) => {
      const res = await createOrder(
        req("/api/orders", {
          method: "POST",
          ip,
          body: {
            source: "web",
            customer_name: name,
            customer_phone: phone,
            fulfillment_type: "delivery",
            address: "Calle 123",
            payment_method: "cash",
            items: [{ productId: p.id, variantId: v.id, quantity: 1 }],
          },
        })
      );
      const { order } = (await res.json()) as { order: Order };
      await PATCH(req(`/api/orders/${order.code}`, { method: "PATCH", cookie, body: { status: "completed" } }), {
        params: Promise.resolve({ code: order.code }),
      });
      return order;
    };

    const oldOrder = await make("Cliente Viejo", "3425550001", "31.0.0.1");
    await closeCash(req("/api/cash-closures", { method: "POST", cookie }));
    const recent = await make("Cliente Reciente", "3425550002", "31.0.0.2");

    // Envejece 40 días el pedido viejo y su cierre (se edita el archivo de la base local de prueba)
    const db = JSON.parse(fs.readFileSync(dbFile(), "utf-8"));
    const old = new Date(Date.now() - 40 * DAY).toISOString();
    db.orders.find((o: Order) => o.code === oldOrder.code).updated_at = old;
    db.cash_closures[0].closed_at = old;
    fs.writeFileSync(dbFile(), JSON.stringify(db));

    const { GET } = await import("@/app/api/cron/cleanup/route");
    // Sin secreto o con secreto incorrecto: no corre
    delete process.env.CRON_SECRET;
    expect((await GET(req("/api/cron/cleanup"))).status).toBe(401);
    process.env.CRON_SECRET = "cron-secret";
    const bad = new Request("https://campeonesbrg.vercel.app/api/cron/cleanup", {
      headers: { authorization: "Bearer otro" },
    });
    expect((await GET(bad)).status).toBe(401);

    const ok = await GET(
      new Request("https://campeonesbrg.vercel.app/api/cron/cleanup", {
        headers: { authorization: "Bearer cron-secret" },
      })
    );
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ ok: true, orders: 1, closures: 1 });

    const after = (await (await getState(req("/api/state", { cookie }))).json()) as AppStateSnapshot;
    const a = after.orders.find((o) => o.code === oldOrder.code)!;
    expect(a.customer_name).toBe("Cliente anonimizado");
    expect(a.customer_phone).toBe("");
    expect(a.address).toBeNull();
    expect(a.total).toBe(oldOrder.total); // importes intactos
    expect(a.items.length).toBe(oldOrder.items.length);
    const d = after.cash_closures[0].orders_detail[0];
    expect(d.customer_name).toBe("Cliente anonimizado");
    expect(d.customer_phone).toBe("");
    expect(d.total).toBe(oldOrder.total);
    expect(after.cash_closures[0].total_amount).toBe(oldOrder.total);

    // El pedido reciente no se toca
    const r = after.orders.find((o) => o.code === recent.code)!;
    expect(r.customer_name).toBe("Cliente Reciente");
    expect(r.customer_phone).toBe("3425550002");

    // Idempotente: una segunda corrida no encuentra nada más
    const again = await GET(
      new Request("https://campeonesbrg.vercel.app/api/cron/cleanup", {
        headers: { authorization: "Bearer cron-secret" },
      })
    );
    expect(await again.json()).toMatchObject({ orders: 0, closures: 0 });
  });
});

describe("política de privacidad", () => {
  it("existe, menciona el contacto y el plazo de 30 días", async () => {
    const mod = await import("@/app/privacidad/page");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const React = await import("react");
    const html = renderToStaticMarkup(React.createElement(mod.default));
    expect(html).toContain("3424365236");
    expect(html).toContain("30 días");
    expect(html).toContain("25.326");
  });
});
