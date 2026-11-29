"use client";

import { useCallback, useEffect, useState } from "react";
import type { AppStateSnapshot } from "@/types/domain";

function getSnapshotFingerprint(data: AppStateSnapshot): string {
  return JSON.stringify({
    mode: data.mode,
    scope: data.scope,
    settings: data.settings,
    products: data.products,
    orders: data.orders,
    cash_closures: data.cash_closures,
  });
}

/**
 * Sincronización viva por polling cada 2,5 s contra `/api/state`.
 * El navegador no se conecta directo a Supabase: con `adminPin` válido el servidor devuelve el
 * snapshot completo (pedidos y cierres); sin PIN solo devuelve configuración y carta.
 */
export function useAppState(initialState: AppStateSnapshot, adminPin?: string) {
  const [state, setState] = useState<AppStateSnapshot>(initialState);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/state", {
        cache: "no-store",
        headers: adminPin ? { "x-admin-pin": adminPin } : undefined,
      });
      if (!res.ok) return;
      const data = (await res.json()) as AppStateSnapshot;
      setState((prev) =>
        getSnapshotFingerprint(prev) === getSnapshotFingerprint(data) ? prev : data
      );
    } catch {
      // Mantiene el último estado válido si hay microcorte de red
    }
  }, [adminPin]);

  useEffect(() => {
    void refresh();
    const interval = window.setInterval(() => {
      void refresh();
    }, 2500);
    return () => window.clearInterval(interval);
  }, [refresh]);

  return { state, setState, refresh, isSyncing: false };
}
