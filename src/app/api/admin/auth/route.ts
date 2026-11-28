import { NextResponse } from "next/server";
import { getRawAdminPin } from "@/lib/repository";
import { sanitizeText, timingSafePinMatch } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { pin?: string };
    const candidate = sanitizeText(body.pin, 32);
    const expected = await getRawAdminPin();
    if (!timingSafePinMatch(candidate, expected)) {
      return NextResponse.json({ error: "PIN incorrecto." }, { status: 401 });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: "Solicitud inválida." }, { status: 400 });
  }
}
