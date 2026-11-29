import { NextResponse } from "next/server";
import { publicErrorMessage } from "@/lib/security";
import { requireAdminPin } from "@/lib/admin-auth";
import { createCashClosure } from "@/lib/repository";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const authErr = await requireAdminPin(request);
  if (authErr) return authErr;

  try {
    const closure = await createCashClosure();
    return NextResponse.json({ closure }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: publicErrorMessage(error, "No se pudo cerrar la caja") },
      { status: 400 }
    );
  }
}
