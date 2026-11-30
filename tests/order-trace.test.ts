/**
 * TRAZADO COMPLETO DE UN PEDIDO: desde que el cliente lo crea hasta el cierre de caja,
 * pasando por la app del cliente (tienda + seguimiento) y la app de gestión (panel).
 * Verifica que cada dato viaje y se muestre igual de punta a punta.
 */
import { describe, expect, it } from "vitest";
import { buildCustomerWhatsappUrl } from "@/lib/whatsapp";
import { buildTrackingPath, isTrackingExpired, shortTrackingKey } from "@/lib/site";
import type { AppStateSnapshot, CashClosure, Order, Product } from "@/types/domain";
import { ctx, login, req } from "./helpers";

type Ctx = { cookie: string; state: AppStateSnapshot };
const ctxData = {} as Ctx;
const J = async <T>(res: Response) => (await res.json()) as T;


/** Elige productos simples (no combos) con precio, para armar pedidos reales. */
function pickProducts(products: Product[]): Product[] {
  return products.filter((p) => !p.combo_items?.length && p.variants.some((v) => v.price > 0));
}

async function createWebOrder(body: Record<string, unknown>, ip: string) {
  const { POST } = await import("@/app/api/orders/route");
  const res = await POST(req("/api/orders", { method: "POST", body: { source: "web", ...body }, ip }));
  return { res, data: await J<{ order: Order; error?: string }>(res) };
}

const trackingGet = async (order: Order, key = shortTrackingKey(order.id), cookie?: string) => {
  const { GET } = await import("@/app/api/orders/[code]/route");
  return GET(req(`/api/orders/${order.code}?k=${key}`, { cookie, ip: "55.5.5.5" }), ctx(order.code));
};
const adminPatch = async (code: string, body: unknown) => {
  const { PATCH } = await import("@/app/api/orders/[code]/route");
  return PATCH(req(`/api/orders/${code}`, { method: "PATCH", body, cookie: ctxData.cookie }), ctx(code));
};
const adminState = async () => {
  const { GET } = await import("@/app/api/state/route");
  return J<AppStateSnapshot>(await GET(req("/api/state", { cookie: ctxData.cookie })));
};

describe("trazado de un pedido (cliente → gestión → cierre de caja)", () => {
  // Pedido A: delivery, efectivo con vuelto, con comentario y un ingrediente quitado
  let orderA: Order;
  // Pedido B: retiro, transferencia
  let orderB: Order;
  // Pedido C: se cancela (no debe sumar en la caja)
  let orderC: Order;
  let products: Product[];

  it("0. el local está abierto y hay carta pública", async () => {
    ctxData.cookie = await login();
    const { PATCH } = await import("@/app/api/settings/route");
    await PATCH(req("/api/settings", { method: "PATCH", body: { is_open: true }, cookie: ctxData.cookie }));
    const { GET } = await import("@/app/api/state/route");
    ctxData.state = await J<AppStateSnapshot>(await GET(req("/api/state")));
    products = pickProducts(ctxData.state.products);
    expect(ctxData.state.scope).toBe("public");
    expect(ctxData.state.settings.is_open).toBe(true);
    expect(products.length).toBeGreaterThanOrEqual(2);
    // La carta pública no filtra datos privados
    expect(ctxData.state.orders).toEqual([]);
    expect(ctxData.state.cash_closures).toEqual([]);
    expect(ctxData.state.settings.admin_pin ?? "").toBe("");
    expect(JSON.stringify(ctxData.state.settings)).not.toMatch(/scrypt/);
  });

  it("1. el cliente crea el pedido: el servidor recalcula precios y deja el envío 'a confirmar'", async () => {
    const [p1, p2] = products;
    const v1 = p1.variants.find((v) => v.price > 0)!;
    const v2 = p2.variants.find((v) => v.price > 0)!;
    const removed = p1.ingredients?.[0]?.name ? [p1.ingredients[0].name] : ["Cebolla"];
    const { res, data } = await createWebOrder(
      {
        customer_name: "Cliente Traza",
        customer_phone: "3425551111",
        fulfillment_type: "delivery",
        address: "Calle Falsa 123",
        address_notes: "Timbre roto",
        payment_method: "cash",
        cash_tendered: 50000,
        delivery_zone_id: "zona-que-no-debe-aplicar",
        items: [
          { productId: p1.id, variantId: v1.id, quantity: 2, comment: "Bien cocida", removed_ingredients: removed },
          { productId: p2.id, variantId: v2.id, quantity: 1, comment: "" },
        ],
      },
      "21.0.0.1"
    );
    expect(res.status).toBe(201);
    orderA = data.order;
    const expectedSubtotal = v1.price * 2 + v2.price;
    expect(orderA.subtotal).toBe(expectedSubtotal);
    // Web: sin zona ni costo de envío (se informa por WhatsApp)
    expect(orderA.delivery_fee).toBe(0);
    expect(orderA.delivery_zone_id ?? null).toBeNull();
    expect(orderA.total).toBe(expectedSubtotal);
    expect(orderA.code).toMatch(/^CB-\d+$/);
    expect(orderA.status).toBe("pending_wsp");
    expect(orderA.wsp_requested ?? false).toBe(false);
    expect(orderA.wsp_confirmed ?? false).toBe(false);
  });

  it("1b. el cliente no puede manipular precios ni crear pedidos con datos inválidos", async () => {
    const [p1] = products;
    const v = p1.variants.find((x) => x.price > 0)!;
    const tampered = await createWebOrder(
      {
        customer_name: "Hacker",
        customer_phone: "3425552222",
        fulfillment_type: "pickup",
        payment_method: "transfer",
        items: [{ productId: p1.id, variantId: v.id, quantity: 1, unitPrice: 1, price: 1, total: 1 }],
      },
      "21.0.0.2"
    );
    expect(tampered.res.status).toBe(201);
    expect(tampered.data.order.total).toBe(v.price); // ignoró el precio mandado
    await adminPatch(tampered.data.order.code, { status: "cancelled" });

    const empty = await createWebOrder(
      { customer_name: "X", customer_phone: "3425553333", fulfillment_type: "pickup", payment_method: "cash", items: [] },
      "21.0.0.3"
    );
    expect(empty.res.status).toBe(400);
    const noAddress = await createWebOrder(
      { customer_name: "X", customer_phone: "3425554444", fulfillment_type: "delivery", payment_method: "cash", items: [{ productId: p1.id, variantId: v.id, quantity: 1 }] },
      "21.0.0.4"
    );
    expect(noAddress.res.status).toBe(400);
  });

  it("2. todo lo que cargó el cliente quedó guardado (panel lo ve idéntico)", async () => {
    const state = await adminState();
    expect(state.scope).toBe("admin");
    const stored = state.orders.find((o) => o.code === orderA.code)!;
    expect(stored).toBeTruthy();
    expect(stored.customer_name).toBe("Cliente Traza");
    expect(stored.customer_phone).toBe("3425551111");
    expect(stored.address).toBe("Calle Falsa 123");
    expect(stored.address_notes).toBe("Timbre roto");
    expect(stored.payment_method).toBe("cash");
    expect(stored.cash_tendered).toBe(50000);
    expect(stored.items).toHaveLength(2);
    expect(stored.items[0].comment).toContain("Bien cocida");
    expect(stored.items[0].quantity).toBe(2);
    expect(stored.items[0].removed_ingredients?.length).toBe(1);
    expect(stored.items[0].unitPrice).toBeGreaterThan(0);
    expect(stored.whatsapp_message).toContain(orderA.code);
    expect(stored.whatsapp_message).toMatch(/envío a confirmar|a confirmar/i);
    expect(stored.total).toBe(orderA.total);
    expect(stored.source).toBe("web");
  });

  it("3. seguimiento del cliente: con llave muestra el pedido; sin llave o con llave mala, 404", async () => {
    const ok = await trackingGet(orderA);
    expect(ok.status).toBe(200);
    const body = await J<{ order: Order; settings: Record<string, unknown> }>(ok);
    expect(body.order.code).toBe(orderA.code);
    expect(body.order.total).toBe(orderA.total);
    expect(body.order.items.map((i) => i.name)).toEqual(orderA.items.map((i) => i.name));
    expect(body.order.status).toBe("pending_wsp");
    expect(body.order.delivery_fee).toBe(0); // la pantalla muestra "A confirmar por WhatsApp"
    expect(JSON.stringify(body.settings)).not.toMatch(/admin_pin|scrypt/);

    expect((await trackingGet(orderA, "")).status).toBe(404);
    expect((await trackingGet(orderA, "000000000000")).status).toBe(404);
    // El código correlativo solo no alcanza
    const { GET } = await import("@/app/api/orders/[code]/route");
    expect((await GET(req(`/api/orders/${orderA.code}`, { ip: "56.6.6.6" }), ctx(orderA.code))).status).toBe(404);
    // Ruta amigable del link
    expect(buildTrackingPath(orderA.code, orderA.id)).toBe(`/p/${orderA.code}/${shortTrackingKey(orderA.id)}`);
  });

  it("4. panel: el pedido aparece en pendientes (sin confirmar) y primero en la cola", async () => {
    const state = await adminState();
    const pending = state.orders.filter((o) => o.status === "pending_wsp" && !o.wsp_confirmed);
    expect(pending.map((o) => o.code)).toContain(orderA.code);
  });

  it("5. flujo WSP: botón 1 (pedido de confirmación) y botón 2 (venta confirmada + link)", async () => {
    // Mensaje 1: pide confirmar, sin link
    const url1 = buildCustomerWhatsappUrl({ ...orderA, wsp_confirmed: false });
    const msg1 = decodeURIComponent(url1.split("?text=")[1]);
    expect(url1).toContain("wa.me/5493425551111");
    expect(msg1).toContain(orderA.code);
    expect(msg1).not.toContain("/p/");

    const r1 = await adminPatch(orderA.code, { wsp_requested: true });
    expect(r1.status).toBe(200);
    expect((await J<{ order: Order }>(r1)).order.wsp_requested).toBe(true);

    // Mensaje 2: confirmado, con link de seguimiento válido
    const r2 = await adminPatch(orderA.code, { wsp_confirmed: true });
    expect((await J<{ order: Order }>(r2)).order.wsp_confirmed).toBe(true);
    const after = (await adminState()).orders.find((o) => o.code === orderA.code)!;
    expect(after.wsp_requested).toBe(true);
    expect(after.wsp_confirmed).toBe(true);
    const url2 = buildCustomerWhatsappUrl(after, { confirmed: true });
    const msg2 = decodeURIComponent(url2.split("?text=")[1]);
    const link = /https:\/\/campeonesbrg\.vercel\.app(\/p\/[^\s]+)/.exec(msg2)?.[1];
    expect(link).toBe(buildTrackingPath(orderA.code, orderA.id));
    // El link del mensaje realmente abre el pedido
    const key = link!.split("/").pop()!;
    expect((await trackingGet(orderA, key)).status).toBe(200);
  });

  it("6. cocina: pasa a preparando y el cliente lo ve; datos de comanda completos", async () => {
    expect((await adminPatch(orderA.code, { status: "preparing" })).status).toBe(200);
    const seen = await J<{ order: Order }>(await trackingGet(orderA));
    expect(seen.order.status).toBe("preparing");
    // Datos que imprime la comanda de 80 mm
    const o = (await adminState()).orders.find((x) => x.code === orderA.code)!;
    expect(o.code).toBe(orderA.code);
    expect(o.customer_name).toBe("Cliente Traza");
    expect(o.address).toBe("Calle Falsa 123");
    expect(o.items[0].comment).toContain("Bien cocida");
    expect(o.items.reduce((s, i) => s + i.patties * i.quantity, 0)).toBeGreaterThanOrEqual(0);
    expect(o.total).toBe(orderA.total);
  });

  it("7. entrega: delivery pasa por 'en reparto' y retiro por 'para entregar'; ambos terminan completados", async () => {
    // Pedido B (retiro / transferencia): mismo recorrido completo
    const [, p2] = products;
    const v2 = p2.variants.find((v) => v.price > 0)!;
    const created = await createWebOrder(
      {
        customer_name: "Cliente Retiro",
        customer_phone: "3425556666",
        fulfillment_type: "pickup",
        payment_method: "transfer",
        items: [{ productId: p2.id, variantId: v2.id, quantity: 3, comment: "" }],
      },
      "22.0.0.1"
    );
    expect(created.res.status).toBe(201);
    orderB = created.data.order;
    expect(orderB.delivery_fee).toBe(0);
    expect(orderB.total).toBe(v2.price * 3);
    await adminPatch(orderB.code, { wsp_requested: true });
    await adminPatch(orderB.code, { wsp_confirmed: true });
    await adminPatch(orderB.code, { status: "preparing" });
    await adminPatch(orderB.code, { status: "ready_pickup" });
    expect(((await J<{ order: Order }>(await trackingGet(orderB))).order).status).toBe("ready_pickup");
    await adminPatch(orderB.code, { status: "completed" });

    // Pedido A (delivery)
    await adminPatch(orderA.code, { status: "delivering" });
    expect(((await J<{ order: Order }>(await trackingGet(orderA))).order).status).toBe("delivering");
    await adminPatch(orderA.code, { status: "completed" });
    const done = await J<{ order: Order }>(await trackingGet(orderA));
    expect(done.order.status).toBe("completed");

    // Pedido C: se cancela
    const c = await createWebOrder(
      {
        customer_name: "Cliente Cancelado",
        customer_phone: "3425557777",
        fulfillment_type: "pickup",
        payment_method: "cash",
        items: [{ productId: products[0].id, variantId: products[0].variants.find((v) => v.price > 0)!.id, quantity: 1 }],
      },
      "23.0.0.1"
    );
    orderC = c.data.order;
    await adminPatch(orderC.code, { status: "cancelled" });

    // Estado inválido rechazado
    expect((await adminPatch(orderA.code, { status: "volando" })).status).toBe(400);
    expect((await adminPatch("CB-999999", { status: "completed" })).status).toBe(404);
  });

  it("7b. el link de seguimiento vence 4 horas después de entregado", async () => {
    const o = (await adminState()).orders.find((x) => x.code === orderA.code)!;
    const finished = Date.parse(o.updated_at);
    expect(isTrackingExpired(o, finished + 3 * 3600 * 1000)).toBe(false);
    expect(isTrackingExpired(o, finished + 4 * 3600 * 1000 + 1000)).toBe(true);
  });

  let closure: CashClosure;
  it("8. cierre de caja: suma exacta, desglose y detalle, sin pedidos cancelados", async () => {
    const before = await adminState();
    const deliveredOpen = before.orders.filter((o) => o.status === "completed" && !o.closure_id);
    expect(deliveredOpen.map((o) => o.code).sort()).toEqual([orderA.code, orderB.code].sort());

    const { POST } = await import("@/app/api/cash-closures/route");
    const res = await POST(req("/api/cash-closures", { method: "POST", cookie: ctxData.cookie }));
    expect(res.status).toBe(201);
    closure = (await J<{ closure: CashClosure }>(res)).closure;

    const A = before.orders.find((o) => o.code === orderA.code)!;
    const B = before.orders.find((o) => o.code === orderB.code)!;
    expect(closure.orders_count).toBe(2);
    expect(closure.total_amount).toBe(A.total + B.total);
    expect(closure.cash_amount).toBe(A.total); // A: efectivo
    expect(closure.transfer_amount).toBe(B.total); // B: transferencia
    expect(closure.cash_amount + closure.transfer_amount).toBe(closure.total_amount);
    expect(closure.delivery_fees_total).toBe(A.delivery_fee + B.delivery_fee);

    // Detalle por pedido: mismos datos que vio el cliente y el panel
    const dA = closure.orders_detail.find((d) => d.code === orderA.code)!;
    expect(dA.total).toBe(A.total);
    expect(dA.customer_name).toBe("Cliente Traza");
    expect(dA.customer_phone).toBe("3425551111");
    expect(dA.address).toBe("Calle Falsa 123");
    expect(dA.payment_method).toBe("cash");
    expect(dA.cash_tendered).toBe(50000);
    expect(dA.items[0].comment).toContain("Bien cocida");
    expect(closure.orders_detail.map((d) => d.code)).not.toContain(orderC.code);

    // Resumen de productos: cantidades e ingresos coinciden con los pedidos
    const unitsInOrders = [A, B].flatMap((o) => o.items).reduce((s, i) => s + i.quantity, 0);
    expect(closure.items_summary.reduce((s, i) => s + i.quantity, 0)).toBe(unitsInOrders);
    const revenue = [A, B].flatMap((o) => o.items).reduce((s, i) => s + i.unitPrice * i.quantity, 0);
    expect(closure.items_summary.reduce((s, i) => s + i.revenue, 0)).toBe(revenue);

    // Insumos
    const patties = [A, B].flatMap((o) => o.items).reduce((s, i) => s + i.patties * i.quantity, 0);
    expect(closure.supplies_summary?.total_patties).toBe(patties);
    expect(closure.id).toMatch(/^CAJA-/);
  });

  it("8b. los pedidos quedan marcados con el cierre; no se cierran dos veces; el panel lo muestra", async () => {
    const state = await adminState();
    for (const code of [orderA.code, orderB.code]) {
      expect(state.orders.find((o) => o.code === code)!.closure_id).toBe(closure.id);
    }
    expect(state.orders.find((o) => o.code === orderC.code)!.closure_id ?? null).toBeNull();
    expect(state.cash_closures[0].id).toBe(closure.id);
    expect(state.cash_closures[0].total_amount).toBe(closure.total_amount);

    const { POST } = await import("@/app/api/cash-closures/route");
    const again = await POST(req("/api/cash-closures", { method: "POST", cookie: ctxData.cookie }));
    expect(again.status).toBe(400); // nada pendiente de cierre
    // Sin sesión no se puede cerrar la caja ni leer los cierres
    expect((await POST(req("/api/cash-closures", { method: "POST" }))).status).toBe(401);
    const { GET } = await import("@/app/api/state/route");
    expect((await J<AppStateSnapshot>(await GET(req("/api/state")))).cash_closures).toEqual([]);
  });

  it("9. invariante: el MISMO total en cliente, panel, mensaje de WhatsApp y cierre", async () => {
    const client = (await J<{ order: Order }>(await trackingGet(orderA))).order;
    const panel = (await adminState()).orders.find((o) => o.code === orderA.code)!;
    const inClosure = closure.orders_detail.find((d) => d.code === orderA.code)!;
    expect(new Set([client.total, panel.total, inClosure.total, orderA.total]).size).toBe(1);
    expect(client.items.length).toBe(inClosure.items.length);
  });
});
