import { NextResponse } from "next/server";
import { requireAdminPin } from "@/lib/admin-auth";
import { getErrorReport, updateErrorReport } from "@/lib/repository";
import { publicErrorMessage } from "@/lib/security";

export const dynamic = "force-dynamic";

/** Detalle de un reporte, con la captura. Solo panel. */
export async function GET(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const authErr = await requireAdminPin(request);
  if (authErr) return authErr;
  try {
    const { code } = await params;
    const report = await getErrorReport(code);
    if (!report) return NextResponse.json({ error: "Reporte no encontrado" }, { status: 404 });
    return NextResponse.json({ report });
  } catch (error) {
    return NextResponse.json(
      { error: publicErrorMessage(error, "No se pudo cargar el reporte.") },
      { status: 500 }
    );
  }
}

/** Marcar resuelto / reabrir y dejar una nota. Solo panel. */
export async function PATCH(request: Request, { params }: { params: Promise<{ code: string }> }) {
  const authErr = await requireAdminPin(request);
  if (authErr) return authErr;
  try {
    const { code } = await params;
    const body = (await request.json()) as { status?: unknown; note?: unknown };
    const report = await updateErrorReport(code, body);
    if (!report) return NextResponse.json({ error: "Reporte no encontrado" }, { status: 404 });
    return NextResponse.json({ report });
  } catch (error) {
    return NextResponse.json(
      { error: publicErrorMessage(error, "No se pudo actualizar el reporte.") },
      { status: 400 }
    );
  }
}
