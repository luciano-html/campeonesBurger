"use client";

import { useEffect, useMemo, useState } from "react";
import { resolveStoreOpen, type StoreOpenState } from "@/lib/store-schedule";
import type { StoreSettings } from "@/types/domain";

/**
 * Estado real del local (switch manual + horario automático), recalculado cada 20 s para que la
 * tienda y el panel se abran y cierren solos sin recargar.
 */
export function useStoreOpen(settings: StoreSettings): StoreOpenState {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 20_000);
    return () => window.clearInterval(id);
  }, []);
  return useMemo(
    () => resolveStoreOpen(settings, new Date(now)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      now,
      settings.is_open,
      settings.auto_schedule,
      settings.weekly_schedule,
      settings.manual_override_until,
    ]
  );
}

/** Mismos ajustes pero con `is_open` ya resuelto: así el resto de la tienda no cambia. */
export function useEffectiveSettings(settings: StoreSettings): StoreSettings {
  const { open } = useStoreOpen(settings);
  return useMemo(
    () => (settings.is_open === open ? settings : { ...settings, is_open: open }),
    [settings, open]
  );
}
