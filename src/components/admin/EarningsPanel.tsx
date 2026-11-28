"use client";

import React, { useMemo, useState } from "react";
import { Calendar, DollarSign, Receipt, TrendingUp } from "lucide-react";
import { formatARS, formatTimeAR } from "@/lib/format";
import type { CashClosure, Order } from "@/types/domain";

interface EarningsPanelProps {
  orders: Order[];
  closures: CashClosure[];
  onRequestCloseCash: () => void;
}

function formatDateKeyAR(dateKey: string): string {
  const parts = dateKey.split("-");
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function EarningsPanel({
  orders,
  closures,
  onRequestCloseCash,
}: EarningsPanelProps) {
  const [selectedDate, setSelectedDate] = useState<string>("all");

  const openDeliveredOrders = useMemo(
    () => orders.filter((o) => o.status === "completed" && !o.closure_id),
    [orders]
  );

  const openTotal = openDeliveredOrders.reduce((s, o) => s + o.total, 0);
  const openCash = openDeliveredOrders
    .filter((o) => o.payment_method === "cash")
    .reduce((s, o) => s + o.total, 0);
  const openTransfer = openDeliveredOrders
    .filter((o) => o.payment_method === "transfer")
    .reduce((s, o) => s + o.total, 0);

  const uniqueDates = useMemo(() => {
    const set = new Set<string>();
    for (const c of closures) {
      set.add(c.date_key);
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [closures]);

  const visibleClosures = useMemo(() => {
    if (selectedDate === "all") return closures;
    return closures.filter((c) => c.date_key === selectedDate);
  }, [closures, selectedDate]);

  const filteredTotal = visibleClosures.reduce((s, c) => s + c.total_amount, 0);

  return (
    <section className="space-y-5">
      {/* Caja abierta actual (Entregados sin cerrar) */}
      <div className="rounded-lg border border-navy-border bg-[#0E213B]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-navy-border px-5 py-4">
          <div>
            <h2 className="flex items-center gap-2 text-base font-extrabold text-[#F8FAFC]">
              <DollarSign className="h-4 w-4 text-gold" />
              Caja del turno actual
            </h2>
            <p className="mt-0.5 text-xs text-celeste-soft">
              Pedidos entregados acumulados desde el último cierre de caja.
            </p>
          </div>

          <button
            type="button"
            disabled={openDeliveredOrders.length === 0}
            onClick={onRequestCloseCash}
            className="rounded-lg bg-gold px-4 py-2 text-xs font-extrabold text-navy-deep transition hover:bg-gold-hover disabled:cursor-not-allowed disabled:opacity-45"
          >
            Cerrar caja ({formatARS(openTotal)})
          </button>
        </div>

        <div className="grid divide-y divide-navy-border sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="px-5 py-3.5">
            <span className="block text-xs font-semibold text-celeste-soft">Acumulado actual</span>
            <span className="mt-1 block text-xl font-extrabold text-gold tabular-nums">
              {formatARS(openTotal)}
            </span>
          </div>
          <div className="px-5 py-3.5">
            <span className="block text-xs font-semibold text-celeste-soft">Pedidos entregados</span>
            <span className="mt-1 block text-xl font-extrabold text-[#F8FAFC] tabular-nums">
              {openDeliveredOrders.length}
            </span>
          </div>
          <div className="px-5 py-3.5">
            <span className="block text-xs font-semibold text-celeste-soft">Transferencia</span>
            <span className="mt-1 block text-lg font-extrabold text-[#F8FAFC] tabular-nums">
              {formatARS(openTransfer)}
            </span>
          </div>
          <div className="px-5 py-3.5">
            <span className="block text-xs font-semibold text-celeste-soft">Efectivo</span>
            <span className="mt-1 block text-lg font-extrabold text-[#F8FAFC] tabular-nums">
              {formatARS(openCash)}
            </span>
          </div>
        </div>
      </div>

      {/* Historial de cierres por fecha */}
      <div className="rounded-lg border border-navy-border bg-[#0E213B] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-navy-border pb-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#F8FAFC]">
              <TrendingUp className="h-5 w-5 text-celeste" />
              Ganancias por fecha y detalle vendido
            </h2>
            <p className="mt-0.5 text-xs text-celeste-soft tabular-nums">
              Total en historial mostrado: {formatARS(filteredTotal)} ({visibleClosures.length}{" "}
              {visibleClosures.length === 1 ? "cierre" : "cierres"})
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-celeste" />
            <select
              aria-label="Filtrar ganancias por fecha"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="rounded-xl border border-navy-border bg-[#071426] px-3 py-2 text-xs font-bold text-[#F8FAFC] focus:border-celeste focus:outline-none"
            >
              <option value="all">Todas las fechas</option>
              {uniqueDates.map((d) => (
                <option key={d} value={d}>
                  {formatDateKeyAR(d)}
                </option>
              ))}
            </select>
          </div>
        </div>

        {visibleClosures.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-navy-border bg-[#071426]/60 p-6 text-center text-xs text-celeste-soft">
            Todavía no hay cierres de caja registrados. Cuando entregues pedidos y presiones{" "}
            <strong className="text-[#F8FAFC]">Cerrar caja</strong>, aparecerá aquí el detalle por
            fecha y productos vendidos.
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {visibleClosures.map((closure) => (
              <article
                key={closure.id}
                className="rounded-xl border border-navy-border bg-[#071426] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-navy-border/80 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-sm font-extrabold text-celeste">
                        {formatDateKeyAR(closure.date_key)}
                      </span>
                      <span className="text-xs text-celeste-soft tabular-nums">
                        Cerrado {formatTimeAR(closure.closed_at)} hs
                      </span>
                      <span className="rounded-md border border-navy-border bg-[#0E213B] px-2 py-0.5 font-mono text-[11px] text-celeste-soft">
                        {closure.id}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-celeste-soft tabular-nums">
                      {closure.orders_count}{" "}
                      {closure.orders_count === 1 ? "pedido" : "pedidos"} · Transferencia{" "}
                      {formatARS(closure.transfer_amount)} · Efectivo{" "}
                      {formatARS(closure.cash_amount)} · Envíos{" "}
                      {formatARS(closure.delivery_fees_total)}
                    </p>
                  </div>

                  <p className="text-xl font-extrabold text-gold tabular-nums">
                    {formatARS(closure.total_amount)}
                  </p>
                </div>

                {/* Detalle de lo vendido */}
                <div className="mt-3">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wide text-celeste-soft">
                    Detalle de lo vendido
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {closure.items_summary.map((item, idx) => (
                      <div
                        key={`${item.name}-${item.variantLabel}-${idx}`}
                        className="flex items-center justify-between rounded-lg border border-navy-border bg-[#0E213B] px-3 py-2 text-xs"
                      >
                        <span className="font-bold text-[#F8FAFC]">
                          {item.quantity}x {item.name}{" "}
                          <span className="text-celeste">({item.variantLabel})</span>
                        </span>
                        <span className="font-bold text-gold tabular-nums">
                          {formatARS(item.revenue)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Desplegable con los pedidos incluidos */}
                <details className="mt-3 rounded-lg border border-navy-border/80 bg-[#0E213B]/60 px-3 py-2">
                  <summary className="flex cursor-pointer items-center gap-1.5 text-xs font-bold text-celeste-soft hover:text-[#F8FAFC]">
                    <Receipt className="h-3.5 w-3.5 text-celeste" />
                    Ver {closure.orders_detail.length} pedidos incluidos en este cierre
                  </summary>
                  <ul className="mt-2.5 space-y-1.5 border-t border-navy-border/60 pt-2 text-xs">
                    {closure.orders_detail.map((ord) => (
                      <li
                        key={ord.code}
                        className="flex flex-wrap items-center justify-between gap-2 text-celeste-soft"
                      >
                        <span>
                          <strong className="font-mono text-gold">#{ord.code}</strong> ·{" "}
                          {ord.customer_name} ({ord.payment_method === "cash" ? "Efectivo" : "Transf."})
                        </span>
                        <span className="font-bold text-[#F8FAFC] tabular-nums">
                          {formatARS(ord.total)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </details>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
