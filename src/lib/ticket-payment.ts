import type { Order } from "@/types/domain";

/**
 * Qué se imprime sobre el pago en la comanda (para que el repartidor no tenga que preguntar):
 * - Efectivo: el total de la venta a cobrar.
 * - Transferencia: "PAGADO" apenas el pedido salió de Pendiente (el empleado ya confirmó la venta, o
 *   sea que el cliente mandó el comprobante). Si todavía está en Pendiente no se puede dar por pagado.
 * - Cancelado: no se imprime nada de pago.
 */
export type TicketPayment =
  | { kind: "cash"; total: number }
  | { kind: "paid" }
  | { kind: "transfer_unconfirmed" }
  | null;

export function getTicketPayment(
  order: Pick<Order, "payment_method" | "status" | "total">
): TicketPayment {
  if (order.status === "cancelled") return null;
  if (order.payment_method === "cash") return { kind: "cash", total: order.total };
  return order.status === "pending_wsp" ? { kind: "transfer_unconfirmed" } : { kind: "paid" };
}
