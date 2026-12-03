import type { Order } from "@/types/domain";

/**
 * Qué se imprime sobre el pago en la comanda (para que el repartidor no tenga que preguntar):
 * - Efectivo: el total de la venta a cobrar.
 * - Transferencia: siempre "PAGADO" (no se imprime nada de "sin confirmar").
 * - Cancelado: no se imprime nada de pago.
 */
export type TicketPayment =
  | { kind: "cash"; total: number }
  | { kind: "paid" }
  | null;

export function getTicketPayment(
  order: Pick<Order, "payment_method" | "status" | "total">
): TicketPayment {
  if (order.status === "cancelled") return null;
  if (order.payment_method === "cash") return { kind: "cash", total: order.total };
  return { kind: "paid" };
}
