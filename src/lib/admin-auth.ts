import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import { getRawAdminPin, updateStoreSettings } from "@/lib/repository";
import { getClientIp, hashPin, verifyPin } from "@/lib/security";

/** Intentos fallidos de PIN permitidos por IP dentro de la ventana. */
const PIN_MAX_FAILS = 8;
const PIN_WINDOW_SECONDS = 15 * 60;
/** Un PIN correcto se recuerda unos segundos en memoria para no recalcular el hash en cada polling. */
const GOOD_PIN_TTL_MS = 30_000;

const goodPins = new Map<string, number>();

function pinDigest(pin: string): string {
  return crypto.createHash("sha256").update(pin, "utf8").digest("hex");
}

/** Debe llamarse cuando se cambia el PIN para invalidar sesiones recordadas en memoria. */
export function invalidateAdminPinCache(): void {
  goodPins.clear();
}

export type AdminCheck = "ok" | "missing" | "invalid" | "blocked";

async function verifyAdminPin(candidate: string): Promise<boolean> {
  try {
    const stored = await getRawAdminPin();
    const result = await verifyPin(candidate, stored);
    if (result.ok && result.legacy) {
      // Migra el PIN guardado en texto plano a hash (scrypt) en el primer ingreso válido.
      try {
        await updateStoreSettings({ admin_pin: await hashPin(candidate) });
      } catch {
        // Si falla queda en texto plano hasta el próximo ingreso
      }
    }
    return result.ok;
  } catch {
    return false;
  }
}

/** Valida un PIN con límite de intentos fallidos por IP. */
export async function authenticatePin(candidateRaw: string, request: Request): Promise<AdminCheck> {
  const candidate = candidateRaw.trim().slice(0, 64);
  if (!candidate) return "missing";

  const digest = pinDigest(candidate);
  const cachedUntil = goodPins.get(digest);
  if (cachedUntil && cachedUntil > Date.now()) return "ok";

  const key = `pin:${getClientIp(request)}`;
  const allowed = await rateLimit(key, {
    limit: PIN_MAX_FAILS,
    windowSeconds: PIN_WINDOW_SECONDS,
    increment: false,
  });
  if (!allowed) return "blocked";

  const ok = await verifyAdminPin(candidate);
  if (!ok) {
    await rateLimit(key, { limit: PIN_MAX_FAILS, windowSeconds: PIN_WINDOW_SECONDS });
    return "invalid";
  }

  const now = Date.now();
  for (const [k, until] of goodPins) {
    if (until <= now) goodPins.delete(k);
  }
  goodPins.set(digest, now + GOOD_PIN_TTL_MS);
  return "ok";
}

/** Resultado de validar el header `x-admin-pin` de la request. */
export async function checkAdminPin(request: Request): Promise<AdminCheck> {
  return authenticatePin(request.headers.get("x-admin-pin") ?? "", request);
}

export function adminDeniedResponse(check: Exclude<AdminCheck, "ok">): NextResponse {
  if (check === "blocked") {
    return NextResponse.json(
      { error: "Demasiados intentos fallidos. Esperá unos minutos y volvé a probar." },
      { status: 429, headers: { "Retry-After": String(PIN_WINDOW_SECONDS) } }
    );
  }
  if (check === "missing") {
    return NextResponse.json(
      { error: "Acceso denegado. Ingresá el PIN de empleado." },
      { status: 401 }
    );
  }
  return NextResponse.json(
    { error: "Sesión expirada o PIN inválido. Volvé a ingresar al panel." },
    { status: 401 }
  );
}

export async function requireAdminPin(request: Request): Promise<NextResponse | null> {
  const check = await checkAdminPin(request);
  if (check === "ok") return null;
  return adminDeniedResponse(check);
}
