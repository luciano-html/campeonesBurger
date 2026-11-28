"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Printer, X } from "lucide-react";
import { formatTimeAR } from "@/lib/format";
import type { Order } from "@/types/domain";

interface ThermalTicketDialogProps {
  order: Order | null;
  onClose: () => void;
}

function TicketReceiptContent({ order }: { order: Order }) {
  const totalPatties = order.items.reduce((sum, item) => {
    if (item.combo_items?.length) {
      const comboPatties = item.combo_items.reduce(
        (acc, sub) => acc + sub.patties * sub.quantity,
        0
      );
      return sum + comboPatties * item.quantity;
    }
    return sum + item.patties * item.quantity;
  }, 0);

  const totalFries = order.items.reduce((sum, item) => {
    if (item.combo_items?.length) {
      const comboFries = item.combo_items
        .filter((sub) => sub.category === "papas")
        .reduce((acc, sub) => acc + sub.quantity, 0);
      return sum + comboFries * item.quantity;
    }
    return item.category === "papas" ? sum + item.quantity : sum;
  }, 0);

  return (
    <div className="mx-auto w-full max-w-[302px] border border-slate-300 bg-white p-4 font-mono text-xs text-black shadow-md print:max-w-none print:border-none print:p-0 print:shadow-none">
      <div className="border-b-2 border-dashed border-black pb-2 text-center">
        <p className="text-sm font-bold uppercase tracking-wider">CAMPEONES BURGER</p>
        <p className="text-[11px] font-bold uppercase">COMANDA DE COCINA</p>
      </div>

      <div className="border-b-2 border-dashed border-black py-2.5 text-center">
        <p className="text-2xl font-extrabold tracking-tight">#{order.code}</p>
        <p className="mt-0.5 text-[11px] font-bold uppercase">
          {order.fulfillment_type === "delivery" ? "DELIVERY" : "RETIRA EN LOCAL"} ·{" "}
          {formatTimeAR(order.created_at)} HS
        </p>
        <p className="mt-1 text-xs font-bold uppercase">{order.customer_name}</p>
        {order.fulfillment_type === "delivery" && order.address && (
          <p className="mt-0.5 text-[11px] font-bold">{order.address}</p>
        )}
        {order.fulfillment_type === "delivery" && order.address_notes && (
          <p className="mt-0.5 text-[10px]">REF: {order.address_notes}</p>
        )}
      </div>

      <div className="space-y-3 border-b-2 border-dashed border-black py-3">
        {order.items.map((item, idx) => (
          <div key={`${item.productId}-${idx}`} className="space-y-1">
            <div className="flex items-start justify-between gap-2 text-sm font-extrabold uppercase leading-tight">
              <span>
                {item.quantity}x {item.name}
              </span>
              {!item.combo_items?.length && item.patties > 0 && <span>{item.variantLabel}</span>}
            </div>

            {item.combo_items?.length ? (
              <div className="space-y-1 pl-2 text-[11px] font-bold uppercase">
                {item.combo_items.map((sub, sIdx) => (
                  <p key={`${sub.productId}-${sIdx}`}>
                    - {sub.quantity * item.quantity}x {sub.name}{" "}
                    {sub.patties > 0 ? `(${sub.variantLabel})` : ""}
                    {sub.bread ? ` · ${sub.bread}` : ""}
                  </p>
                ))}
              </div>
            ) : (
              item.bread && (
                <p className="text-[11px] font-bold uppercase">
                  PAN: {item.bread} · {item.patties * item.quantity} MED.
                </p>
              )
            )}

            {item.comment.trim() && (
              <div className="border-2 border-black bg-neutral-100 p-1.5 text-[11px] font-extrabold uppercase">
                COMENTARIO: {item.comment.trim()}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="pt-2.5 text-xs font-extrabold uppercase">
        <div className="flex justify-between">
          <span>TOTAL MEDALLONES PLANCHA:</span>
          <span>{totalPatties}</span>
        </div>
        {totalFries > 0 && (
          <div className="mt-1 flex justify-between">
            <span>BANDEJAS DE PAPAS:</span>
            <span>{totalFries}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export function ThermalTicketDialog({ order, onClose }: ThermalTicketDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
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

            <div className="max-h-[72dvh] overflow-y-auto bg-[#040B16] p-5">
              <TicketReceiptContent order={order} />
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
            <TicketReceiptContent order={order} />
          </div>,
          document.body
        )}
    </>
  );
}
