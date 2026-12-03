import { timingSafePinMatch } from "@/lib/security";

/**
 * PIN para eliminar DEFINITIVAMENTE una comanda cancelada (vista «Canceladas»).
 * Es distinto del PIN del panel. Por ahora vale "campeon"; se puede cambiar sin tocar código
 * cargando la variable de entorno `CB_TRASH_PIN` en Vercel. Solo se valida en el servidor.
 */
const DEFAULT_TRASH_PIN = "campeon";

export function verifyTrashPin(candidate: unknown): boolean {
  if (typeof candidate !== "string") return false;
  const expected = process.env.CB_TRASH_PIN?.trim() || DEFAULT_TRASH_PIN;
  return timingSafePinMatch(candidate.slice(0, 64), expected);
}
