import { NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import { getOrderByCode } from "@/lib/repository";
import { getClientIp, publicErrorMessage, timingSafeEqualText } from "@/lib/security";
import { isTrackingExpired, shortTrackingKey } from "@/lib/site";

export const dynamic = "force-dynamic";

const IP_LIMIT = { limit: 10, windowSeconds: 900 };
const CODE_LIMIT = { limit: 5, windowSeconds: 3600 };

const NOT_FOUND = "No encontramos un pedido con esos datos. Revisá el número y los últimos 4 del teléfono.";
const TOO_MANY = "Demasiados intentos. Probá de nuevo más tarde o consultanos por WhatsApp.";

/** `CB-131`, `cb131`, `#CB-131` o `131` → `CB-131`. */
function normalizeCode(raw: unknown): string | null {
  const digits = String(raw ?? "")
    .trim()
    .toUpperCase()
    .replace(/^#/, "")
    .replace(/^CB-?/, "");
  // Sin quitar ceros: los códigos de respaldo (`CB-` + 6 dígitos de timestamp) pueden empezar en 0.
  return /^\d{1,9}$/.test(digits) ? `CB-${digits}` : null;
}

/**
 * Búsqueda pública de un pedido: número de orden + últimos 4 dígitos del teléfono.
 * Los códigos `CB-XXX` son correlativos, por eso el teléfono es obligatorio y los fallos se
 * limitan por IP y por pedido (frena intentos repartidos entre varias IPs).
 * Si coincide, solo devuelve la llave corta de seguimiento: el detalle lo sirve `GET /api/orders/[code]`.
 */
export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { code?: unknown; phone_last4?: unknown };
    const code = normalizeCode(body.code);
    const last4 = String(body.phone_last4 ?? "").replace(/\D/g, "");

    if (!code || last4.length !== 4) {
      return NextResponse.json(
        { error: "Ingresá el número de pedido y los últimos 4 dígitos de tu teléfono." },
        { status: 400 }
      );
    }

    const ipKey = `trkl:ip:${getClientIp(request)}`;
    const codeKey = `trkl:code:${code}`;
    const [ipOk, codeOk] = await Promise.all([
      rateLimit(ipKey, { ...IP_LIMIT, increment: false }),
      rateLimit(codeKey, { ...CODE_LIMIT, increment: false }),
    ]);
    if (!ipOk || !codeOk) {
      return NextResponse.json({ error: TOO_MANY }, { status: 429, headers: { "Retry-After": "900" } });
    }

    const order = await getOrderByCode(code);
    const phoneDigits = String(order?.customer_phone ?? "").replace(/\D/g, "");
    const matches =
      order !== null &&
      order.status !== "cancelled" &&
      phoneDigits.length >= 4 &&
      timingSafeEqualText(phoneDigits.slice(-4), last4);

    if (!order || !matches) {
      await Promise.all([rateLimit(ipKey, IP_LIMIT), rateLimit(codeKey, CODE_LIMIT)]);
      return NextResponse.json({ error: NOT_FOUND }, { status: 404 });
    }

    if (isTrackingExpired(order)) {
      return NextResponse.json(
        { error: "Este pedido ya fue entregado y su seguimiento venció." },
        { status: 410 }
      );
    }

    return NextResponse.json({ code: order.code, k: shortTrackingKey(order.id) });
  } catch (error) {
    return NextResponse.json(
      { error: publicErrorMessage(error, "No pudimos buscar el pedido. Probá de nuevo.") },
      { status: 500 }
    );
  }
}
