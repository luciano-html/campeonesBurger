"use client";

import { useCallback, useEffect, useState } from "react";
import { getSupabaseBrowserClient } from "@/lib/supabase-client";
import type { AppStateSnapshot } from "@/types/domain";

export function useAppState(initialState: AppStateSnapshot) {
  const [state, setState] = useState<AppStateSnapshot>(initialState);
  const [isSyncing, setIsSyncing] = useState(false);

  const refresh = useCallback(async () => {
    try {
      setIsSyncing(true);
      const res = await fetch("/api/state", { cache: "no-store" });
      if (!res.ok) return;
      const data = (await res.json()) as AppStateSnapshot;
      setState(data);
    } catch {
      // Mantiene el último estado válido si hay microcorte de red
    } finally {
      setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    const interval = window.setInterval(() => {
      void refresh();
    }, 2500);

    const supabase = getSupabaseBrowserClient();
    if (!supabase || state.mode !== "supabase") {
      return () => window.clearInterval(interval);
    }

    const channel = supabase
      .channel("campeones-live-sync")
      .on("postgres_changes", { event: "*", schema: "public", table: "orders" }, () => {
        void refresh();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "store_settings" }, () => {
        void refresh();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "products" }, () => {
        void refresh();
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "cash_closures" }, () => {
        void refresh();
      })
      .subscribe();

    return () => {
      window.clearInterval(interval);
      void supabase.removeChannel(channel);
    };
  }, [refresh, state.mode]);

  return { state, setState, refresh, isSyncing };
}
