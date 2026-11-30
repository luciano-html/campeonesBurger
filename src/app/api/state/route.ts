import { NextResponse } from "next/server";
import { checkAdminPin } from "@/lib/admin-auth";
import { getAppState } from "@/lib/repository";

export const dynamic = "force-dynamic";

/**
 * Snapshot de la app.
 * - Público (sin PIN válido): solo configuración pública y carta. NUNCA pedidos ni cierres de caja
 *   (contienen nombre, teléfono y dirección de los clientes).
 * - Con sesión de panel válida (cookie httpOnly): snapshot completo para la consola /admin.
 */
export async function GET(request: Request) {
  try {
    const isAdmin = (await checkAdminPin(request)) === "ok";
    const state = await getAppState({ includePrivate: isAdmin });
    return NextResponse.json({ ...state, scope: isAdmin ? "admin" : "public" });
  } catch {
    return NextResponse.json({ error: "Error cargando estado" }, { status: 500 });
  }
}
