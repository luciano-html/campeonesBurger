/** Reportes de problemas: panel (con captura), pantalla de PIN, tienda y errores automáticos. */
import { describe, expect, it } from "vitest";
import { buildErrorReportWhatsappText, sanitizeReportPath, summarizeUserAgent } from "@/lib/error-reports";
import type { ErrorReport } from "@/types/domain";
import { ctx, login, req } from "./helpers";

const J = async <T>(res: Response) => (await res.json()) as T;
// PNG 1x1 válido
const PNG_1PX =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const CHROME_ANDROID =
  "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36";

type PostResult = { report?: ErrorReport; notify_whatsapp?: string; error?: string };

async function post(body: Record<string, unknown>, opts: { cookie?: string; ip?: string } = {}) {
  const { POST } = await import("@/app/api/error-reports/route");
  const res = await POST(req("/api/error-reports", { method: "POST", body, ...opts }));
  return { res, data: await J<PostResult>(res) };
}

describe("reportes de problemas", () => {
  let cookie = "";
  let panelReport: ErrorReport;

  it("desde el panel: guarda con captura, contexto y avisa al desarrollador", async () => {
    cookie = await login();
    const { res, data } = await post(
      {
        surface: "panel",
        kind: "bug",
        urgency: "high",
        description: "Toco Confirmar a cocina y no pasa nada",
        order_code: "cb135",
        context: {
          section: "Pedidos",
          path: "/admin",
          user_agent: CHROME_ANDROID,
          viewport: "412x915",
          recent_errors: ["TypeError: x is undefined"],
        },
        screenshot: PNG_1PX,
      },
      { cookie, ip: "40.0.0.1" }
    );
    expect(res.status).toBe(201);
    panelReport = data.report!;
    expect(panelReport.code).toMatch(/^R-\d+$/);
    expect(panelReport.origin).toBe("panel");
    expect(panelReport.urgency).toBe("high");
    expect(panelReport.order_code).toBe("CB-135");
    expect(panelReport.has_screenshot).toBe(true);
    expect(panelReport.context.section).toBe("Pedidos");
    expect(panelReport.context.app_version).toBeTruthy();
    expect(data.notify_whatsapp).toBe("5493425661254");
  });

  it("sin sesión (pantalla de PIN): se guarda como 'pin' y sin captura", async () => {
    const { res, data } = await post(
      { surface: "panel", kind: "bug", description: "No puedo entrar al panel", screenshot: PNG_1PX },
      { ip: "40.0.0.2" }
    );
    expect(res.status).toBe(201);
    expect(data.report!.origin).toBe("pin");
    expect(data.report!.has_screenshot).toBe(false);
    expect(data.notify_whatsapp).toBe("5493425661254");
  });

  it("desde la tienda: origen 'tienda', urgencia baja y aviso al WhatsApp del local", async () => {
    const { res, data } = await post(
      {
        surface: "tienda",
        kind: "suggestion",
        urgency: "high",
        description: "El botón de pagar no responde",
        context: { path: "/p/CB-140/abcdef123456" },
      },
      { ip: "40.0.0.3" }
    );
    expect(res.status).toBe(201);
    expect(data.report!.origin).toBe("tienda");
    expect(data.report!.kind).toBe("bug");
    expect(data.report!.urgency).toBe("low");
    expect(data.report!.context.path).toBe("/p/CB-140"); // la llave del seguimiento no se guarda
    expect(data.notify_whatsapp).toBe("5493424365236");
  });

  it("valida: descripción vacía, tipo inválido y captura que no es imagen", async () => {
    expect((await post({ surface: "panel", kind: "bug", description: " " }, { cookie, ip: "40.0.0.4" })).res.status).toBe(400);
    expect((await post({ surface: "panel", kind: "hack", description: "algo" }, { cookie, ip: "40.0.0.4" })).res.status).toBe(400);
    const fake = "data:image/png;base64," + Buffer.from("no soy una imagen").toString("base64");
    expect(
      (await post({ surface: "panel", kind: "bug", description: "algo", screenshot: fake }, { cookie, ip: "40.0.0.4" })).res.status
    ).toBe(400);
  });

  it("limita los reportes sin sesión: 5 por IP por hora", async () => {
    for (let i = 0; i < 5; i++) {
      const { res } = await post({ surface: "tienda", kind: "bug", description: `Problema ${i}` }, { ip: "40.0.0.9" });
      expect(res.status).toBe(201);
    }
    const { res } = await post({ surface: "tienda", kind: "bug", description: "Uno más" }, { ip: "40.0.0.9" });
    expect(res.status).toBe(429);
  });

  it("la lista y el detalle son solo del panel; la lista no trae capturas", async () => {
    const { GET } = await import("@/app/api/error-reports/route");
    expect((await GET(req("/api/error-reports"))).status).toBe(401);
    const list = await J<{ reports: ErrorReport[] }>(await GET(req("/api/error-reports", { cookie })));
    expect(list.reports.length).toBeGreaterThanOrEqual(3);
    expect(list.reports.every((r) => r.screenshot === undefined)).toBe(true);

    const detail = await import("@/app/api/error-reports/[code]/route");
    expect((await detail.GET(req(`/api/error-reports/${panelReport.code}`), ctx(panelReport.code))).status).toBe(401);
    const full = await J<{ report: ErrorReport }>(
      await detail.GET(req(`/api/error-reports/${panelReport.code}`, { cookie }), ctx(panelReport.code))
    );
    expect(full.report.screenshot).toBe(PNG_1PX);
  });

  it("marcar resuelto con nota y reabrir", async () => {
    const { PATCH } = await import("@/app/api/error-reports/[code]/route");
    const call = (body: unknown) =>
      PATCH(req(`/api/error-reports/${panelReport.code}`, { method: "PATCH", body, cookie }), ctx(panelReport.code));
    const resolved = await J<{ report: ErrorReport }>(await call({ status: "resolved", note: "Arreglado hoy" }));
    expect(resolved.report.status).toBe("resolved");
    expect(resolved.report.resolved_at).toBeTruthy();
    expect(resolved.report.note).toBe("Arreglado hoy");
    const reopened = await J<{ report: ErrorReport }>(await call({ status: "open" }));
    expect(reopened.report.status).toBe("open");
    expect(reopened.report.resolved_at).toBeNull();
    expect((await PATCH(req("/api/error-reports/R-1", { method: "PATCH", body: { status: "resolved" } }), ctx("R-1"))).status).toBe(401);
  });

  it("errores automáticos del servidor: se registran y los repetidos se agrupan", async () => {
    const { recordSystemError, listErrorReports } = await import("@/lib/repository");
    expect(await recordSystemError("[db 500] timeout 123", "Error actualizando pedido")).toBe(true);
    expect(await recordSystemError("[db 500] timeout 456", "Error actualizando pedido")).toBe(false);
    const system = (await listErrorReports()).filter((r) => r.origin === "sistema");
    expect(system).toHaveLength(1);
    expect(system[0].kind).toBe("system");
    expect(system[0].context.route).toBe("Error actualizando pedido");
  });

  it("limpieza: borra resueltos de más de 90 días y conserva el resto", async () => {
    const { purgeOldErrorReports, listErrorReports, updateErrorReport } = await import("@/lib/repository");
    await updateErrorReport(panelReport.code, { status: "resolved" });
    const before = (await listErrorReports()).length;
    const in91days = Date.now() + 91 * 86_400_000;
    expect(await purgeOldErrorReports(90, in91days)).toBe(1);
    expect((await listErrorReports()).length).toBe(before - 1);
  });
});

describe("mensaje de WhatsApp del reporte", () => {
  const base = {
    code: "R-7",
    kind: "bug" as const,
    urgency: "high" as const,
    description: "No imprime la comanda",
    order_code: "CB-135",
    context: { section: "Pedidos", path: "/admin", user_agent: CHROME_ANDROID, app_version: "abc1234", recent_errors: ["TypeError: boom"] },
    has_screenshot: true,
  };
  it("al desarrollador: código, urgencia, pedido, dispositivo, versión, errores y captura", () => {
    const text = buildErrorReportWhatsappText({ ...base, origin: "panel" });
    expect(text).toContain("R-7");
    expect(text).toContain("Me frena la atención");
    expect(text).toContain("#CB-135");
    expect(text).toContain("Android · Chrome");
    expect(text).toContain("abc1234");
    expect(text).toContain("TypeError: boom");
    expect(text).toContain("Captura");
  });
  it("de la tienda al local: lenguaje de cliente, sin datos técnicos", () => {
    const text = buildErrorReportWhatsappText({ ...base, origin: "tienda" });
    expect(text).toContain("R-7");
    expect(text).toContain("No imprime la comanda");
    expect(text).not.toContain("TypeError");
    expect(text).not.toContain("abc1234");
  });
  it("recorta la llave del link de seguimiento y resume el navegador", () => {
    expect(sanitizeReportPath("/p/CB-140/abcdef123456?x=1")).toBe("/p/CB-140");
    expect(summarizeUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) AppleWebKit Version/17.0 Mobile Safari/604.1")).toBe("iPhone/iPad · Safari");
  });
});
