import type { CashClosureOrderDetail, Order } from "@/types/domain";

/** Días que se guardan los datos personales del cliente después de la entrega. */
export const CUSTOMER_DATA_RETENTION_DAYS = 30;
export const ANONYMOUS_CUSTOMER_NAME = "Cliente anonimizado";
export const ANONYMIZED_MESSAGE = "(datos del cliente eliminados)";

export function retentionCutoff(now: number = Date.now(), days = CUSTOMER_DATA_RETENTION_DAYS): string {
  return new Date(now - days * 24 * 60 * 60 * 1000).toISOString();
}

/** `true` si el pedido todavía tiene datos personales que borrar. */
export function hasPersonalData(entry: { customer_name: string; customer_phone?: string | null; address?: string | null }): boolean {
  return (
    entry.customer_name !== ANONYMOUS_CUSTOMER_NAME ||
    Boolean(entry.customer_phone) ||
    Boolean(entry.address)
  );
}

/** Borra nombre, teléfono y dirección. Conserva productos, importes y medio de pago (contabilidad). */
export function anonymizeOrder<T extends Pick<Order, "customer_name" | "customer_phone" | "address" | "address_notes" | "whatsapp_message">>(
  order: T
): T {
  return {
    ...order,
    customer_name: ANONYMOUS_CUSTOMER_NAME,
    customer_phone: "",
    address: null,
    address_notes: null,
    whatsapp_message: ANONYMIZED_MESSAGE,
  };
}

export function anonymizeClosureDetail(detail: CashClosureOrderDetail): CashClosureOrderDetail {
  return {
    ...detail,
    customer_name: ANONYMOUS_CUSTOMER_NAME,
    customer_phone: "",
    address: null,
    address_notes: null,
  };
}
