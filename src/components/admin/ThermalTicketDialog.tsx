"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Printer, X } from "lucide-react";
import { formatARS, formatTimeAR } from "@/lib/format";
import { getTicketPayment } from "@/lib/ticket-payment";
import { formatScheduledTime } from "@/lib/scheduled-time";
import { getOrderTotalPatties } from "@/lib/supplies";
import type { Order } from "@/types/domain";

interface ThermalTicketDialogProps {
  order: Order | null;
  onClose: () => void;
}

const TICKET_TOTALS_STORAGE_KEY = "cb_ticket_totals_v1";

function TicketReceiptContent({
  order,
  showTotals,
}: {
  order: Order;
  showTotals: boolean;
}) {
  const totalPatties = getOrderTotalPatties(order);
  const shouldShowFooter = showTotals && totalPatties > 0;
  const payment = getTicketPayment(order);
  const scheduledLabel = formatScheduledTime(order.scheduled_time);

  return (
    <div className="mx-auto w-full max-w-[302px] border border-slate-300 bg-white p-4 font-mono text-xs text-black shadow-md print:max-w-none print:border-none print:p-0 print:shadow-none">
      {/* Cabecera */}
      <div className="border-b-2 border-dashed border-black pb-2.5 text-center">
        <p className="text-sm font-bold uppercase tracking-wider">CAMPEONES BURGER</p>
        <p className="text-[11px] font-bold uppercase">COMANDA DE COCINA</p>
        <p className="mt-1.5 text-2xl font-extrabold tracking-tight tabular-nums">#{order.code}</p>
        <p className="mt-0.5 text-[11px] font-bold uppercase tabular-nums">
          {order.fulfillment_type === "delivery" ? "DELIVERY" : "RETIRA EN LOCAL"} ·{" "}
          {formatTimeAR(order.created_at)} HS
        </p>
      </div>

      {/* Cliente y dirección destacada */}
      <div className="border-b-2 border-dashed border-black py-2.5 text-left">
        <p className="text-xs font-extrabold uppercase">CLIENTE: {order.customer_name}</p>
        {order.customer_phone.trim() && (
          <p className="mt-0.5 text-[11px] font-bold tabular-nums">
            TEL: {order.customer_phone.trim()}
          </p>
        )}

        {order.fulfillment_type === "delivery" ? (
          <div className="mt-2 border-2 border-black p-2">
            <p className="text-[10px] font-extrabold uppercase tracking-wide">
              ENVIAR A{order.delivery_zone_name ? ` (${order.delivery_zone_name})` : ""}:
            </p>
            <p className="text-sm font-extrabold uppercase leading-snug">
              {order.address?.trim() || "SIN DIRECCIÓN ESPECIFICADA"}
            </p>
            {order.address_notes?.trim() && (
              <p className="mt-0.5 text-[11px] font-bold uppercase">
                REF: {order.address_notes.trim()}
              </p>
            )}
          </div>
        ) : (
          <p className="mt-1 text-xs font-extrabold uppercase">ENTREGA: RETIRA EN LOCAL</p>
        )}
      </div>

      {/* Horario pedido por el cliente */}
      {scheduledLabel && (
        <div className="border-b-2 border-dashed border-black py-2.5 text-center">
          <p className="text-[11px] font-extrabold uppercase tracking-wide">
            {order.fulfillment_type === "delivery" ? "ENTREGAR A LAS" : "RETIRA A LAS"}
          </p>
          <p className="text-2xl font-extrabold tabular-nums">{scheduledLabel}</p>
        </div>
      )}

      {/* Pago: efectivo = total a cobrar; transferencia = PAGADO */}
      {payment && (
        <div className="border-b-2 border-dashed border-black py-2.5">
          {payment.kind === "cash" && (
            <div className="border-4 border-black p-2 text-center">
              <p className="text-[11px] font-extrabold uppercase tracking-wide">COBRAR (EFECTIVO)</p>
              <p className="text-2xl font-extrabold tabular-nums">{formatARS(payment.total)}</p>
            </div>
          )}
          {payment.kind === "paid" && (
            <div className="border-4 border-black p-2 text-center">
              <p className="text-[11px] font-extrabold uppercase tracking-wide">TRANSFERENCIA</p>
              <p className="text-2xl font-extrabold uppercase tabular-nums">PAGADO</p>
            </div>
          )}
        </div>
      )}

      {/* Detalle limpio de hamburguesas / platos y modificaciones */}
      <div
        className={`space-y-3 py-3 ${
          shouldShowFooter ? "border-b-2 border-dashed border-black" : ""
        }`}
      >
        {order.items.map((item, idx) => {
          const isCombo = Boolean(item.combo_items?.length);
          const rightLabel = isCombo
            ? "PROMO"
            : item.patties > 0
              ? item.variantLabel
              : null;

          return (
            <div key={`${item.productId}-${idx}`} className="space-y-1.5">
              <div className="flex items-start justify-between gap-2 text-sm font-extrabold uppercase leading-tight">
                <span className="tabular-nums">
                  {item.quantity}x {item.name}
                </span>
                {rightLabel && <span className="shrink-0">{rightLabel}</span>}
              </div>

              {item.combo_items?.length ? (
                <div className="space-y-0.5 pl-2 text-xs font-bold uppercase tabular-nums">
                  {item.combo_items.map((sub, sIdx) => (
                    <p key={`${sub.productId}-${sIdx}`}>
                      - {sub.quantity * item.quantity}x {sub.name}
                      {sub.patties > 0 ? ` (${sub.variantLabel})` : ""}
                    </p>
                  ))}
                </div>
              ) : null}

              {item.comment.trim() && (
                <div className="border-2 border-black bg-neutral-100 px-2 py-1 text-xs font-extrabold uppercase">
                  {item.comment.trim()}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Pie opcional con total de medallones en plancha */}
      {shouldShowFooter && (
        <div className="pt-2.5 text-xs font-extrabold uppercase tabular-nums">
          <div className="flex justify-between">
            <span>TOTAL MEDALLONES PLANCHA:</span>
            <span>{totalPatties}</span>
          </div>
        </div>
      )}
    </div>
  );
}

export function ThermalTicketDialog({ order, onClose }: ThermalTicketDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const totalsCheckboxId = useId();
  const [mounted, setMounted] = useState(false);
  const [showTotalsOnTicket, setShowTotalsOnTicket] = useState(true);

  useEffect(() => {
    setMounted(true);
    try {
      const saved = window.localStorage.getItem(TICKET_TOTALS_STORAGE_KEY);
      if (saved === "false") {
        setShowTotalsOnTicket(false);
      }
    } catch {
      // Ignora error de storage
    }
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (order) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [order]);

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

  const handleToggleTotals = (checked: boolean) => {
    setShowTotalsOnTicket(checked);
    try {
      window.localStorage.setItem(TICKET_TOTALS_STORAGE_KEY, String(checked));
    } catch {
      // Ignora error de storage
    }
  };

  const orderPatties = order ? getOrderTotalPatties(order) : 0;

  return (
    <>
      <dialog
        ref={dialogRef}
        {...({ closedby: "any" } as Record<string, string>)}
        aria-labelledby={titleId}
        onClose={onClose}
        className="no-print m-auto w-full max-w-md rounded-2xl border border-navy-border bg-navy-surface p-0 text-[#F8FAFC] shadow-2xl"
      >
        {order && (
          <div className="flex flex-col">
            <div className="flex items-center justify-between border-b border-navy-border px-5 py-3.5">
              <h2 id={titleId} className="text-base font-bold text-[#F8FAFC]">
                Vista previa comanda 80mm (Planchero)
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar comanda"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-navy-border bg-navy-elevated text-[#F8FAFC] hover:border-celeste"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-navy-border bg-[#071426] px-5 py-2.5 text-xs">
              <span className="rounded border border-celeste/40 bg-celeste/15 px-2.5 py-1 font-extrabold text-celeste tabular-nums">
                En plancha: {orderPatties} {orderPatties === 1 ? "medallón" : "medallones"}
              </span>

              <label
                htmlFor={totalsCheckboxId}
                className="inline-flex cursor-pointer items-center gap-2 font-semibold text-celeste-soft select-none"
              >
                <input
                  id={totalsCheckboxId}
                  type="checkbox"
                  checked={showTotalsOnTicket}
                  onChange={(e) => handleToggleTotals(e.target.checked)}
                  className="h-4 w-4 accent-[#f5c518]"
                />
                <span>Incluir total de medallones al imprimir</span>
              </label>
            </div>

            <div className="max-h-[68dvh] overflow-y-auto bg-[#040B16] p-5">
              <TicketReceiptContent order={order} showTotals={showTotalsOnTicket} />
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-navy-border px-5 py-3.5">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-navy-border bg-navy-elevated px-4 py-2.5 text-xs font-bold text-celeste-soft hover:text-[#F8FAFC]"
              >
                Cerrar
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-2 rounded-xl bg-gold px-4 py-2.5 text-xs font-extrabold text-navy-deep hover:bg-gold-hover"
              >
                <Printer className="h-4 w-4" />
                Imprimir Comanda (80mm)
              </button>
            </div>
          </div>
        )}
      </dialog>

      {mounted &&
        order &&
        createPortal(
          <div id="thermal-ticket-print-root" aria-hidden="true">
            <TicketReceiptContent order={order} showTotals={showTotalsOnTicket} />
          </div>,
          document.body
        )}
    </>
  );
}
