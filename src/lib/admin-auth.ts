import { NextResponse } from "next/server";
import { getRawAdminPin } from "@/lib/repository";
import { timingSafePinMatch } from "@/lib/security";

export async function requireAdminPin(request: Request): Promise<NextResponse | null> {
  const candidate = request.headers.get("x-admin-pin") ?? "";
  if (!candidate.trim()) {
    return NextResponse.json(
      { error: "Acceso denegado. Ingresá el PIN de empleado." },
      { status: 401 }
    );
  }
  const expected = await getRawAdminPin();
  if (!timingSafePinMatch(candidate, expected)) {
    return NextResponse.json(
      { error: "Sesión expirada o PIN inválido. Volvé a ingresar al panel." },
      { status: 401 }
    );
  }
  return null;
}
