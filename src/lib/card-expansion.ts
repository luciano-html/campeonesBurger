"use client";

import { useEffect, useState } from "react";

/**
 * Qué tarjetas de pedido están desplegadas en el panel. Se recuerda en el navegador para que no
 * se cierren solas con la actualización automática ni al recargar.
 */
const STORAGE_KEY = "cb_expanded_orders";
const EVENT = "cb-card-expansion";
const MAX_REMEMBERED = 80;

function read(): Set<string> {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return new Set(Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export function setCardsExpanded(ids: string[], expanded: boolean): void {
  const set = read();
  for (const id of ids) {
    if (expanded) set.add(id);
    else set.delete(id);
  }
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...set].slice(-MAX_REMEMBERED)));
  } catch {
    // Storage bloqueado: igual se avisa a las tarjetas abiertas en esta pantalla
  }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: { ids, expanded } }));
}

/** Conjunto de tarjetas desplegadas; se actualiza cuando cualquier tarjeta o columna cambia. */
export function useExpandedCards(): Set<string> {
  const [set, setSet] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    setSet(read());
    const onChange = () => setSet(read());
    window.addEventListener(EVENT, onChange);
    window.addEventListener("storage", onChange);
    return () => {
      window.removeEventListener(EVENT, onChange);
      window.removeEventListener("storage", onChange);
    };
  }, []);
  return set;
}
