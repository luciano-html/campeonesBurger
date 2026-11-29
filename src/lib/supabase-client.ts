import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Cliente de Supabase EXCLUSIVO del servidor.
 *
 * - Con `SUPABASE_SERVICE_ROLE_KEY` (o `SUPABASE_SECRET_KEY`) el servidor ignora RLS y las
 *   tablas pueden quedar cerradas para `anon` (configuración recomendada y obligatoria en producción).
 * - Sin esa clave usa la key pública (`NEXT_PUBLIC_SUPABASE_*`) para no romper el entorno
 *   antes de migrar: solo funciona mientras las políticas RLS sigan abiertas.
 * - El navegador NUNCA se conecta a Supabase: todo pasa por las rutas `/api`.
 */

function getSupabaseUrl(): string {
  return (
    process.env.SUPABASE_URL?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ||
    ""
  );
}

function getServerSecretKey(): string {
  return (
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    ""
  );
}

function getPublicKey(): string {
  return (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_DEFAULT_KEY?.trim() ||
    ""
  );
}

export function isSupabaseConfigured(): boolean {
  return Boolean(getSupabaseUrl() && (getServerSecretKey() || getPublicKey()));
}

/** `true` cuando el servidor usa la clave secreta (RLS puede estar cerrado para anon). */
export function isSupabaseSecretKeyConfigured(): boolean {
  return Boolean(getSupabaseUrl() && getServerSecretKey());
}

/** Host de Supabase (para validar URLs de imágenes y armar la CSP). */
export function getSupabaseHost(): string | null {
  const url = getSupabaseUrl();
  if (!url) return null;
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}

export function createSupabaseServerClient(): SupabaseClient | null {
  const url = getSupabaseUrl();
  const key = getServerSecretKey() || getPublicKey();
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
