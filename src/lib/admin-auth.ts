import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import { getRawAdminPin, updateStoreSettings } from "@/lib/repository";
import { getClientIp, hashPin, verifyPin } from "@/lib/security";

/** Intentos fallidos de PIN permitidos por IP dentro de la ventana. */
export const PIN_MAX_FAILS = 8;
/** Intentos fallidos de PIN permitidos entre TODAS las IPs (frena ataques distribuidos). */
export const PIN_GLOBAL_MAX_FAILS = 30;
export const PIN_WINDOW_SECONDS = 15 * 60;
/** Demora fija ante un PIN incorrecto: encarece la fuerza bruta. */
const FAIL_DELAY_MS = Number(process.env.CB_PIN_FAIL_DELAY_MS ?? 400);

/** Nombre de la cookie de sesión del panel (httpOnly: el JavaScript del navegador no la puede leer). */
export const SESSION_COOKIE = "cb_admin";
/** Duración de la sesión del panel. */
export const SESSION_TTL_SECONDS = 6 * 60 * 60;
/** La "versión" del PIN guardado se recuerda unos segundos para no consultar la base en cada polling. */
const PIN_VERSION_TTL_MS = 15_000;

let cachedPinVersion: { value: string; until: number } | null = null;

/** Debe llamarse cuando se cambia el PIN para invalidar la versión recordada en memoria. */
export function invalidateAdminPinCache(): void {
  cachedPinVersion = null;
}

export type AdminCheck = "ok" | "missing" | "invalid" | "blocked";

function sessionSecret(): string {
  const configured = process.env.ADMIN_SESSION_SECRET?.trim();
  if (configured) return configured;
  // Respaldo: deriva el secreto de la clave de servidor (que ya es secreta y solo existe en el servidor).
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (serviceKey) return `cb-session:${serviceKey}`;
  return "cb-dev-session-secret";
}

/** Huella del PIN guardado: si se cambia el PIN, todas las sesiones anteriores dejan de valer. */
export function pinVersionOf(storedPin: string): string {
  return crypto.createHash("sha256").update(storedPin, "utf8").digest("hex").slice(0, 16);
}

async function currentPinVersion(): Promise<string> {
  const now = Date.now();
  if (cachedPinVersion && cachedPinVersion.until > now) return cachedPinVersion.value;
  const value = pinVersionOf(await getRawAdminPin());
  cachedPinVersion = { value, until: now + PIN_VERSION_TTL_MS };
  return value;
}

function sign(expiresAtMs: number, pinVersion: string): string {
  return crypto
    .createHmac("sha256", sessionSecret())
    .update(`${expiresAtMs}.${pinVersion}`)
    .digest("hex");
}

/** Token de sesión firmado: `<vence en ms>.<firma>`. No contiene el PIN. */
export function createSessionToken(pinVersion: string, now = Date.now()): string {
  const expiresAt = now + SESSION_TTL_SECONDS * 1000;
  return `${expiresAt}.${sign(expiresAt, pinVersion)}`;
}

export function verifySessionToken(token: string, pinVersion: string, now = Date.now()): boolean {
  const [expRaw, mac] = token.split(".");
  const expiresAt = Number(expRaw);
  if (!mac || !Number.isFinite(expiresAt) || expiresAt <= now) return false;
  const expected = sign(expiresAt, pinVersion);
  const a = Buffer.from(mac, "utf8");
  const b = Buffer.from(expected, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function readCookie(request: Request, name: string): string {
  const header = request.headers.get("cookie") ?? "";
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === name) return decodeURIComponent(part.slice(idx + 1).trim());
  }
  return "";
}

/** Cookie con la sesión del panel. */
export function applySessionCookie(response: NextResponse, pinVersion: string): NextResponse {
  response.cookies.set(SESSION_COOKIE, createSessionToken(pinVersion), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
  return response;
}

export function clearSessionCookie(response: NextResponse): NextResponse {
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
  return response;
}

/** Defensa extra contra CSRF: en pedidos que modifican datos, el Origin debe ser el propio sitio. */
export function isSameOrigin(request: Request): boolean {
  const method = request.method.toUpperCase();
  if (method === "GET" || method === "HEAD" || method === "OPTIONS") return true;
  const origin = request.headers.get("origin");
  if (!origin) return true;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return !host || new URL(origin).host === host;
  } catch {
    return false;
  }
}

async function verifyAdminPin(candidate: string): Promise<{ ok: boolean; pinVersion: string }> {
  try {
    const stored = await getRawAdminPin();
    const result = await verifyPin(candidate, stored);
    if (result.ok && result.legacy) {
      // Migra el PIN guardado en texto plano a hash (scrypt) en el primer ingreso válido.
      try {
        const hashed = await hashPin(candidate);
        await updateStoreSettings({ admin_pin: hashed });
        invalidateAdminPinCache();
        return { ok: true, pinVersion: pinVersionOf(hashed) };
      } catch {
        // Si falla queda en texto plano hasta el próximo ingreso
      }
    }
    return { ok: result.ok, pinVersion: pinVersionOf(stored) };
  } catch {
    return { ok: false, pinVersion: "" };
  }
}

/**
 * Valida un PIN (inicio de sesión) con límite de intentos fallidos por IP y global.
 * Si es correcto devuelve también la huella del PIN para firmar la cookie de sesión.
 */
export async function loginWithPin(
  candidateRaw: string,
  request: Request
): Promise<{ check: AdminCheck; pinVersion?: string }> {
  const candidate = candidateRaw.trim().slice(0, 64);
  if (!candidate) return { check: "missing" };

  const ipKey = `pin:${getClientIp(request)}`;
  const globalKey = "pin:global";
  const [ipAllowed, globalAllowed] = await Promise.all([
    rateLimit(ipKey, { limit: PIN_MAX_FAILS, windowSeconds: PIN_WINDOW_SECONDS, increment: false }),
    rateLimit(globalKey, {
      limit: PIN_GLOBAL_MAX_FAILS,
      windowSeconds: PIN_WINDOW_SECONDS,
      increment: false,
    }),
  ]);
  if (!ipAllowed || !globalAllowed) return { check: "blocked" };

  const result = await verifyAdminPin(candidate);
  if (!result.ok) {
    await Promise.all([
      rateLimit(ipKey, { limit: PIN_MAX_FAILS, windowSeconds: PIN_WINDOW_SECONDS }),
      rateLimit(globalKey, { limit: PIN_GLOBAL_MAX_FAILS, windowSeconds: PIN_WINDOW_SECONDS }),
    ]);
    await new Promise((resolve) => setTimeout(resolve, FAIL_DELAY_MS));
    return { check: "invalid" };
  }
  return { check: "ok", pinVersion: result.pinVersion };
}

/** Resultado de validar la cookie de sesión del panel de la request. */
export async function checkAdminPin(request: Request): Promise<AdminCheck> {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return "missing";
  if (!isSameOrigin(request)) return "invalid";
  try {
    return verifySessionToken(token, await currentPinVersion()) ? "ok" : "invalid";
  } catch {
    return "invalid";
  }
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
