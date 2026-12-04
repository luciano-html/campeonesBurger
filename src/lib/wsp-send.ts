"use client";

import { useSyncExternalStore } from "react";
import { buildDesktopWhatsappUrl, buildWebWhatsappUrl, parseWhatsappUrl } from "@/lib/whatsapp";

/**
 * Cómo se entregan los mensajes de WhatsApp desde el panel. Se guarda por dispositivo (cada PC puede
 * usar una forma distinta):
 * - desktop: abre el chat directo en la app de escritorio (esquema whatsapp://, sin pestañas).
 * - copy: copia el mensaje y el empleado lo pega en el chat.
 * - web: abre WhatsApp Web siempre en la misma pestaña.
 */
export type WspMode = "desktop" | "copy" | "web";

export const WSP_MODES: { id: WspMode; label: string; hint: string }[] = [
  { id: "desktop", label: "App de escritorio", hint: "Abre el chat directo en WhatsApp de la PC." },
  { id: "copy", label: "Copiar mensaje", hint: "Copia el texto y lo pegás en el chat." },
  { id: "web", label: "WhatsApp Web", hint: "Abre WhatsApp Web en una sola pestaña." },
];

const STORAGE_KEY = "cb_wsp_mode";
const MODE_EVENT = "cb-wsp-mode";
const FEEDBACK_EVENT = "cb-wsp-feedback";
/** Si la ventana no pierde el foco en este tiempo, se asume que la app no se abrió. */
const DESKTOP_FALLBACK_MS = 3000;

export function getWspMode(): WspMode {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw === "desktop" || raw === "copy" || raw === "web") return raw;
  } catch {
    /* almacenamiento bloqueado: se usa el modo por defecto */
  }
  return "desktop";
}

export function setWspMode(mode: WspMode): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    /* sin almacenamiento: el cambio vale solo hasta recargar */
  }
  window.dispatchEvent(new Event(MODE_EVENT));
}

function subscribeMode(callback: () => void): () => void {
  window.addEventListener(MODE_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(MODE_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export function useWspMode(): WspMode {
  return useSyncExternalStore(subscribeMode, getWspMode, () => "desktop" as WspMode);
}

export type WspFeedback = {
  kind: "copied" | "copy-failed" | "fallback";
  label: string;
  phone: string;
  text: string;
};

function emitFeedback(detail: WspFeedback): void {
  window.dispatchEvent(new CustomEvent<WspFeedback>(FEEDBACK_EVENT, { detail }));
}

export function onWspFeedback(handler: (feedback: WspFeedback) => void): () => void {
  const listener = (event: Event) => handler((event as CustomEvent<WspFeedback>).detail);
  window.addEventListener(FEEDBACK_EVENT, listener);
  return () => window.removeEventListener(FEEDBACK_EVENT, listener);
}

/** Copia al portapapeles. Debe llamarse dentro de un clic del usuario. */
export function copyToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard?.writeText) {
    return navigator.clipboard.writeText(text).then(
      () => true,
      () => legacyCopy(text)
    );
  }
  return Promise.resolve(legacyCopy(text));
}

function legacyCopy(text: string): boolean {
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

/** Abre WhatsApp Web siempre en la misma pestaña (nombre fijo) para no apilar ventanas. */
export function openWspWeb(phone: string, text: string): void {
  window.open(buildWebWhatsappUrl(phone, text), "cb_wsp");
}

function launchDesktop(phone: string, text: string, label: string): void {
  const link = document.createElement("a");
  link.href = buildDesktopWhatsappUrl(phone, text);
  link.style.display = "none";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  // No hay forma de saber si la app está instalada: si la ventana no pierde el foco, se ofrece el respaldo.
  let left = false;
  const markLeft = () => {
    left = true;
  };
  window.addEventListener("blur", markLeft, { once: true });
  document.addEventListener("visibilitychange", markLeft, { once: true });
  window.setTimeout(() => {
    window.removeEventListener("blur", markLeft);
    document.removeEventListener("visibilitychange", markLeft);
    if (!left) emitFeedback({ kind: "fallback", label, phone, text });
  }, DESKTOP_FALLBACK_MS);
}

/** Entrega un mensaje (link `wa.me` generado por las plantillas) según el modo elegido en este dispositivo. */
export function sendWsp(url: string, label = ""): void {
  const { phone, text } = parseWhatsappUrl(url);
  // Sin texto (solo abrir el chat) no tiene sentido «copiar»: se abre el chat en la app.
  const mode = getWspMode() === "copy" && !text ? "desktop" : getWspMode();
  if (mode === "copy") {
    void copyToClipboard(text).then((ok) =>
      emitFeedback({ kind: ok ? "copied" : "copy-failed", label, phone, text })
    );
    return;
  }
  if (mode === "web") {
    openWspWeb(phone, text);
    return;
  }
  launchDesktop(phone, text, label);
}

/**
 * onClick para los `<a href="wa.me/...">` del panel. Con Ctrl/Cmd/Shift se respeta el comportamiento
 * normal del navegador (abrir el link en otra pestaña).
 */
export function wspClick(
  event: { preventDefault(): void; ctrlKey?: boolean; metaKey?: boolean; shiftKey?: boolean },
  url: string,
  label?: string
): void {
  if (event.ctrlKey || event.metaKey || event.shiftKey) return;
  event.preventDefault();
  sendWsp(url, label);
}
