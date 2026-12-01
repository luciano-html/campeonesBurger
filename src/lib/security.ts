import crypto from "node:crypto";
import { promisify } from "node:util";
import { getSupabaseHost } from "@/lib/supabase-client";

const scrypt = promisify(crypto.scrypt) as (
  password: string,
  salt: Buffer,
  keylen: number
) => Promise<Buffer>;

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;

export function sanitizeText(input: unknown, maxLength: number): string {
  if (typeof input !== "string") return "";
  return input.replace(CONTROL_CHARS_RE, "").trim().slice(0, maxLength);
}

const SAFE_LOCAL_IMAGE_RE = /^\/images\/[A-Za-z0-9_\-./]+$/;

function isAllowedImageHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  const configured = getSupabaseHost()?.toLowerCase();
  if (configured && host === configured.split(":")[0]) return true;
  return host.endsWith(".supabase.co");
}

export function validateSafeImageInput(imageDataUrl?: string | null): string | null {
  if (imageDataUrl === null || imageDataUrl === undefined) return null;
  if (typeof imageDataUrl !== "string") {
    throw new Error("Formato de imagen inválido o inseguro.");
  }
  const trimmed = imageDataUrl.trim();
  if (!trimmed) return null;

  if (SAFE_DATA_IMAGE_RE.test(trimmed)) {
    if (trimmed.length > 7_500_000) {
      throw new Error("La imagen excede el tamaño máximo permitido.");
    }
    return trimmed;
  }

  if (SAFE_LOCAL_IMAGE_RE.test(trimmed) && !trimmed.includes("..")) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (
      parsed.protocol === "https:" &&
      !parsed.username &&
      !parsed.password &&
      !/[\s"'<>]/.test(trimmed) &&
      isAllowedImageHost(parsed.hostname)
    ) {
      return parsed.toString();
    }
  } catch {
    // URL inválida
  }

  throw new Error("Formato de imagen inválido o inseguro.");
}

/** Verifica que los bytes decodificados correspondan realmente al formato declarado. */
export function hasValidImageSignature(buffer: Buffer, ext: string): boolean {
  if (buffer.length < 12) return false;
  if (ext === "png") {
    return buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  }
  if (ext === "jpg" || ext === "jpeg") {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (ext === "webp") {
    return (
      buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
      buffer.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

export function timingSafePinMatch(candidate: string, expected: string): boolean {
  const a = candidate.trim();
  const b = expected.trim();
  if (!a || !b) return false;
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/** Comparación de strings en tiempo constante (tokens de seguimiento, etc.). */
export function timingSafeEqualText(a: string, b: string): boolean {
  if (!a || !b) return false;
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

/**
 * Valida el token de un link de seguimiento: el `id` completo del pedido (links viejos `?k=`)
 * o su llave corta de 12 caracteres (links `/p/CB-XXX/<llave>`). Tiempo constante.
 */
export function matchesTrackingToken(token: string, orderId: string): boolean {
  const clean = token.trim().slice(0, 80);
  if (!clean || !orderId) return false;
  const fullMatch = timingSafeEqualText(clean.toLowerCase(), orderId.toLowerCase());
  const shortKey = orderId.replace(/-/g, "").slice(0, 12).toLowerCase();
  const shortMatch = timingSafeEqualText(clean.toLowerCase(), shortKey);
  return fullMatch || shortMatch;
}

export const MIN_PIN_LENGTH = 6;
const PIN_HASH_PREFIX = "scrypt$";

/** Hash con sal (scrypt) para guardar el PIN: nunca se almacena en texto plano. */
export async function hashPin(pin: string): Promise<string> {
  const salt = crypto.randomBytes(16);
  const derived = await scrypt(pin.trim(), salt, 32);
  return `${PIN_HASH_PREFIX}${salt.toString("hex")}$${derived.toString("hex")}`;
}

/**
 * Verifica un PIN contra lo guardado. Si lo guardado todavía es texto plano (instalaciones
 * anteriores) lo compara igual y avisa con `legacy: true` para que se migre a hash.
 */
export async function verifyPin(
  candidate: string,
  stored: string
): Promise<{ ok: boolean; legacy: boolean }> {
  const cleanCandidate = candidate.trim();
  const cleanStored = stored.trim();
  if (!cleanCandidate || !cleanStored) return { ok: false, legacy: false };

  if (!cleanStored.startsWith(PIN_HASH_PREFIX)) {
    return { ok: timingSafePinMatch(cleanCandidate, cleanStored), legacy: true };
  }

  const [, saltHex, hashHex] = cleanStored.split("$");
  if (!saltHex || !hashHex) return { ok: false, legacy: false };
  try {
    const expected = Buffer.from(hashHex, "hex");
    const derived = await scrypt(cleanCandidate, Buffer.from(saltHex, "hex"), expected.length);
    return {
      ok: expected.length === derived.length && crypto.timingSafeEqual(expected, derived),
      legacy: false,
    };
  } catch {
    return { ok: false, legacy: false };
  }
}

/** IP del cliente (Vercel sobreescribe estos headers, por lo que son confiables ahí). */
export function getClientIp(request: Request): string {
  const real = request.headers.get("x-real-ip")?.trim();
  const forwarded = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (real || forwarded || "unknown").slice(0, 64);
}

/** Mensaje seguro para devolver al cliente: nunca filtra detalles internos. */
type SystemErrorReporter = (detail: string, where: string) => void;
let systemErrorReporter: SystemErrorReporter | null = null;

/** Lo registra el repositorio: los errores inesperados quedan como reporte automático en el panel. */
export function setSystemErrorReporter(fn: SystemErrorReporter | null): void {
  systemErrorReporter = fn;
}

/** `true` si el error es una falla del sistema (base de datos o bug), no un mensaje para el usuario. */
function systemErrorDetail(error: unknown): string | null {
  if (error instanceof SyntaxError) return null; // JSON mal formado del cliente
  const detail = (error as { systemDetail?: unknown } | null)?.systemDetail;
  if (typeof detail === "string") return detail;
  if (error instanceof TypeError || error instanceof RangeError || error instanceof ReferenceError) {
    return `${error.name}: ${error.message}`;
  }
  if (!(error instanceof Error)) return String(error);
  return null;
}

export function publicErrorMessage(error: unknown, fallback: string): string {
  const detail = systemErrorDetail(error);
  if (detail && systemErrorReporter) {
    try {
      systemErrorReporter(detail, fallback);
    } catch {
      // nunca romper la respuesta
    }
  }
  if (error instanceof SyntaxError) return "Solicitud inválida.";
  if (error instanceof Error && !(error instanceof TypeError) && !(error instanceof RangeError)) {
    return error.message || fallback;
  }
  return fallback;
}
