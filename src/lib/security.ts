import crypto from "node:crypto";

const CONTROL_CHARS_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;
const SAFE_DATA_IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i;

export function sanitizeText(input: unknown, maxLength: number): string {
  if (typeof input !== "string") return "";
  return input.replace(CONTROL_CHARS_RE, "").trim().slice(0, maxLength);
}

export function validateSafeImageInput(imageDataUrl?: string | null): string | null {
  if (imageDataUrl === null || imageDataUrl === undefined) return null;
  const trimmed = imageDataUrl.trim();
  if (!trimmed) return null;

  if (SAFE_DATA_IMAGE_RE.test(trimmed)) {
    if (trimmed.length > 7_500_000) {
      throw new Error("La imagen excede el tamaño máximo permitido.");
    }
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" && !/[\s"'<>]/.test(trimmed)) {
      return parsed.toString();
    }
  } catch {
    // URL inválida
  }

  throw new Error("Formato de imagen inválido o inseguro.");
}

export function timingSafePinMatch(candidate: string, expected: string): boolean {
  const a = candidate.trim();
  const b = expected.trim();
  if (!a || !b) return false;
  const hashA = crypto.createHash("sha256").update(a, "utf8").digest();
  const hashB = crypto.createHash("sha256").update(b, "utf8").digest();
  return crypto.timingSafeEqual(hashA, hashB);
}
