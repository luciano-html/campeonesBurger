"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Check, ImageIcon, LifeBuoy, RefreshCw, RotateCcw } from "lucide-react";
import {
  REPORT_KIND_LABELS,
  REPORT_ORIGIN_LABELS,
  REPORT_URGENCY_LABELS,
  summarizeUserAgent,
} from "@/lib/error-reports";
import type { ErrorReport } from "@/types/domain";

type Filter = "open" | "resolved" | "all";

function formatDateTimeAR(iso: string): string {
  try {
    return new Intl.DateTimeFormat("es-AR", {
      timeZone: "America/Argentina/Buenos_Aires",
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/** Configuración → Reportes de problemas: lo que reportaron empleados, clientes y el sistema. */
export function ErrorReportsPanel({ onUnauthorized: onUnauthorizedProp }: { onUnauthorized: () => void }) {
  // Ref: el panel se re-renderiza con cada sondeo (2,5 s) y no debe recargar la lista por eso.
  const unauthorizedRef = useRef(onUnauthorizedProp);
  unauthorizedRef.current = onUnauthorizedProp;
  const onUnauthorized = useCallback(() => unauthorizedRef.current(), []);
  const [reports, setReports] = useState<ErrorReport[]>([]);
  const [filter, setFilter] = useState<Filter>("open");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyCode, setBusyCode] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [screenshots, setScreenshots] = useState<Record<string, string | null>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/error-reports", { cache: "no-store" });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = (await res.json()) as { reports?: ErrorReport[]; unavailable?: boolean };
      setReports(data.reports ?? []);
      setNotice(
        data.unavailable
          ? "Falta correr el schema.sql actualizado en Supabase: hasta entonces los reportes solo llegan por WhatsApp."
          : null
      );
    } catch {
      setNotice("No se pudieron cargar los reportes.");
    } finally {
      setLoading(false);
    }
  }, [onUnauthorized]);

  useEffect(() => {
    void load();
  }, [load]);

  const update = async (report: ErrorReport, status: "open" | "resolved") => {
    setBusyCode(report.code);
    try {
      const note = notes[report.code];
      const res = await fetch(`/api/error-reports/${report.code}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, ...(note !== undefined ? { note } : {}) }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = (await res.json()) as { report?: ErrorReport };
      if (data.report) {
        setReports((prev) => prev.map((r) => (r.code === report.code ? data.report! : r)));
      }
    } finally {
      setBusyCode(null);
    }
  };

  const loadScreenshot = async (code: string) => {
    const res = await fetch(`/api/error-reports/${code}`, { cache: "no-store" });
    if (res.status === 401) {
      onUnauthorized();
      return;
    }
    const data = (await res.json()) as { report?: ErrorReport };
    setScreenshots((prev) => ({ ...prev, [code]: data.report?.screenshot ?? null }));
  };

  const openCount = reports.filter((r) => r.status === "open").length;
  const visible = reports.filter((r) => filter === "all" || r.status === filter);

  return (
    <section className="rounded-2xl border border-navy-border bg-[#0E213B] p-5">
      <div className="flex items-center justify-between gap-2 border-b border-navy-border pb-3">
        <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#F8FAFC]">
          <LifeBuoy className="h-5 w-5 text-celeste" />
          Reportes de problemas
          {openCount > 0 && (
            <span className="rounded-full border border-red-400/50 bg-red-500/15 px-2 py-0.5 text-xs font-extrabold text-red-200 tabular-nums">
              {openCount} abiertos
            </span>
          )}
        </h2>
        <button
          type="button"
          onClick={() => void load()}
          aria-label="Actualizar reportes"
          className="inline-flex items-center justify-center rounded-xl border border-navy-border bg-[#071426] p-2 text-celeste-soft hover:border-celeste hover:text-[#F8FAFC]"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      <div className="mt-3 flex gap-2" role="group" aria-label="Filtrar reportes">
        {(
          [
            ["open", "Abiertos"],
            ["resolved", "Resueltos"],
            ["all", "Todos"],
          ] as [Filter, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setFilter(id)}
            aria-pressed={filter === id}
            className={`rounded-xl border px-3 py-1.5 text-xs font-bold ${
              filter === id
                ? "border-celeste bg-celeste/15 text-[#F8FAFC]"
                : "border-navy-border bg-[#071426] text-celeste-soft"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {notice && (
        <p className="mt-3 rounded-lg border border-amber-400/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          {notice}
        </p>
      )}

      <div className="mt-3 space-y-3">
        {!loading && visible.length === 0 && (
          <p className="text-sm text-celeste-soft">
            {filter === "open" ? "No hay problemas abiertos." : "No hay reportes para mostrar."}
          </p>
        )}
        {visible.map((r) => (
          <article
            key={r.id}
            className={`rounded-xl border p-3 text-sm ${
              r.status === "resolved"
                ? "border-navy-border bg-[#071426]"
                : r.urgency === "high"
                  ? "border-red-400/50 bg-red-500/10"
                  : "border-amber-400/40 bg-amber-500/5"
            }`}
          >
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono font-extrabold text-gold">{r.code}</span>
              <span className="text-celeste-soft tabular-nums">{formatDateTimeAR(r.created_at)}</span>
              <span className="rounded border border-navy-border px-1.5 py-0.5 font-bold text-celeste">
                {REPORT_ORIGIN_LABELS[r.origin]}
              </span>
              <span className="font-bold text-[#F8FAFC]">{REPORT_KIND_LABELS[r.kind]}</span>
              {r.origin !== "sistema" && r.origin !== "tienda" && (
                <span className={r.urgency === "high" ? "font-bold text-red-200" : "text-celeste-soft"}>
                  · {REPORT_URGENCY_LABELS[r.urgency]}
                </span>
              )}
              {r.status === "resolved" && (
                <span className="inline-flex items-center gap-1 font-bold text-emerald-200">
                  <Check className="h-3 w-3" /> Resuelto
                </span>
              )}
            </div>

            <p className="mt-2 whitespace-pre-wrap break-words text-[#F8FAFC]">{r.description}</p>
            {r.order_code && (
              <p className="mt-1 text-xs text-celeste-soft">
                Pedido: <span className="font-mono font-bold text-[#F8FAFC]">#{r.order_code}</span>
              </p>
            )}

            <details className="mt-2 text-xs text-celeste-soft">
              <summary className="cursor-pointer font-bold">Contexto técnico</summary>
              <ul className="mt-1 space-y-0.5 break-words">
                {r.context.section && <li>Sección: {r.context.section}</li>}
                {r.context.path && <li>Página: {r.context.path}</li>}
                {r.context.route && <li>Origen del error: {r.context.route}</li>}
                {r.context.user_agent && (
                  <li>
                    Dispositivo: {summarizeUserAgent(r.context.user_agent)}
                    {r.context.viewport ? ` (${r.context.viewport})` : ""}
                  </li>
                )}
                {r.context.app_version && <li>Versión: {r.context.app_version}</li>}
                {r.context.recent_errors?.map((e, i) => (
                  <li key={i} className="font-mono text-[11px]">
                    {e}
                  </li>
                ))}
              </ul>
            </details>

            {r.has_screenshot && (
              <div className="mt-2">
                {screenshots[r.code] ? (
                  <a href={screenshots[r.code]!} target="_blank" rel="noopener noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={screenshots[r.code]!}
                      alt={`Captura del reporte ${r.code}`}
                      className="max-h-64 rounded-lg border border-navy-border"
                    />
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => void loadScreenshot(r.code)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-celeste underline-offset-2 hover:underline"
                  >
                    <ImageIcon className="h-3.5 w-3.5" /> Ver captura
                  </button>
                )}
              </div>
            )}

            {r.note && r.status === "resolved" && notes[r.code] === undefined && (
              <p className="mt-2 text-xs text-emerald-200">Nota: {r.note}</p>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input
                value={notes[r.code] ?? r.note ?? ""}
                onChange={(e) => setNotes((prev) => ({ ...prev, [r.code]: e.target.value.slice(0, 500) }))}
                placeholder="Nota (ej: arreglado en la versión de hoy)"
                aria-label={`Nota del reporte ${r.code}`}
                className="min-w-0 flex-1 rounded-lg border border-navy-border bg-[#071426] px-2.5 py-1.5 text-xs text-[#F8FAFC] placeholder:text-celeste-soft/60"
              />
              {r.status === "open" ? (
                <button
                  type="button"
                  disabled={busyCode === r.code}
                  onClick={() => void update(r, "resolved")}
                  className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/60 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-extrabold text-emerald-100 disabled:opacity-50"
                >
                  <Check className="h-3.5 w-3.5" /> Marcar resuelto
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busyCode === r.code}
                  onClick={() => void update(r, "open")}
                  className="inline-flex items-center gap-1 rounded-lg border border-navy-border px-2.5 py-1.5 text-xs font-bold text-celeste-soft disabled:opacity-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reabrir
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
