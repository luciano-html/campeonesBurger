/**
 * Pedidos hechos desde este navegador. Solo viven en el `localStorage` del propio cliente
 * (el token `k` ya es suyo) y permiten reabrir el seguimiento sin tipear nada.
 */

export interface RecentOrder {
  code: string;
  k: string;
  created_at: string;
}

const RECENT_ORDERS_KEY = "cb_recent_orders";
const MAX_RECENT_ORDERS = 5;

export function readRecentOrders(): RecentOrder[] {
  try {
    const raw = window.localStorage.getItem(RECENT_ORDERS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (o): o is RecentOrder =>
          typeof o?.code === "string" &&
          typeof o?.k === "string" &&
          typeof o?.created_at === "string"
      )
      .slice(0, MAX_RECENT_ORDERS);
  } catch {
    return [];
  }
}

export function rememberRecentOrder(order: RecentOrder): void {
  try {
    const next = [order, ...readRecentOrders().filter((o) => o.code !== order.code)].slice(
      0,
      MAX_RECENT_ORDERS
    );
    window.localStorage.setItem(RECENT_ORDERS_KEY, JSON.stringify(next));
  } catch {
    // Storage bloqueado o lleno: el seguimiento sigue funcionando por link.
  }
}
