import { NextResponse } from "next/server";
import { checkAdminPin, isSameOrigin, requireAdminPin } from "@/lib/admin-auth";
import { DEVELOPER_WHATSAPP } from "@/lib/developer";
import { rateLimit } from "@/lib/rate-limit";
import {
  createErrorReport,
  ErrorReportsUnavailableError,
  getAppState,
  listErrorReports,
} from "@/lib/repository";
import { getClientIp, publicErrorMessage } from "@/lib/security";
import type { ErrorReportOrigin } from "@/types/domain";

export const dynamic = "force-dynamic";

/** Límites: con sesión del panel 10 por hora; sin sesión (PIN o tienda) 5 por IP y 30 en total por hora. */
const PANEL_LIMIT = { limit: 10, windowSeconds: 3600 };
const PUBLIC_IP_LIMIT = { limit: 5, windowSeconds: 3600 };
const PUBLIC_GLOBAL_LIMIT = { limit: 30, windowSeconds: 3600 };

/**
 * Crea un reporte de problema. `surface: "panel"` (panel o pantalla de PIN) o `"tienda"`.
 * El servidor decide el origen: panel con sesión válida → `panel` (acepta captura);
 * panel sin sesión → `pin`; tienda → `tienda`. Sin sesión no se aceptan capturas.
 * Devuelve a qué WhatsApp mandar el aviso: desarrollador (panel/PIN) o local (tienda).
 */
export async function POST(request: Request) {
  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json({ error: "Origen no permitido." }, { status: 403 });
    }
    const body = (await request.json()) as Record<string, unknown>;
    const surface = body.surface === "tienda" ? "tienda" : "panel";
    const isAdmin = surface === "panel" && (await checkAdminPin(request)) === "ok";
    const origin: ErrorReportOrigin = surface === "tienda" ? "tienda" : isAdmin ? "panel" : "pin";
    const ip = getClientIp(request);

    const allowed = isAdmin
      ? await rateLimit(`errrep:panel:${ip}`, PANEL_LIMIT)
      : (await rateLimit(`errrep:ip:${ip}`, PUBLIC_IP_LIMIT)) &&
        (await rateLimit("errrep:global", PUBLIC_GLOBAL_LIMIT));
    if (!allowed) {
      return NextResponse.json(
        { error: "Ya se enviaron varios reportes seguidos. Probá en un rato." },
        { status: 429, headers: { "Retry-After": "3600" } }
      );
    }

    let notifyWhatsapp = DEVELOPER_WHATSAPP;
    if (origin === "tienda") {
      const state = await getAppState({ includePrivate: false });
      notifyWhatsapp = state.settings.whatsapp_number.replace(/\D/g, "");
    }

    try {
      const report = await createErrorReport({
        origin,
        kind: origin === "tienda" && body.kind !== "order" ? "bug" : body.kind,
        urgency: origin === "tienda" ? "low" : body.urgency,
        description: body.description,
        order_code: body.order_code,
        context: body.context,
        screenshot: isAdmin ? body.screenshot : null,
      });
      return NextResponse.json({ report, notify_whatsapp: notifyWhatsapp }, { status: 201 });
    } catch (error) {
      if (error instanceof ErrorReportsUnavailableError) {
        // Sin la tabla todavía: el aviso igual sale por WhatsApp desde el navegador.
        return NextResponse.json(
          { error: error.message, fallback: true, notify_whatsapp: notifyWhatsapp },
          { status: 503 }
        );
      }
      throw error;
    }
  } catch (error) {
    return NextResponse.json(
      { error: publicErrorMessage(error, "No se pudo guardar el reporte.") },
      { status: 400 }
    );
  }
}

/** Lista de reportes (sin capturas) para el panel. */
export async function GET(request: Request) {
  const authErr = await requireAdminPin(request);
  if (authErr) return authErr;
  try {
    const reports = await listErrorReports();
    return NextResponse.json({ reports });
  } catch (error) {
    if (error instanceof ErrorReportsUnavailableError) {
      return NextResponse.json({ reports: [], unavailable: true, error: error.message });
    }
    return NextResponse.json(
      { error: publicErrorMessage(error, "No se pudieron cargar los reportes.") },
      { status: 500 }
    );
  }
}
