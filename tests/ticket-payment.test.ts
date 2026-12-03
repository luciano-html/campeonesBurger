import { describe, expect, it } from "vitest";
import { getTicketPayment } from "@/lib/ticket-payment";

describe("pago en la comanda", () => {
  it("efectivo: muestra solo el total de la venta", () => {
    expect(getTicketPayment({ payment_method: "cash", status: "preparing", total: 18499 })).toEqual({
      kind: "cash",
      total: 18499,
    });
  });

  it("efectivo: el total se muestra aunque siga pendiente", () => {
    expect(getTicketPayment({ payment_method: "cash", status: "pending_wsp", total: 5000 })).toEqual({
      kind: "cash",
      total: 5000,
    });
  });

  it("transferencia que ya salió de Pendiente: pagado", () => {
    for (const status of ["preparing", "ready_pickup", "delivering", "completed"] as const) {
      expect(getTicketPayment({ payment_method: "transfer", status, total: 100 })).toEqual({ kind: "paid" });
    }
  });

  it("transferencia todavía pendiente: sin confirmar, no pagado", () => {
    expect(getTicketPayment({ payment_method: "transfer", status: "pending_wsp", total: 100 })).toEqual({
      kind: "transfer_unconfirmed",
    });
  });

  it("pedido cancelado: no muestra pago", () => {
    expect(getTicketPayment({ payment_method: "transfer", status: "cancelled", total: 100 })).toBeNull();
    expect(getTicketPayment({ payment_method: "cash", status: "cancelled", total: 100 })).toBeNull();
  });
});
