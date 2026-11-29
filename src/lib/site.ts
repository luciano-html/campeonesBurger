/**
 * Dirección pública de la tienda, para links que salen de la app (WhatsApp).
 * Se puede cambiar sin tocar código con `NEXT_PUBLIC_SITE_URL` (p. ej. al pasar a dominio propio).
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://campeonesbrg.vercel.app"
).replace(/\/+$/, "");

/** Link de seguimiento con su token: abre el pedido directo, sin pedir datos. */
export function buildTrackingUrl(order: { code: string; id: string }): string {
  return `${SITE_URL}/p/${encodeURIComponent(order.code)}?k=${encodeURIComponent(order.id)}`;
}
