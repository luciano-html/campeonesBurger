import { NextResponse } from "next/server";
import { adminDeniedResponse, authenticatePin } from "@/lib/admin-auth";
import { sanitizeText } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { pin?: string };
    const candidate = sanitizeText(body.pin, 32);
    const check = await authenticatePin(candidate, request);
    if (check !== "ok") {
      if (check === "invalid" || check === "missing") {
        return NextResponse.json({ error: "PIN incorrecto." }, { status: 401 });
      }
      return adminDeniedResponse(check);
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }
}
