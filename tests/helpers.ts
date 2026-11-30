/** Utilidades para llamar a las rutas /api directamente (sin levantar el servidor). */

export function req(
  url: string,
  options: { method?: string; body?: unknown; cookie?: string; ip?: string; origin?: string } = {}
): Request {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    host: "campeonesbrg.vercel.app",
    "x-real-ip": options.ip ?? "10.0.0.1",
  };
  if (options.cookie) headers.cookie = options.cookie;
  if (options.origin) headers.origin = options.origin;
  return new Request(`https://campeonesbrg.vercel.app${url}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
}

export const ctx = (code: string) => ({ params: Promise.resolve({ code }) });

/** Inicia sesión con el PIN y devuelve la cookie lista para mandar (`cb_admin=...`). */
export async function login(pin = "2022", ip = "10.9.9.9"): Promise<string> {
  const { POST } = await import("@/app/api/admin/auth/route");
  const res = await POST(req("/api/admin/auth", { method: "POST", body: { pin }, ip }));
  if (res.status !== 200) throw new Error(`login falló: ${res.status}`);
  const setCookie = res.headers.get("set-cookie") ?? "";
  return setCookie.split(";")[0];
}
