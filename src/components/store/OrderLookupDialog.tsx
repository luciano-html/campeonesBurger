"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronRight, Loader2, Search, X } from "lucide-react";
import { formatTimeAR } from "@/lib/format";
import { readRecentOrders, type RecentOrder } from "@/lib/recent-orders";

interface OrderLookupDialogProps {
  open: boolean;
  onClose: () => void;
}

function trackingHref(code: string, k: string): string {
  return `/p/${encodeURIComponent(code)}?k=${encodeURIComponent(k)}`;
}

export function OrderLookupDialog({ open, onClose }: OrderLookupDialogProps) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const wasOpenRef = useRef(false);
  const titleId = useId();
  const codeId = useId();
  const phoneId = useId();
  const errorId = useId();

  const [code, setCode] = useState("");
  const [phoneLast4, setPhoneLast4] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [recentOrders, setRecentOrders] = useState<RecentOrder[]>([]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!wasOpenRef.current) {
        wasOpenRef.current = true;
        setErrorMsg(null);
        setRecentOrders(readRecentOrders());
      }
      if (!dialog.open) dialog.showModal();
    } else {
      wasOpenRef.current = false;
      if (dialog.open) dialog.close();
    }
  }, [open]);

  // Fallback obligatorio (modern-web-guidance: light-dismiss-a-dialog)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if ("closedBy" in HTMLDialogElement.prototype) return;

    const handleBackdropClick = (event: MouseEvent) => {
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const isDialogContent =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (isDialogContent) return;
      dialog.close();
    };

    dialog.addEventListener("click", handleBackdropClick);
    return () => dialog.removeEventListener("click", handleBackdropClick);
  }, []);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (submitting) return;

    const cleanCode = code.trim();
    if (!cleanCode || phoneLast4.length !== 4) {
      setErrorMsg("Completá el número de pedido y los últimos 4 dígitos de tu teléfono.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/orders/lookup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: cleanCode, phone_last4: phoneLast4 }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        code?: string;
        k?: string;
        error?: string;
      };
      if (!res.ok || !data.code || !data.k) {
        setErrorMsg(data.error ?? "No pudimos buscar el pedido. Probá de nuevo.");
        return;
      }
      router.push(trackingHref(data.code, data.k));
      onClose();
    } catch {
      setErrorMsg("Sin conexión. Revisá tu internet y probá de nuevo.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto mb-0 w-full max-w-md rounded-t-3xl border border-navy-border bg-navy-surface p-0 text-[#F8FAFC] shadow-2xl sm:mb-auto sm:rounded-2xl"
    >
      <div className="flex max-h-[92dvh] flex-col">
        <div className="flex items-center justify-between border-b border-navy-border px-5 py-4">
          <h2 id={titleId} className="font-display text-2xl font-extrabold uppercase tracking-tight">
            Seguí tu pedido
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar búsqueda de pedido"
            className="flex h-11 w-11 items-center justify-center rounded-full border border-navy-border bg-navy-elevated text-[#F8FAFC] transition hover:border-celeste"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 overflow-y-auto px-5 py-5">
          {recentOrders.length > 0 && (
            <section aria-label="Pedidos hechos desde este celular">
              <h3 className="mb-2 text-sm font-bold text-[#F8FAFC]">Tus pedidos en este celular</h3>
              <ul className="space-y-2">
                {recentOrders.map((recent) => (
                  <li key={recent.code}>
                    <a
                      href={trackingHref(recent.code, recent.k)}
                      onClick={(event) => {
                        event.preventDefault();
                        router.push(trackingHref(recent.code, recent.k));
                        onClose();
                      }}
                      className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-navy-border bg-navy-deep/70 px-3.5 py-2.5 transition hover:border-celeste"
                    >
                      <span className="font-mono text-sm font-bold text-[#F8FAFC]">#{recent.code}</span>
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums text-celeste-soft">
                        {formatTimeAR(recent.created_at)} hs
                        <ChevronRight className="h-4 w-4 text-celeste" />
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            {recentOrders.length > 0 && (
              <p className="text-sm font-bold text-[#F8FAFC]">Buscar otro pedido</p>
            )}
            <div>
              <label htmlFor={codeId} className="mb-1 block text-xs font-bold text-celeste-soft">
                Número de pedido
              </label>
              <input
                id={codeId}
                value={code}
                onChange={(e) => setCode(e.target.value.slice(0, 16))}
                placeholder="CB-131"
                autoCapitalize="characters"
                autoComplete="off"
                spellCheck={false}
                required
                aria-invalid={Boolean(errorMsg)}
                aria-describedby={errorMsg ? errorId : undefined}
                className="w-full rounded-xl border border-navy-border bg-navy-deep px-3.5 py-3 font-mono text-base uppercase text-[#F8FAFC] placeholder:text-celeste-soft/70 focus:border-celeste focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor={phoneId} className="mb-1 block text-xs font-bold text-celeste-soft">
                Últimos 4 dígitos del teléfono
              </label>
              <input
                id={phoneId}
                value={phoneLast4}
                onChange={(e) => setPhoneLast4(e.target.value.replace(/\D/g, "").slice(0, 4))}
                placeholder="1234"
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                required
                aria-invalid={Boolean(errorMsg)}
                aria-describedby={errorMsg ? errorId : undefined}
                className="w-full rounded-xl border border-navy-border bg-navy-deep px-3.5 py-3 text-base tabular-nums tracking-[0.3em] text-[#F8FAFC] placeholder:tracking-[0.3em] placeholder:text-celeste-soft/70 focus:border-celeste focus:outline-none"
              />
              <p className="mt-1 text-xs text-celeste-soft">El mismo teléfono que cargaste al pedir.</p>
            </div>

            {errorMsg && (
              <p
                id={errorId}
                role="alert"
                className="rounded-xl border border-red-400/45 bg-red-950/40 px-3.5 py-2.5 text-sm text-red-100"
              >
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-gold px-4 py-3.5 text-sm font-extrabold text-navy-deep transition hover:bg-gold-hover disabled:cursor-wait disabled:opacity-80"
            >
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" />
                  Buscando…
                </>
              ) : (
                <>
                  <Search className="h-4 w-4" />
                  Ver estado
                </>
              )}
            </button>
          </form>

          <p className="text-center text-xs text-celeste-soft">
            ¿Pediste en el local? Consultá en el mostrador.
          </p>
        </div>
      </div>
    </dialog>
  );
}
