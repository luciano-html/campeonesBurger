import { NextResponse } from "next/server";
import { anonymizeOldCustomerData, purgeOldErrorReports } from "@/lib/repository";
import { timingSafeEqualText } from "@/lib/security";

export const dynamic = "force-dynamic";

/**
 * Limpieza diaria de datos personales y reportes de problemas viejos (Vercel Cron). Vercel manda `Authorization: Bearer <CRON_SECRET>`
 * cuando la variable `CRON_SECRET` está definida en el proyecto. Sin ese secreto la ruta no funciona.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const sent = (request.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!secret || !timingSafeEqualText(sent, secret)) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }
  try {
    const result = await anonymizeOldCustomerData();
    const errorReports = await purgeOldErrorReports().catch(() => 0);
    return NextResponse.json({ ok: true, ...result, error_reports: errorReports });
  } catch (error) {
    console.error("[cleanup]", error instanceof Error ? error.message : error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
