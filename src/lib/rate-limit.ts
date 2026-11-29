import { createSupabaseServerClient, isSupabaseConfigured } from "@/lib/supabase-client";

/**
 * Límite de intentos por clave (IP, teléfono, etc.).
 *
 * Con Supabase usa la función `public.rate_limit_hit` (compartida entre todas las instancias
 * serverless de Vercel). Si la función todavía no existe (antes de correr `supabase/schema.sql`)
 * o no hay Supabase, usa un contador en memoria por instancia como respaldo.
 */

interface MemoryBucket {
  hits: number;
  resetAt: number;
}

const memoryBuckets = new Map<string, MemoryBucket>();
let lastPurge = 0;

function purgeMemory(now: number) {
  if (now - lastPurge < 60_000) return;
  lastPurge = now;
  for (const [key, bucket] of memoryBuckets) {
    if (bucket.resetAt <= now) memoryBuckets.delete(key);
  }
}

function memoryHit(key: string, limit: number, windowSeconds: number, increment: boolean): boolean {
  const now = Date.now();
  purgeMemory(now);
  let bucket = memoryBuckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { hits: 0, resetAt: now + windowSeconds * 1000 };
    memoryBuckets.set(key, bucket);
  }
  if (increment) bucket.hits += 1;
  return increment ? bucket.hits <= limit : bucket.hits < limit;
}

export interface RateLimitOptions {
  /** Cantidad máxima de eventos dentro de la ventana. */
  limit: number;
  windowSeconds: number;
  /** `false` solo consulta (no suma). Default `true`. */
  increment?: boolean;
}

/** Devuelve `true` si la acción está permitida. */
export async function rateLimit(key: string, options: RateLimitOptions): Promise<boolean> {
  const { limit, windowSeconds } = options;
  const increment = options.increment !== false;
  const safeKey = key.slice(0, 160);

  if (isSupabaseConfigured()) {
    const supabase = createSupabaseServerClient();
    if (supabase) {
      try {
        const { data, error } = await supabase.rpc("rate_limit_hit", {
          p_key: safeKey,
          p_limit: limit,
          p_window_seconds: windowSeconds,
          p_increment: increment,
        });
        if (!error && typeof data === "boolean") return data;
      } catch {
        // Cae al contador en memoria
      }
    }
  }

  return memoryHit(safeKey, limit, windowSeconds, increment);
}
