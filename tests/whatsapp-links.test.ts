import { describe, expect, it } from "vitest";
import {
  buildCustomerWhatsappUrl,
  buildDesktopWhatsappUrl,
  buildOnTheWayWhatsappUrl,
  buildWebWhatsappUrl,
  parseWhatsappUrl,
} from "@/lib/whatsapp";

const order = {
  id: "abc123def456",
  code: "CB-7",
  customer_name: "Lucas Fernández",
  customer_phone: "3425592022",
  total: 13499,
  status: "pending_wsp" as const,
  payment_method: "cash" as const,
};

describe("links de WhatsApp del panel", () => {
  it("parseWhatsappUrl separa teléfono y texto de una plantilla", () => {
    const url = buildOnTheWayWhatsappUrl({ ...order, cash_tendered: 15000 });
    const { phone, text } = parseWhatsappUrl(url);
    expect(phone).toBe("5493425592022");
    expect(text).toContain("#CB-7");
    expect(text).toContain("¡Que lo disfrutes! 🍔");
  });

  it("conserva saltos de línea, acentos y símbolos al ida y vuelta", () => {
    const url = `https://wa.me/549342111?text=${encodeURIComponent("Hola & ¿qué tal?\nLínea 2 *negrita* 100%")}`;
    expect(parseWhatsappUrl(url)).toEqual({
      phone: "549342111",
      text: "Hola & ¿qué tal?\nLínea 2 *negrita* 100%",
    });
  });

  it("un link que no es wa.me devuelve vacío en vez de romper", () => {
    expect(parseWhatsappUrl("https://ejemplo.com/x")).toEqual({ phone: "", text: "" });
  });

  it("el link de escritorio usa el esquema whatsapp:// (sin página intermedia)", () => {
    const { phone, text } = parseWhatsappUrl(buildCustomerWhatsappUrl(order));
    const desktop = buildDesktopWhatsappUrl(phone, text);
    expect(desktop.startsWith("whatsapp://send?phone=5493425592022&text=")).toBe(true);
    expect(decodeURIComponent(desktop.split("&text=")[1])).toBe(text);
  });

  it("el link web va directo a web.whatsapp.com y omite text si está vacío", () => {
    expect(buildWebWhatsappUrl("549342111", "Hola")).toBe(
      "https://web.whatsapp.com/send?phone=549342111&text=Hola"
    );
    expect(buildWebWhatsappUrl("549342111", "")).toBe("https://web.whatsapp.com/send?phone=549342111");
  });

  it("limpia caracteres no numéricos del teléfono", () => {
    expect(buildDesktopWhatsappUrl("+54 9 342 111", "x")).toContain("phone=549342111&");
  });
});
