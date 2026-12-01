import type {
  ErrorReport,
  ErrorReportKind,
  ErrorReportOrigin,
  ErrorReportUrgency,
} from "@/types/domain";

/** Los reportes resueltos se borran a los 90 días (pueden tener datos de clientes en la descripción). */
export const ERROR_REPORT_RETENTION_DAYS = 90;
/** Captura de pantalla: se achica en el navegador; el servidor acepta hasta ~1,5 MB. */
export const MAX_SCREENSHOT_BYTES = 1_500_000;
export const MAX_REPORT_DESCRIPTION = 1000;

export const REPORT_KIND_LABELS: Record<ErrorReportKind, string> = {
  bug: "Algo no funciona",
  order: "Pedido con problema",
  suggestion: "Sugerencia",
  system: "Error automático del sistema",
};

export const REPORT_URGENCY_LABELS: Record<ErrorReportUrgency, string> = {
  low: "Puedo seguir trabajando",
  high: "Me frena la atención",
};

export const REPORT_ORIGIN_LABELS: Record<ErrorReportOrigin, string> = {
  panel: "Panel",
  pin: "Pantalla de PIN",
  tienda: "Tienda (cliente)",
  sistema: "Sistema",
};

export const isReportKind = (v: unknown): v is ErrorReportKind =>
  v === "bug" || v === "order" || v === "suggestion" || v === "system";

/** Recorta datos sensibles de la ruta: la llave del link de seguimiento no se guarda. */
export function sanitizeReportPath(raw: unknown): string {
  const path = String(raw ?? "").split("?")[0].split("#")[0].slice(0, 120);
  const tracking = /^\/p\/([^/]+)/.exec(path);
  if (tracking) return `/p/${tracking[1]}`;
  return path;
}

/** "Android · Chrome", "iPhone · Safari", "Windows · Edge"… para leerlo rápido en WhatsApp. */
export function summarizeUserAgent(ua?: string | null): string {
  const s = String(ua ?? "");
  if (!s) return "Desconocido";
  const os = /Android/i.test(s)
    ? "Android"
    : /iPhone|iPad|iPod/i.test(s)
      ? "iPhone/iPad"
      : /Windows/i.test(s)
        ? "Windows"
        : /Mac OS X|Macintosh/i.test(s)
          ? "Mac"
          : /Linux/i.test(s)
            ? "Linux"
            : "Otro";
  const browser = /Edg\//.test(s)
    ? "Edge"
    : /SamsungBrowser/.test(s)
      ? "Samsung Internet"
      : /Chrome\//.test(s)
        ? "Chrome"
        : /Firefox\//.test(s)
          ? "Firefox"
          : /Safari\//.test(s)
            ? "Safari"
            : "Otro";
  return `${os} · ${browser}`;
}

type ReportForMessage = Pick<
  ErrorReport,
  "code" | "kind" | "urgency" | "description" | "order_code" | "context" | "has_screenshot" | "origin"
>;

/**
 * Texto del WhatsApp que acompaña al reporte.
 * - Panel / PIN / sistema → al desarrollador, con contexto técnico.
 * - Tienda → al local, en lenguaje de cliente.
 */
export function buildErrorReportWhatsappText(report: ReportForMessage, storeName = "Campeones Burger"): string {
  const code = report.code || "sin número";
  if (report.origin === "tienda") {
    const order = report.order_code ? ` Mi pedido es el *#${report.order_code}*.` : "";
    return `Hola! Quiero avisar un problema con la página (reporte ${code}):${order} ${report.description}`.trim();
  }
  const ctx = report.context ?? {};
  const lines = [
    `*Reporte ${code} · ${storeName}*`,
    `Tipo: ${REPORT_KIND_LABELS[report.kind]} · ${REPORT_URGENCY_LABELS[report.urgency]}`,
  ];
  if (report.order_code) lines.push(`Pedido: #${report.order_code}`);
  lines.push(`Qué pasó: ${report.description}`);
  const where = [ctx.section, ctx.path].filter(Boolean).join(" · ");
  if (where) lines.push(`Dónde: ${where}`);
  lines.push(`Dispositivo: ${summarizeUserAgent(ctx.user_agent)}${ctx.viewport ? ` (${ctx.viewport})` : ""}`);
  if (ctx.app_version) lines.push(`Versión: ${ctx.app_version}`);
  if (ctx.recent_errors?.length) {
    lines.push("Errores técnicos:");
    for (const e of ctx.recent_errors.slice(0, 2)) lines.push(`- ${e.slice(0, 160)}`);
  }
  if (report.has_screenshot) lines.push("Captura: guardada en el panel (Configuración → Reportes de problemas).");
  return lines.join("\n");
}

export function buildErrorReportWhatsappUrl(phoneDigits: string, text: string): string {
  return `https://wa.me/${phoneDigits.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}
