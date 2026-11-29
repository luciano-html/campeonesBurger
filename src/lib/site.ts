/**
 * Dirección pública de la tienda y links de seguimiento de pedidos.
 * La dirección se puede cambiar sin tocar código con `NEXT_PUBLIC_SITE_URL`
 * (p. ej. al pasar a dominio propio).
 */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://campeonesbrg.vercel.app"
).replace(/\/+$/, "");

/** El link deja de mostrar el pedido 4 horas después de entregado (o cancelado). */
export const TRACKING_LINK_TTL_MS = 4 * 60 * 60 * 1000;

/**
 * Llave corta del link: los primeros 12 caracteres hex del `id` (UUID v4 aleatorio),
 * 48 bits al azar. Con el límite de intentos fallidos por IP no se puede adivinar.
 * Es idempotente: aplicada sobre una llave corta devuelve la misma llave.
 */
export function shortTrackingKey(idOrKey: string): string {
  return idOrKey.replace(/-/g, "").slice(0, 12).toLowerCase();
}

/** Ruta relativa de seguimiento: `/p/CB-132/c59beae9f845`. */
export function buildTrackingPath(code: string, idOrKey: string): string {
  return `/p/${encodeURIComponent(code)}/${shortTrackingKey(idOrKey)}`;
}

/** Link absoluto para mandar por WhatsApp. */
export function buildTrackingUrl(order: { code: string; id: string }): string {
  return `${SITE_URL}${buildTrackingPath(order.code, order.id)}`;
}

/** `true` si el pedido ya se entregó (o canceló) hace más de 4 horas. */
export function isTrackingExpired(
  order: { status: string; updated_at?: string | null },
  now: number = Date.now()
): boolean {
  if (order.status !== "completed" && order.status !== "cancelled") return false;
  const finishedAt = Date.parse(order.updated_at ?? "");
  return Number.isFinite(finishedAt) && now - finishedAt > TRACKING_LINK_TTL_MS;
}
