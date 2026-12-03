import { describe, expect, it } from "vitest";
import { PIN_GLOBAL_MAX_FAILS, PIN_MAX_FAILS } from "@/lib/admin-auth";
import { ctx, login, req } from "./helpers";

describe("sesión del panel (cookie httpOnly)", () => {
  it("el login entrega cookie httpOnly/SameSite=Strict y no devuelve el PIN", async () => {
    const { POST } = await import("@/app/api/admin/auth/route");
    const res = await POST(req("/api/admin/auth", { method: "POST", body: { pin: "2022" }, ip: "1.1.1.1" }));
    expect(res.status).toBe(200);
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("cb_admin=");
    expect(cookie.toLowerCase()).toContain("httponly");
    expect(cookie.toLowerCase()).toContain("samesite=strict");
    expect(cookie).toContain("Max-Age=21600");
    expect(cookie).not.toContain("2022");
    expect(await res.text()).not.toContain("2022");
  });

  it("/api/state: sin cookie es público; con cookie trae pedidos", async () => {
    const { GET } = await import("@/app/api/state/route");
    const cookie = await login();
    const pub = await (await GET(req("/api/state"))).json();
    expect(pub.scope).toBe("public");
    expect(pub.orders).toEqual([]);
    const adm = await (await GET(req("/api/state", { cookie }))).json();
    expect(adm.scope).toBe("admin");
  });

  it("el header x-admin-pin ya no sirve", async () => {
    const { GET } = await import("@/app/api/state/route");
    const r = new Request("https://campeonesbrg.vercel.app/api/state", {
      headers: { "x-admin-pin": "2022" },
    });
    expect((await (await GET(r)).json()).scope).toBe("public");
  });

  it("rutas de gestión rechazan sin sesión o con cookie falsa", async () => {
    const { PATCH } = await import("@/app/api/settings/route");
    const { POST: closeCash } = await import("@/app/api/cash-closures/route");
    expect((await PATCH(req("/api/settings", { method: "PATCH", body: { is_open: false } }))).status).toBe(401);
    expect(
      (await closeCash(req("/api/cash-closures", { method: "POST", cookie: "cb_admin=9999999999999.abc" })))
        .status
    ).toBe(401);
    const { PATCH: patchOrder } = await import("@/app/api/orders/[code]/route");
    expect(
      (await patchOrder(req("/api/orders/CB-101", { method: "PATCH", body: { status: "completed" } }), ctx("CB-101")))
        .status
    ).toBe(401);
  });

  it("rechaza pedidos que modifican datos desde otro origen (CSRF)", async () => {
    const { PATCH } = await import("@/app/api/settings/route");
    const cookie = await login();
    const bad = await PATCH(
      req("/api/settings", { method: "PATCH", body: { is_open: true }, cookie, origin: "https://evil.example" })
    );
    expect(bad.status).toBe(401);
    const good = await PATCH(
      req("/api/settings", { method: "PATCH", body: { is_open: true }, cookie, origin: "https://campeonesbrg.vercel.app" })
    );
    expect(good.status).toBe(200);
  });

  it("logout borra la cookie", async () => {
    const { DELETE, GET } = await import("@/app/api/admin/auth/route");
    const out = await DELETE();
    expect(out.headers.get("set-cookie")).toMatch(/cb_admin=;/);
    expect((await GET(req("/api/admin/auth"))).status).toBe(401);
    expect((await GET(req("/api/admin/auth", { cookie: await login() }))).status).toBe(200);
  });

  it("cambiar el PIN exige el PIN de seguridad del dueño", async () => {
    const { PATCH } = await import("@/app/api/settings/route");
    const cookie = await login("2022", "9.9.9.9");
    const sinPin = await PATCH(
      req("/api/settings", { method: "PATCH", body: { admin_pin: "otro-pin-456" }, cookie })
    );
    expect(sinPin.status).toBe(403);
    const malPin = await PATCH(
      req("/api/settings", { method: "PATCH", body: { admin_pin: "otro-pin-456", security_pin: "mal" }, cookie })
    );
    expect(malPin.status).toBe(403);
  });

  it("cambiar el PIN cierra las otras sesiones y renueva la actual", async () => {
    const { PATCH } = await import("@/app/api/settings/route");
    const { GET } = await import("@/app/api/admin/auth/route");
    const oldCookie = await login("2022", "2.2.2.2");
    const res = await PATCH(
      req("/api/settings", {
        method: "PATCH",
        body: { admin_pin: "nuevo-pin-123", security_pin: "campeon" },
        cookie: oldCookie,
      })
    );
    expect(res.status).toBe(200);
    const renewed = (res.headers.get("set-cookie") ?? "").split(";")[0];
    expect((await GET(req("/api/admin/auth", { cookie: oldCookie }))).status).toBe(401);
    expect((await GET(req("/api/admin/auth", { cookie: renewed }))).status).toBe(200);
    // y el PIN viejo ya no entra, el nuevo sí
    const { POST } = await import("@/app/api/admin/auth/route");
    expect((await POST(req("/api/admin/auth", { method: "POST", body: { pin: "2022" }, ip: "3.3.3.3" }))).status).toBe(401);
    expect((await POST(req("/api/admin/auth", { method: "POST", body: { pin: "nuevo-pin-123" }, ip: "3.3.3.3" }))).status).toBe(200);
  });

  it("límite por IP y límite global de intentos fallidos", async () => {
    const { POST } = await import("@/app/api/admin/auth/route");
    const attempt = (pin: string, ip: string) =>
      POST(req("/api/admin/auth", { method: "POST", body: { pin }, ip }));

    // Por IP: tras PIN_MAX_FAILS fallos, bloquea incluso el PIN correcto
    for (let i = 0; i < PIN_MAX_FAILS; i++) expect((await attempt("mal", "7.7.7.7")).status).toBe(401);
    expect((await attempt("nuevo-pin-123", "7.7.7.7")).status).toBe(429);

    // Global: ataque repartido en muchas IPs distintas (cada una con pocos intentos)
    const { GET } = await import("@/app/api/state/route");
    const sessionBefore = await login("nuevo-pin-123", "6.6.6.6");
    let wrongAttempts = 0;
    let blockedAt = 0;
    for (let n = 1; n <= PIN_GLOBAL_MAX_FAILS + 5; n++) {
      const status = (await attempt("mal", `8.8.${Math.floor(n / 5)}.${n}`)).status;
      if (status === 429) {
        blockedAt = n;
        break;
      }
      wrongAttempts++;
    }
    expect(blockedAt).toBeGreaterThan(0);
    expect(wrongAttempts).toBeLessThanOrEqual(PIN_GLOBAL_MAX_FAILS);
    // Con el tope global alcanzado, una IP nueva con el PIN CORRECTO también queda bloqueada
    expect((await attempt("nuevo-pin-123", "9.9.9.200")).status).toBe(429);
    // ...pero la sesión que ya estaba abierta sigue funcionando
    expect((await (await GET(req("/api/state", { cookie: sessionBefore }))).json()).scope).toBe("admin");
  });
});
