import { formatARS } from "@/lib/format";
import { describe, expect, it } from "vitest";
import { getDeliveryFromPrice } from "@/lib/delivery";
import { createSessionToken, pinVersionOf, verifySessionToken } from "@/lib/admin-auth";
import { hashPin, matchesTrackingToken, sanitizeText, verifyPin } from "@/lib/security";
import { buildTrackingUrl, isTrackingExpired, TRACKING_LINK_TTL_MS } from "@/lib/site";
import { buildCustomerWhatsappUrl, buildOnTheWayWhatsappUrl, normalizeArgentinePhone } from "@/lib/whatsapp";

describe("envío 'desde'", () => {
  it("usa el precio mínimo de las zonas", () => {
    expect(
      getDeliveryFromPrice({
        delivery_fee: 9999,
        delivery_zones: [
          { id: "a", name: "A", price: 2500 },
          { id: "b", name: "B", price: 1500 },
        ],
      })
    ).toBe(1500);
  });
  it("sin zonas usa el costo base", () => {
    expect(getDeliveryFromPrice({ delivery_fee: 1500, delivery_zones: [] })).toBe(1500);
  });
});

describe("PIN", () => {
  it("guarda hasheado y verifica", async () => {
    const hash = await hashPin("secreto-123");
    expect(hash.startsWith("scrypt$")).toBe(true);
    expect(hash).not.toContain("secreto-123");
    expect((await verifyPin("secreto-123", hash)).ok).toBe(true);
    expect((await verifyPin("otro-pin", hash)).ok).toBe(false);
  });
  it("detecta PIN viejo en texto plano para migrarlo", async () => {
    expect(await verifyPin("2022", "2022")).toEqual({ ok: true, legacy: true });
  });
});

describe("token de sesión", () => {
  const version = pinVersionOf("hash-guardado");
  it("es válido hasta que vence", () => {
    const now = 1_000_000;
    const token = createSessionToken(version, now);
    expect(verifySessionToken(token, version, now + 1000)).toBe(true);
    expect(verifySessionToken(token, version, now + 6 * 3600 * 1000 + 1)).toBe(false);
  });
  it("deja de valer si cambia el PIN o se altera el token", () => {
    const token = createSessionToken(version);
    expect(verifySessionToken(token, pinVersionOf("otro-hash"))).toBe(false);
    const [exp, mac] = token.split(".");
    expect(verifySessionToken(`${Number(exp) + 99999999}.${mac}`, version)).toBe(false);
    expect(verifySessionToken("basura", version)).toBe(false);
    expect(verifySessionToken("", version)).toBe(false);
  });
  it("no contiene el PIN", () => {
    expect(createSessionToken(pinVersionOf("2022"))).not.toContain("2022");
  });
});

describe("seguimiento", () => {
  const order = { id: "c59beae9-f845-4a11-8b3e-0a1b2c3d4e5f", code: "CB-132" };
  it("arma el link con la llave corta y valida el token", () => {
    expect(buildTrackingUrl(order)).toBe("https://campeonesbrg.vercel.app/p/CB-132/c59beae9f845");
    expect(matchesTrackingToken("c59beae9f845", order.id)).toBe(true);
    expect(matchesTrackingToken(order.id, order.id)).toBe(true);
    expect(matchesTrackingToken("000000000000", order.id)).toBe(false);
    expect(matchesTrackingToken("", order.id)).toBe(false);
  });
  it("vence 4 horas después de entregado", () => {
    const finished = new Date("2026-01-01T12:00:00Z").getTime();
    const o = { status: "completed", updated_at: new Date(finished).toISOString() };
    expect(isTrackingExpired(o, finished + TRACKING_LINK_TTL_MS - 1)).toBe(false);
    expect(isTrackingExpired(o, finished + TRACKING_LINK_TTL_MS + 1)).toBe(true);
    expect(isTrackingExpired({ ...o, status: "preparing" }, finished + 99 * TRACKING_LINK_TTL_MS)).toBe(
      false
    );
  });
});

describe("WhatsApp", () => {
  it("normaliza teléfonos argentinos", () => {
    expect(normalizeArgentinePhone("3425661254")).toBe("5493425661254");
    expect(normalizeArgentinePhone("0342 15 566-1254")).toBe("5493425661254");
    expect(normalizeArgentinePhone("+54 9 342 566 1254")).toBe("5493425661254");
  });
  const base = {
    id: "c59beae9-f845-4a11-8b3e-0a1b2c3d4e5f",
    code: "CB-132",
    customer_name: "Lucho",
    customer_phone: "3425661254",
    total: 10000,
    status: "pending_wsp" as const,
  };
  const text = (url: string) => decodeURIComponent(url.split("?text=")[1]);
  const shipped = {
    ...base,
    fulfillment_type: "delivery" as const,
    subtotal: 10000,
    delivery_fee: 2500,
    delivery_zone_id: "norte",
    delivery_zone_name: "Norte",
    total: 12500,
  };
  it("mensaje 1 pide confirmación, trae el desglose con envío y no trae el link", () => {
    const msg = text(buildCustomerWhatsappUrl(shipped));
    expect(msg).toContain("CB-132");
    expect(msg).toContain("Productos");
    expect(msg).toContain("Envío (Norte)");
    expect(msg).toContain("Total");
    expect(msg).not.toContain("aparte");
    expect(msg).not.toContain("si corresponde");
    expect(msg).not.toContain("/p/");
  });
  it("transferencia: pide transferir el TOTAL con envío al alias y mandar comprobante", () => {
    const msg = text(
      buildCustomerWhatsappUrl(
        { ...shipped, payment_method: "transfer" },
        { transferAlias: "campeones.burger" }
      )
    );
    expect(msg).toContain("Transferí");
    expect(msg).toContain("campeones.burger");
    expect(msg).toContain(formatARS(12500));
    expect(msg).toContain("comprobante");
    expect(msg).not.toContain("/p/");
  });
  it("mensaje confirmado con envío: desglose + link de seguimiento", () => {
    const msg = text(buildCustomerWhatsappUrl(shipped, { confirmed: true }));
    expect(msg).toContain("Envío (Norte)");
    expect(msg).toContain("/p/CB-132/");
  });
  it("reenviar link: solo el seguimiento, sin desglose ni alias", () => {
    const msg = text(
      buildCustomerWhatsappUrl(
        { ...shipped, payment_method: "transfer" },
        { confirmed: true, trackingOnly: true, transferAlias: "campeones.burger" }
      )
    );
    expect(msg).toContain("/p/CB-132/");
    expect(msg).not.toContain("campeones.burger");
    expect(msg).not.toContain("Productos");
    expect(msg).toContain("confirmado");
    expect(msg).not.toContain("Transferí");
  });
  it("aviso de salió el cadete: en efectivo recuerda el total y el vuelto", () => {
    const cash = text(
      buildOnTheWayWhatsappUrl({ ...shipped, payment_method: "cash", cash_tendered: 15000 })
    );
    expect(cash).toContain("#CB-132");
    expect(cash).toContain("cadete");
    expect(cash).toContain("disfrutes");
    expect(cash).toContain(formatARS(12500));
    expect(cash).toContain(formatARS(2500));
    const transfer = text(buildOnTheWayWhatsappUrl({ ...shipped, payment_method: "transfer" }));
    expect(transfer).toContain("disfrutes");
    expect(transfer).not.toContain("efectivo");
  });
  it("retiro: sin desglose de envío", () => {
    const msg = text(
      buildCustomerWhatsappUrl({ ...base, fulfillment_type: "pickup", subtotal: 10000, delivery_fee: 0 })
    );
    expect(msg).not.toContain("Envío");
  });
  it("efectivo: no menciona alias", () => {
    const msg = text(
      buildCustomerWhatsappUrl(
        { ...base, payment_method: "cash" },
        { transferAlias: "campeones.burger" }
      )
    );
    expect(msg).not.toContain("campeones.burger");
  });
  it("pedido cargado a mano (mostrador) con transferencia: el alias viaja con la confirmación", () => {
    const msg = text(
      buildCustomerWhatsappUrl(
        { ...base, payment_method: "transfer", source: "pos" },
        { confirmed: true, transferAlias: "campeones.burger" }
      )
    );
    expect(msg).toContain("campeones.burger");
    expect(msg).toContain("/p/CB-132/");
  });
  it("pedido web confirmado con transferencia: también lleva el alias", () => {
    const msg = text(
      buildCustomerWhatsappUrl(
        { ...base, payment_method: "transfer", source: "web" },
        { confirmed: true, transferAlias: "campeones.burger" }
      )
    );
    expect(msg).toContain("campeones.burger");
    expect(msg).toContain("/p/CB-132/");
  });
  it("confirmado con efectivo: sin alias", () => {
    const msg = text(
      buildCustomerWhatsappUrl(
        { ...base, payment_method: "cash", source: "pos" },
        { confirmed: true, transferAlias: "campeones.burger" }
      )
    );
    expect(msg).not.toContain("campeones.burger");
  });
  it("mensaje 2 trae el link de seguimiento", () => {
    const msg = text(buildCustomerWhatsappUrl(base, { confirmed: true }));
    expect(msg).toContain("https://campeonesbrg.vercel.app/p/CB-132/c59beae9f845");
  });
});

describe("sanitizeText", () => {
  it("recorta y limpia", () => {
    expect(sanitizeText("  hola  ", 10)).toBe("hola");
    expect(sanitizeText("x".repeat(50), 10).length).toBeLessThanOrEqual(10);
    expect(sanitizeText(undefined, 10)).toBe("");
  });
});
