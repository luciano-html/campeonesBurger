"use client";

import { Check, Copy, MessageCircle, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  WSP_MODES,
  copyToClipboard,
  onWspFeedback,
  openWspWeb,
  setWspMode,
  useWspMode,
  type WspFeedback,
} from "@/lib/wsp-send";

/** Selector de cómo se mandan los mensajes de WhatsApp desde este dispositivo (va en el header del panel). */
export function WspModeMenu() {
  const mode = useWspMode();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const current = WSP_MODES.find((m) => m.id === mode) ?? WSP_MODES[0];

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="true"
        aria-expanded={open}
        aria-label={`Cómo se envían los mensajes de WhatsApp: ${current.label}`}
        title={`Mensajes de WhatsApp: ${current.label}`}
        className="inline-flex items-center gap-1.5 rounded-xl border border-navy-border bg-[#0E213B] px-3 py-2 text-xs font-bold text-celeste-soft hover:border-celeste hover:text-[#F8FAFC]"
      >
        <MessageCircle className="h-4 w-4 text-emerald-300" />
        <span className="hidden lg:inline">WSP: {current.label}</span>
      </button>
      {open && (
        <div
          role="radiogroup"
          aria-label="Cómo enviar los mensajes de WhatsApp"
          className="fixed inset-x-3 z-50 mt-2 rounded-xl border border-navy-border bg-[#0B1B33] p-2 shadow-xl md:absolute md:inset-x-auto md:right-0 md:w-72"
        >
          <p className="px-2 pb-1 pt-1 text-[11px] font-bold uppercase tracking-wide text-celeste-soft">
            Enviar mensajes por (este equipo)
          </p>
          {WSP_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={m.id === mode}
              onClick={() => {
                setWspMode(m.id);
                setOpen(false);
              }}
              className={`flex w-full items-start gap-2 rounded-lg px-2 py-2 text-left transition ${
                m.id === mode ? "bg-emerald-500/15" : "hover:bg-navy-border/40"
              }`}
            >
              <span className="mt-0.5 h-4 w-4 shrink-0">
                {m.id === mode && <Check className="h-4 w-4 text-emerald-300" />}
              </span>
              <span>
                <span className="block text-xs font-extrabold text-[#F8FAFC]">{m.label}</span>
                <span className="block text-[11px] text-celeste-soft">{m.hint}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

const COPIED_AUTO_CLOSE_MS = 15000;

/** Aviso flotante después de copiar o cuando la app de escritorio no se abrió. */
export function WspFeedbackToast() {
  const [feedback, setFeedback] = useState<WspFeedback | null>(null);
  const [numberCopied, setNumberCopied] = useState(false);
  const [messageCopied, setMessageCopied] = useState(false);

  useEffect(() => {
    return onWspFeedback((next) => {
      setFeedback(next);
      setNumberCopied(false);
      setMessageCopied(false);
    });
  }, []);

  useEffect(() => {
    if (!feedback) return;
    const timer =
      feedback.kind === "copied" ? window.setTimeout(() => setFeedback(null), COPIED_AUTO_CLOSE_MS) : null;
    // Si la app de WhatsApp tomó el foco (se abrió tarde), el aviso de respaldo ya no hace falta.
    const onBlur = () => {
      if (feedback.kind === "fallback") setFeedback(null);
    };
    window.addEventListener("blur", onBlur);
    return () => {
      if (timer) window.clearTimeout(timer);
      window.removeEventListener("blur", onBlur);
    };
  }, [feedback]);

  if (!feedback) return null;

  const who = feedback.label.trim() || "el cliente";
  const lastDigits = feedback.phone ? ` (…${feedback.phone.slice(-4)})` : "";

  const copyMessage = async () => {
    setMessageCopied(await copyToClipboard(feedback.text));
  };
  const copyNumber = async () => {
    setNumberCopied(await copyToClipboard(feedback.phone));
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-3 bottom-4 z-[70] mx-auto w-auto max-w-md rounded-2xl border border-emerald-400/40 bg-[#0B1B33] p-3 shadow-2xl"
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1 text-xs text-[#F8FAFC]">
          {feedback.kind === "copied" && (
            <p>
              <span className="font-extrabold text-emerald-300">Mensaje copiado ✓</span> Pegalo en el chat de{" "}
              <strong>{who}</strong>
              {lastDigits}.
            </p>
          )}
          {feedback.kind === "fallback" && (
            <p>
              <span className="font-extrabold text-gold">¿No se abrió WhatsApp?</span> Puede que la app de
              escritorio no esté instalada o abierta. Probá con una de estas opciones para{" "}
              <strong>{who}</strong>.
            </p>
          )}
          {feedback.kind === "copy-failed" && (
            <div className="space-y-1.5">
              <p className="font-extrabold text-gold">No se pudo copiar solo. Copialo a mano:</p>
              <textarea
                readOnly
                value={feedback.text}
                onFocus={(e) => e.currentTarget.select()}
                rows={4}
                className="w-full rounded-lg border border-navy-border bg-[#071426] p-2 text-[11px] text-[#F8FAFC]"
              />
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={() => setFeedback(null)}
          aria-label="Cerrar aviso"
          className="rounded-lg p-1 text-celeste-soft hover:bg-navy-border/50 hover:text-[#F8FAFC]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {feedback.kind !== "copy-failed" && (
          <button
            type="button"
            onClick={() => void copyMessage()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/50 px-2.5 py-1.5 text-[11px] font-extrabold text-emerald-200 hover:bg-emerald-500/15"
          >
            {messageCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {messageCopied ? "Mensaje copiado" : "Copiar mensaje"}
          </button>
        )}
        {feedback.phone && (
          <button
            type="button"
            onClick={() => void copyNumber()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-navy-border px-2.5 py-1.5 text-[11px] font-extrabold text-celeste-soft hover:text-[#F8FAFC]"
          >
            {numberCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {numberCopied ? "Número copiado" : "Copiar número"}
          </button>
        )}
        {feedback.phone && (
          <button
            type="button"
            onClick={() => openWspWeb(feedback.phone, feedback.kind === "fallback" ? feedback.text : "")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-navy-border px-2.5 py-1.5 text-[11px] font-extrabold text-celeste-soft hover:text-[#F8FAFC]"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            Abrir en WhatsApp Web
          </button>
        )}
      </div>
    </div>
  );
}
