"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { Camera, Check, MessageCircle, Send, X } from "lucide-react";
import { collectClientContext, compressScreenshot, installErrorCapture } from "@/lib/error-capture";
import { DEVELOPER_WHATSAPP } from "@/lib/developer";
import {
  buildErrorReportWhatsappText,
  buildErrorReportWhatsappUrl,
  MAX_REPORT_DESCRIPTION,
  REPORT_KIND_LABELS,
  REPORT_URGENCY_LABELS,
} from "@/lib/error-reports";
import type { ErrorReport, ErrorReportKind, ErrorReportUrgency } from "@/types/domain";

installErrorCapture();

type Surface = "panel" | "tienda";

interface Props {
  open: boolean;
  onClose: () => void;
  /** `panel`: panel o pantalla de PIN (aviso al desarrollador). `tienda`: clientes (aviso al local). */
  surface: Surface;
  /** Sección donde se abrió (Pedidos, Configuración, Tienda…). */
  section?: string;
  defaultOrderCode?: string;
  /** Error técnico que mostró la pantalla de error, para adjuntarlo. */
  technicalError?: string;
  /** WhatsApp del local (tienda) por si no se puede guardar el reporte. */
  storeWhatsapp?: string;
}

const PANEL_KINDS: ErrorReportKind[] = ["bug", "order", "suggestion"];
const STORE_KINDS: { id: ErrorReportKind; label: string }[] = [
  { id: "bug", label: "Algo no funciona en la página" },
  { id: "order", label: "Problema con mi pedido" },
];

type Done = { report: ErrorReport | null; whatsappUrl: string; saved: boolean };

export function ReportProblemDialog({
  open,
  onClose,
  surface,
  section,
  defaultOrderCode,
  technicalError,
  storeWhatsapp,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const wasOpenRef = useRef(false);
  const titleId = useId();
  const descId = useId();
  const orderId = useId();
  const fileId = useId();
  const isPanel = surface === "panel";

  const [kind, setKind] = useState<ErrorReportKind>("bug");
  const [urgency, setUrgency] = useState<ErrorReportUrgency>("low");
  const [description, setDescription] = useState("");
  const [orderCode, setOrderCode] = useState("");
  const [screenshot, setScreenshot] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!wasOpenRef.current) {
        wasOpenRef.current = true;
        setKind(defaultOrderCode ? "order" : "bug");
        setUrgency("low");
        setDescription("");
        setOrderCode(defaultOrderCode ?? "");
        setScreenshot(null);
        setErrorMsg(null);
        setDone(null);
      }
      if (!dialog.open) dialog.showModal();
    } else {
      wasOpenRef.current = false;
      if (dialog.open) dialog.close();
    }
  }, [open, defaultOrderCode]);

  // Fallback de cierre al tocar afuera para navegadores sin `closedby`
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if ("closedBy" in HTMLDialogElement.prototype) return;
    const handleBackdropClick = (event: MouseEvent) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) dialog.close();
    };
    dialog.addEventListener("click", handleBackdropClick);
    return () => dialog.removeEventListener("click", handleBackdropClick);
  }, []);

  const handleFile = async (file: File | undefined) => {
    setErrorMsg(null);
    if (!file) return;
    try {
      setScreenshot(await compressScreenshot(file));
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : "No se pudo usar esa imagen.");
    }
  };

  const fallbackPhone = isPanel ? DEVELOPER_WHATSAPP : (storeWhatsapp ?? "").replace(/\D/g, "");

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;
    if (description.trim().length < 3) {
      setErrorMsg("Contá brevemente qué pasó.");
      return;
    }
    setSubmitting(true);
    setErrorMsg(null);
    const context = collectClientContext(section);
    if (technicalError) {
      context.recent_errors = [technicalError, ...(context.recent_errors ?? [])].slice(0, 5);
    }
    const payload = {
      surface,
      kind,
      urgency,
      description: description.trim(),
      order_code: orderCode.trim() || null,
      context,
      screenshot: isPanel ? screenshot : null,
    };
    const draft = {
      code: "",
      origin: isPanel ? ("panel" as const) : ("tienda" as const),
      kind,
      urgency,
      description: payload.description,
      order_code: payload.order_code,
      context,
      has_screenshot: false,
    };
    try {
      const res = await fetch("/api/error-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        report?: ErrorReport;
        notify_whatsapp?: string;
        error?: string;
        fallback?: boolean;
      };
      const phone = (data.notify_whatsapp ?? fallbackPhone).replace(/\D/g, "");
      if (res.ok && data.report) {
        setDone({
          report: data.report,
          saved: true,
          whatsappUrl: phone
            ? buildErrorReportWhatsappUrl(phone, buildErrorReportWhatsappText(data.report))
            : "",
        });
      } else if (data.fallback && phone) {
        setDone({
          report: null,
          saved: false,
          whatsappUrl: buildErrorReportWhatsappUrl(phone, buildErrorReportWhatsappText(draft)),
        });
      } else {
        setErrorMsg(data.error ?? "No se pudo enviar el reporte. Probá de nuevo.");
      }
    } catch {
      if (fallbackPhone) {
        setDone({
          report: null,
          saved: false,
          whatsappUrl: buildErrorReportWhatsappUrl(fallbackPhone, buildErrorReportWhatsappText(draft)),
        });
      } else {
        setErrorMsg("Sin conexión. Probá de nuevo en un rato.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  const inputClass =
    "w-full rounded-xl border border-navy-border bg-navy-deep px-3.5 py-3 text-sm text-[#F8FAFC] placeholder:text-celeste-soft/70 focus:border-celeste focus:outline-none";
  const chipClass = (active: boolean) =>
    `rounded-xl border px-3 py-2 text-xs font-bold transition ${
      active
        ? "border-celeste bg-celeste/15 text-[#F8FAFC]"
        : "border-navy-border bg-navy-deep text-celeste-soft hover:border-celeste/60"
    }`;

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={titleId}
      onClose={onClose}
      className="cb-dialog m-auto mb-0 w-full max-w-md rounded-t-3xl border border-navy-border bg-navy-surface p-0 text-[#F8FAFC] shadow-2xl sm:mb-auto sm:rounded-2xl"
    >
      <div className="flex max-h-[92dvh] flex-col">
        <div className="flex items-center justify-between border-b border-navy-border px-5 py-4">
          <h2 id={titleId} className="text-lg font-extrabold">
            {isPanel ? "Reportar un problema" : "Avisanos de un problema"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-navy-border bg-navy-elevated text-[#F8FAFC] transition hover:border-celeste"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {done ? (
          <div className="space-y-4 overflow-y-auto px-5 py-5">
            <div className="rounded-xl border border-emerald-400/40 bg-emerald-500/10 p-3 text-sm">
              <p className="flex items-center gap-1.5 font-extrabold text-emerald-200">
                <Check className="h-4 w-4" />
                {done.saved ? `Reporte ${done.report?.code} guardado` : "No se pudo guardar el reporte"}
              </p>
              <p className="mt-1 text-celeste-soft">
                {done.whatsappUrl
                  ? isPanel
                    ? "Último paso: mandá el aviso por WhatsApp al desarrollador."
                    : "Último paso: mandá el aviso por WhatsApp al local."
                  : "Gracias por avisar. Lo vamos a revisar."}
              </p>
            </div>
            {done.whatsappUrl && (
              <a
                href={done.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => window.setTimeout(onClose, 300)}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-extrabold text-navy-deep transition hover:bg-emerald-400"
              >
                <MessageCircle className="h-4 w-4" />
                Enviar aviso por WhatsApp
              </a>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="space-y-4 overflow-y-auto px-5 py-5">
            <fieldset>
              <legend className="mb-1.5 text-xs font-bold text-celeste-soft">¿Qué tipo de problema?</legend>
              <div className="flex flex-wrap gap-2">
                {isPanel
                  ? PANEL_KINDS.map((k) => (
                      <button key={k} type="button" onClick={() => setKind(k)} className={chipClass(kind === k)} aria-pressed={kind === k}>
                        {REPORT_KIND_LABELS[k]}
                      </button>
                    ))
                  : STORE_KINDS.map((k) => (
                      <button key={k.id} type="button" onClick={() => setKind(k.id)} className={chipClass(kind === k.id)} aria-pressed={kind === k.id}>
                        {k.label}
                      </button>
                    ))}
              </div>
            </fieldset>

            <div>
              <label htmlFor={descId} className="mb-1 block text-xs font-bold text-celeste-soft">
                ¿Qué pasó?
              </label>
              <textarea
                id={descId}
                value={description}
                onChange={(e) => setDescription(e.target.value.slice(0, MAX_REPORT_DESCRIPTION))}
                rows={4}
                required
                placeholder={
                  isPanel
                    ? "Ej: toco Confirmar a cocina y no pasa nada"
                    : "Ej: no puedo terminar el pedido, el botón no responde"
                }
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor={orderId} className="mb-1 block text-xs font-bold text-celeste-soft">
                Número de pedido (opcional)
              </label>
              <input
                id={orderId}
                value={orderCode}
                onChange={(e) => setOrderCode(e.target.value.slice(0, 16))}
                placeholder="CB-135"
                autoCapitalize="characters"
                autoComplete="off"
                className={`${inputClass} font-mono uppercase`}
              />
            </div>

            {isPanel && (
              <fieldset>
                <legend className="mb-1.5 text-xs font-bold text-celeste-soft">Urgencia</legend>
                <div className="flex flex-wrap gap-2">
                  {(["low", "high"] as ErrorReportUrgency[]).map((u) => (
                    <button key={u} type="button" onClick={() => setUrgency(u)} className={chipClass(urgency === u)} aria-pressed={urgency === u}>
                      {REPORT_URGENCY_LABELS[u]}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}

            {isPanel && (
              <div>
                <label
                  htmlFor={fileId}
                  className="flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-navy-border px-3 py-2.5 text-xs font-bold text-celeste-soft transition hover:border-celeste"
                >
                  <Camera className="h-4 w-4 text-celeste" />
                  {screenshot ? "Captura adjunta · cambiar" : "Adjuntar captura de pantalla (opcional)"}
                </label>
                <input
                  id={fileId}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="sr-only"
                  onChange={(e) => void handleFile(e.target.files?.[0])}
                />
                {screenshot && (
                  <div className="mt-2 flex items-start gap-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={screenshot} alt="Vista previa de la captura" className="max-h-32 rounded-lg border border-navy-border" />
                    <button
                      type="button"
                      onClick={() => setScreenshot(null)}
                      className="text-xs font-bold text-celeste-soft underline hover:text-[#F8FAFC]"
                    >
                      Quitar
                    </button>
                  </div>
                )}
              </div>
            )}

            <p className="text-[11px] text-celeste-soft">
              {isPanel
                ? "Se adjuntan solos la sección, el dispositivo, la versión de la app y los últimos errores técnicos."
                : "No incluyas datos de tarjetas ni contraseñas."}
            </p>

            {errorMsg && (
              <p role="alert" className="rounded-lg border border-red-400/40 bg-red-500/10 px-3 py-2 text-xs font-semibold text-red-200">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gold px-4 py-3 text-sm font-extrabold text-navy-deep transition hover:bg-gold-hover disabled:opacity-60"
            >
              <Send className="h-4 w-4" />
              {submitting ? "Enviando..." : "Enviar reporte"}
            </button>
          </form>
        )}
      </div>
    </dialog>
  );
}
