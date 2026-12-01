"use client";

import { sanitizeReportPath } from "@/lib/error-reports";
import type { ErrorReportContext } from "@/types/domain";

/**
 * Registra en memoria los últimos errores técnicos del navegador (sin mandarlos a ningún lado).
 * Se adjuntan solo cuando alguien envía un reporte de problema.
 */
const MAX_ERRORS = 5;
const recent: string[] = [];
let installed = false;

function remember(message: string) {
  const clean = message.replace(/\s+/g, " ").trim().slice(0, 300);
  if (!clean) return;
  const time = new Date().toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit" });
  recent.unshift(`${time} ${clean}`);
  recent.length = Math.min(recent.length, MAX_ERRORS);
}

export function rememberClientError(error: unknown) {
  if (error instanceof Error) remember(`${error.name}: ${error.message}`);
  else remember(String(error));
}

export function installErrorCapture() {
  if (installed || typeof window === "undefined") return;
  installed = true;
  window.addEventListener("error", (event) => {
    rememberClientError(event.error ?? event.message);
  });
  window.addEventListener("unhandledrejection", (event) => {
    rememberClientError(event.reason);
  });
}

export function getRecentClientErrors(): string[] {
  return [...recent];
}

export function collectClientContext(section?: string): ErrorReportContext {
  if (typeof window === "undefined") return { section };
  return {
    section,
    path: sanitizeReportPath(window.location.pathname),
    user_agent: navigator.userAgent.slice(0, 300),
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    recent_errors: getRecentClientErrors(),
  };
}

/** Achica la captura a 1280 px de lado mayor y la pasa a JPEG (≈150–400 KB). */
export async function compressScreenshot(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
    throw new Error("La captura tiene que ser una imagen PNG, JPG o WebP.");
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("No se pudo leer la imagen."));
      el.src = url;
    });
    const scale = Math.min(1, 1280 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No se pudo procesar la imagen.");
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.75);
  } finally {
    URL.revokeObjectURL(url);
  }
}
