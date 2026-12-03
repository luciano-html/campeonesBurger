import { NextResponse } from "next/server";
import { rateLimit } from "@/lib/rate-limit";
import { getClientIp, timingSafePinMatch } from "@/lib/security";

/**
 * PIN de seguridad del dueño. Se pide para acciones que un empleado no debe poder hacer solo:
 * eliminar DEFINITIVAMENTE una comanda cancelada y cambiar el PIN de acceso del panel.
 * Por ahora vale "campeon"; se puede cambiar sin tocar código cargando la variable de entorno
 * `CB_TRASH_PIN` en Vercel. Solo se valida en el servidor.
 */
const DEFAULT_TRASH_PIN = "campeon";

export function verifyTrashPin(candidate: unknown): boolean {
  if (typeof candidate !== "string") return false;
  const expected = process.env.CB_TRASH_PIN?.trim() || DEFAULT_TRASH_PIN;
  return timingSafePinMatch(candidate.slice(0, 64), expected);
}

/**
 * Valida el PIN de seguridad con límite de intentos fallidos (5 cada 10 min por IP).
 * Devuelve `null` si es correcto, o la respuesta de error lista para devolver.
 */
export async function requireTrashPin(request: Request, candidate: unknown): Promise<NextResponse | null> {
  const key = `trashpin:${getClientIp(request)}`;
  const limit = { limit: 5, windowSeconds: 600 };
  if (!(await rateLimit(key, { ...limit, increment: false }))) {
    return NextResponse.json(
      { error: "Demasiados intentos. Probá de nuevo en unos minutos." },
      { status: 429 }
    );
  }
  if (!verifyTrashPin(candidate)) {
    await rateLimit(key, limit);
    return NextResponse.json({ error: "PIN de seguridad incorrecto." }, { status: 403 });
  }
  return null;
}
