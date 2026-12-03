/**
 * Horario de entrega/retiro que pide el cliente (opcional). Se guarda como "HH:MM" (hora de
 * Argentina, 24 h). Vacío/null = "lo antes posible".
 */
const HHMM = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** Devuelve "HH:MM" válido o null si viene vacío. Tira error si el formato es inválido. */
export function normalizeScheduledTime(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "string") throw new Error("Horario de entrega inválido.");
  const value = raw.trim();
  if (!value) return null;
  if (!HHMM.test(value)) throw new Error("Horario de entrega inválido.");
  return value;
}

/** Versión que no tira: para datos ya guardados. */
export function safeScheduledTime(raw: unknown): string | null {
  try {
    return normalizeScheduledTime(raw);
  } catch {
    return null;
  }
}

/** "21:30" -> "21:30 hs" */
export function formatScheduledTime(value: string | null | undefined): string | null {
  const t = safeScheduledTime(value);
  return t ? `${t} hs` : null;
}
