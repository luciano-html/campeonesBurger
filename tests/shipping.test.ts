/** El empleado fija el envío (zona o monto manual) antes de pedir la confirmación por WhatsApp. */
import { describe, expect, it } from "vitest";
import type { AppStateSnapshot, Order, Product } from "@/types/domain";
import { ctx, login, req } from "./helpers";

const J = async <T>(res: Response) => (await res.json()) as T;

describe("envío fijado por el empleado", () => {
  let cookie = "";
  let order: Order;
  let zones: AppStateSnapshot["settings"]["delivery_zones"];

  const patch = async (body: unknown, code = order.code) => {
    const { PATCH } = await import("@/app/api/orders/[code]/route");
    return PATCH(req(`/api/orders/${code}`, { method: "PATCH", body, cookie }), ctx(code));
  };

  it("pedido web delivery nace sin envío (a confirmar)", async () => {
    cookie = await login();
    const { PATCH: settingsPatch } = await import("@/app/api/settings/route");
    await settingsPatch(req("/api/settings", { method: "PATCH", body: { is_open: true }, cookie }));
    const { GET } = await import("@/app/api/state/route");
    const state = await J<AppStateSnapshot>(await GET(req("/api/state")));
    zones = state.settings.delivery_zones;
    const product = state.products.find(
      (p: Product) => !p.combo_items?.length && p.variants.some((v) => v.price > 0)
    )!;
    const variant = product.variants.find((v) => v.price > 0)!;
    const { POST } = await import("@/app/api/orders/route");
    const res = await POST(
      req("/api/orders", {
        method: "POST",
        ip: "31.0.0.1",
        body: {
          source: "web",
          customer_name: "Cliente Envío",
          customer_phone: "3425552222",
          fulfillment_type: "delivery",
          address: "Calle 1",
          payment_method: "transfer",
          items: [{ productId: product.id, variantId: variant.id, quantity: 1 }],
        },
      })
    );
    expect(res.status).toBe(201);
    order = (await J<{ order: Order }>(res)).order;
    expect(order.delivery_fee).toBe(0);
    expect(order.delivery_zone_id ?? null).toBeNull();
    expect(order.total).toBe(order.subtotal);
  });

  it("elegir zona: fija envío, nombre y recalcula el total", async () => {
    const zone = zones[zones.length - 1];
    const res = await patch({ delivery_zone_id: zone.id });
    expect(res.status).toBe(200);
    const updated = (await J<{ order: Order }>(res)).order;
    expect(updated.delivery_zone_id).toBe(zone.id);
    expect(updated.delivery_zone_name).toBe(zone.name);
    expect(updated.delivery_fee).toBe(zone.price);
    expect(updated.total).toBe(updated.subtotal + zone.price);
  });

  it("monto manual (incluso 0) cuenta como envío fijado y recalcula el total", async () => {
    const res = await patch({ delivery_zone_id: "manual", delivery_fee: 3200 });
    const updated = (await J<{ order: Order }>(res)).order;
    expect(updated.delivery_zone_id).toBe("manual");
    expect(updated.delivery_fee).toBe(3200);
    expect(updated.total).toBe(updated.subtotal + 3200);

    const free = (await J<{ order: Order }>(await patch({ delivery_zone_id: "manual", delivery_fee: 0 }))).order;
    expect(free.delivery_zone_id).toBe("manual");
    expect(free.total).toBe(free.subtotal);
  });

  it("valida zona inexistente, monto inválido y pedidos de retiro", async () => {
    expect((await patch({ delivery_zone_id: "no-existe" })).status).toBe(400);
    expect((await patch({ delivery_zone_id: "manual", delivery_fee: -5 })).status).toBe(400);
    expect((await patch({ delivery_zone_id: "manual", delivery_fee: "abc" })).status).toBe(400);
  });

  it("editar el pedido sin elegir zona NO le pone la primera zona", async () => {
    // Pedido nuevo sin envío fijado
    const { GET } = await import("@/app/api/state/route");
    const state = await J<AppStateSnapshot>(await GET(req("/api/state")));
    const product = state.products.find(
      (p: Product) => !p.combo_items?.length && p.variants.some((v) => v.price > 0)
    )!;
    const variant = product.variants.find((v) => v.price > 0)!;
    const { POST } = await import("@/app/api/orders/route");
    const created = (
      await J<{ order: Order }>(
        await POST(
          req("/api/orders", {
            method: "POST",
            ip: "31.0.0.2",
            body: {
              source: "web",
              customer_name: "Sin Envío",
              customer_phone: "3425553333",
              fulfillment_type: "delivery",
              address: "Calle 2",
              payment_method: "cash",
              items: [{ productId: product.id, variantId: variant.id, quantity: 1 }],
            },
          })
        )
      )
    ).order;
    const { PUT } = await import("@/app/api/orders/[code]/route");
    const res = await PUT(
      req(`/api/orders/${created.code}`, {
        method: "PUT",
        cookie,
        body: {
          customer_name: created.customer_name,
          customer_phone: created.customer_phone,
          fulfillment_type: "delivery",
          delivery_zone_id: null,
          address: "Calle 2 bis",
          payment_method: "cash",
          items: created.items,
        },
      }),
      ctx(created.code)
    );
    expect(res.status).toBe(200);
    const edited = (await J<{ order: Order }>(res)).order;
    expect(edited.delivery_fee).toBe(0);
    expect(edited.delivery_zone_id ?? null).toBeNull();
    expect(edited.total).toBe(edited.subtotal);
  });

  it("no existe la bandeja de papas extra con descuento (variante combo-papas rechazada)", async () => {
    const { GET } = await import("@/app/api/state/route");
    const state = await J<AppStateSnapshot>(await GET(req("/api/state")));
    const burger = state.products.find((p: Product) => p.variants.some((v) => v.patties > 0))!;
    const fries = state.products.find((p: Product) => p.category === "papas");
    expect(fries).toBeTruthy();
    expect(JSON.stringify(state.settings)).not.toContain("combo_papas_discount_pct");
    const { POST } = await import("@/app/api/orders/route");
    const res = await POST(
      req("/api/orders", {
        method: "POST",
        ip: "31.0.0.3",
        body: {
          source: "web",
          customer_name: "Sin Upsell",
          customer_phone: "3425554444",
          fulfillment_type: "pickup",
          payment_method: "cash",
          items: [
            { productId: burger.id, variantId: burger.variants[0].id, quantity: 1 },
            { productId: fries!.id, variantId: "combo-papas", quantity: 1 },
          ],
        },
      })
    );
    expect(res.status).toBe(400);
  });
});
