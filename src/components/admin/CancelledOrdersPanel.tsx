"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Trash2, X } from "lucide-react";
import { formatARS, formatTimeAR } from "@/lib/format";
import type { Order } from "@/types/domain";

/**
 * Vista «Canceladas»: las comandas que se eliminaron del tablero quedan guardadas acá.
 * Para borrarlas de verdad hace falta el PIN de borrado (se valida en el servidor).
 */
export function CancelledOrdersPanel({
  orders,
  onChanged,
  onUnauthorized,
}: {
  orders: Order[];
  onChanged: () => void;
  onUnauthorized: () => void;
}) {
  const [target, setTarget] = useState<Order | null>(null);
  const cancelled = orders
    .filter((o) => o.status === "cancelled")
    .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h2 className="text-base font-extrabold text-[#F8FAFC]">Comandas canceladas</h2>
        <p className="mt-1 text-xs text-celeste-soft">
          Acá quedan guardadas las comandas eliminadas del tablero. No suman a las ganancias. Para borrarlas
          definitivamente hace falta el PIN.
        </p>
      </div>

      {cancelled.length === 0 ? (
        <p className="rounded-2xl border border-navy-border bg-[#0E213B] p-6 text-center text-xs text-celeste-soft">
          No hay comandas canceladas.
        </p>
      ) : (
        <ul className="space-y-2.5">
          {cancelled.map((o) => (
            <li key={o.id} className="rounded-2xl border border-navy-border bg-[#0E213B] p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-mono text-sm font-extrabold text-gold">#{o.code}</p>
                  <p className="text-xs font-bold text-[#F8FAFC]">{o.customer_name}</p>
                  <p className="text-[11px] text-celeste-soft">
                    {new Date(o.created_at).toLocaleDateString("es-AR", { timeZone: "America/Argentina/Buenos_Aires" })}{" "}
                    {formatTimeAR(o.created_at)}
                  </p>
                </div>
                <p className="text-sm font-extrabold tabular-nums text-gold">{formatARS(o.total)}</p>
              </div>
              <ul className="mt-2 space-y-0.5 text-[11px] text-celeste-soft">
                {o.items.map((it, i) => (
                  <li key={i}>
                    {it.quantity}× {it.name}
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex justify-end">
                <button
                  type="button"
                  onClick={() => setTarget(o)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-400/60 bg-red-500/25 px-3 py-2 text-xs font-extrabold text-red-100 hover:bg-red-500/35"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Eliminar definitivamente
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      <PinDeleteDialog
        order={target}
        onClose={() => setTarget(null)}
        onDeleted={() => {
          setTarget(null);
          onChanged();
        }}
        onUnauthorized={onUnauthorized}
      />
    </div>
  );
}

function PinDeleteDialog({
  order,
  onClose,
  onDeleted,
  onUnauthorized,
}: {
  order: Order | null;
  onClose: () => void;
  onDeleted: () => void;
  onUnauthorized: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (order) {
      setPin("");
      setErrorMsg(null);
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [order]);

  const confirm = async () => {
    if (!order || !pin) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/orders/${order.code}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });
      if (res.status === 401) {
        onUnauthorized();
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error || "No se pudo eliminar.");
      onDeleted();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error al eliminar.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-full max-w-sm rounded-2xl border border-navy-border bg-[#0E213B] p-0 text-[#F8FAFC] shadow-2xl"
    >
      {order && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void confirm();
          }}
          className="flex flex-col"
        >
          <div className="flex items-center justify-between border-b border-navy-border px-5 py-4">
            <h2 id={titleId} className="text-base font-extrabold">
              Eliminar <span className="font-mono text-gold">#{order.code}</span> para siempre
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-navy-border bg-[#071426] hover:border-celeste"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="space-y-3 px-5 py-4 text-xs text-celeste-soft">
            <p>Esta acción no se puede deshacer. Ingresá el PIN para confirmar.</p>
            <input
              type="password"
              autoComplete="off"
              autoFocus
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="PIN"
              aria-label="PIN de borrado"
              className="w-full rounded-xl border border-navy-border bg-[#071426] px-3 py-2.5 text-sm text-[#F8FAFC] outline-none focus:border-celeste"
            />
            {errorMsg && (
              <p className="rounded-xl border border-red-400/50 bg-red-950/60 p-3 font-semibold text-red-100">
                {errorMsg}
              </p>
            )}
          </div>
          <div className="flex items-center justify-end gap-2 border-t border-navy-border px-5 py-3.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-navy-border bg-[#071426] px-4 py-2.5 text-xs font-bold text-celeste-soft hover:text-[#F8FAFC]"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={busy || !pin}
              className="rounded-xl border border-red-400/60 bg-red-500/25 px-4 py-2.5 text-xs font-extrabold text-red-100 hover:bg-red-500/35 disabled:opacity-50"
            >
              {busy ? "Eliminando..." : "Eliminar definitivamente"}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
