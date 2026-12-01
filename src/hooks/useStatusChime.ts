"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const SOUND_PREF_KEY = "cb_tracking_sound";

type AudioContextCtor = typeof AudioContext;

function getAudioContextCtor(): AudioContextCtor | null {
  if (typeof window === "undefined") return null;
  return (
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: AudioContextCtor }).webkitAudioContext ??
    null
  );
}

/**
 * Aviso sonoro (y vibración en Android) cuando cambia el estado de un pedido.
 * El sonido se sintetiza con Web Audio: no hay archivos ni dominios externos.
 * Los navegadores solo dejan sonar después de un toque del usuario, por eso el audio se
 * habilita con el primer toque o tecla en la página (`unlocked`).
 */
export function useStatusChime() {
  const contextRef = useRef<AudioContext | null>(null);
  const [enabled, setEnabled] = useState(true);
  const [unlocked, setUnlocked] = useState(false);

  useEffect(() => {
    try {
      if (window.localStorage.getItem(SOUND_PREF_KEY) === "off") setEnabled(false);
    } catch {
      // Storage bloqueado: queda activado
    }
  }, []);

  const ensureContext = useCallback((): AudioContext | null => {
    const Ctor = getAudioContextCtor();
    if (!Ctor) return null;
    if (!contextRef.current) contextRef.current = new Ctor();
    const ctx = contextRef.current;
    // "interrupted" (Safari/iOS al volver de otra app) también hay que reanudarlo
    if (ctx.state !== "running") void ctx.resume().catch(() => undefined);
    return ctx;
  }, []);

  useEffect(() => {
    // Los listeners quedan activos: cada toque vuelve a reanudar el audio si el navegador lo suspendió
    // (pasar a WhatsApp y volver lo deja en "suspended"/"interrupted").
    const unlock = () => {
      const ctx = ensureContext();
      if (ctx) setUnlocked(true);
    };
    const onVisible = () => {
      if (document.visibilityState === "visible" && contextRef.current) ensureContext();
    };
    const events = ["pointerdown", "click", "keydown", "touchstart", "touchend"] as const;
    events.forEach((name) => window.addEventListener(name, unlock, { passive: true }));
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      events.forEach((name) => window.removeEventListener(name, unlock));
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [ensureContext]);

  useEffect(() => {
    return () => {
      void contextRef.current?.close();
      contextRef.current = null;
    };
  }, []);

  /** Dos notas ascendentes, suaves, de ~0.6 s en total. */
  const playChime = useCallback(() => {
    const ctx = contextRef.current;
    if (!ctx) return;
    if (ctx.state !== "running") {
      // Intenta reanudar y suena apenas el navegador lo permite
      void ctx
        .resume()
        .then(() => {
          if (ctx.state === "running") playNotes(ctx);
        })
        .catch(() => undefined);
      return;
    }
    playNotes(ctx);
  }, []);

  function playNotes(ctx: AudioContext) {
    const start = ctx.currentTime + 0.02;
    const notes = [
      { freq: 784, at: 0 }, // Sol
      { freq: 1175, at: 0.16 }, // Re agudo
    ];
    for (const note of notes) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = note.freq;
      const t = start + note.at;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.28, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.45);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.5);
    }
  }

  const notify = useCallback(() => {
    if (!enabled) return;
    playChime();
    try {
      navigator.vibrate?.([120, 60, 120]);
    } catch {
      // Sin vibración disponible
    }
  }, [enabled, playChime]);

  const toggle = useCallback(() => {
    const next = !enabled;
    setEnabled(next);
    try {
      window.localStorage.setItem(SOUND_PREF_KEY, next ? "on" : "off");
    } catch {
      // Ignora storage bloqueado
    }
    if (next) {
      // El clic del botón ya habilitó el audio: suena de muestra
      ensureContext();
      setUnlocked(true);
      window.setTimeout(playChime, 60);
    }
  }, [enabled, ensureContext, playChime]);

  return { enabled, unlocked, notify, toggle };
}
