"use client";

import React, { useMemo, useState } from "react";
import {
  Calendar,
  ChevronDown,
  ChevronUp,
  DollarSign,
  MapPin,
  MessageCircle,
  Package,
  Printer,
  Receipt,
  Store,
  TrendingUp,
  Truck,
} from "lucide-react";
import { formatComboSummary } from "@/lib/combos";
import { formatARS, formatTimeAR } from "@/lib/format";
import { SectionIndex } from "@/components/admin/SectionIndex";
import { calculateSuppliesSummary, mergeSuppliesSummaries } from "@/lib/supplies";
import { buildCustomerWhatsappUrl } from "@/lib/whatsapp";
import { wspClick } from "@/lib/wsp-send";
import type {
  CashClosure,
  CashClosureOrderDetail,
  CashClosureSuppliesSummary,
  Order,
  Product,
} from "@/types/domain";

interface EarningsPanelProps {
  orders: Order[];
  products: Product[];
  closures: CashClosure[];
  onRequestCloseCash: () => void;
  onPrintOrder: (order: Order) => void;
}

function formatDateKeyAR(dateKey: string): string {
  const parts = dateKey.split("-");
  if (parts.length !== 3) return dateKey;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function SuppliesBadgeStrip({ summary }: { summary: CashClosureSuppliesSummary }) {
  return (
    <div className="flex flex-wrap gap-2 text-xs tabular-nums">
      <div className="rounded-lg border border-celeste/35 bg-[#0E213B] px-3 py-1.5">
        <span className="text-celeste-soft">Medallones smash: </span>
        <strong className="font-mono font-extrabold text-gold">{summary.total_patties}</strong>
      </div>
      {summary.breads.map((b) => (
        <div key={b.name} className="rounded-lg border border-navy-border bg-[#0E213B] px-3 py-1.5">
          <span className="text-celeste-soft">{b.name}: </span>
          <strong className="font-mono font-extrabold text-[#F8FAFC]">{b.quantity}</strong>
        </div>
      ))}
      <div className="rounded-lg border border-gold/35 bg-[#0E213B] px-3 py-1.5">
        <span className="text-celeste-soft">Fetas de cheddar: </span>
        <strong className="font-mono font-extrabold text-gold">
          {summary.total_cheddar_slices ?? 0}
        </strong>
      </div>
    </div>
  );
}

export function EarningsPanel({
  orders,
  products,
  closures,
  onRequestCloseCash,
  onPrintOrder,
}: EarningsPanelProps) {
  const [selectedDate, setSelectedDate] = useState<string>("all");
  const [expandedOrderKey, setExpandedOrderKey] = useState<string | null>(null);

  const ordersByCode = useMemo(
    () => new Map(orders.map((o) => [o.code.toUpperCase(), o])),
    [orders]
  );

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

  const getClosureSupplies = (closure: CashClosure): CashClosureSuppliesSummary => {
    if (
      closure.supplies_summary &&
      typeof closure.supplies_summary.total_cheddar_slices === "number"
    ) {
      return closure.supplies_summary;
    }
    return calculateSuppliesSummary(closure.orders_detail, products);
  };

  const aggregatedPeriodSupplies = useMemo(
    () =>
      mergeSuppliesSummaries(
        visibleClosures.map((c) =>
          c.supplies_summary && typeof c.supplies_summary.total_cheddar_slices === "number"
            ? c.supplies_summary
            : calculateSuppliesSummary(c.orders_detail, products)
        )
      ),
    [visibleClosures, products]
  );

  const filteredTotal = visibleClosures.reduce((s, c) => s + c.total_amount, 0);

  const buildPrintableOrder = (
    ord: CashClosureOrderDetail,
    closureId: string
  ): Order => {
    const live = ordersByCode.get(ord.code.toUpperCase());
    if (live) return live;
    const computedSubtotal = ord.items.reduce((s, i) => s + i.unitPrice * i.quantity, 0);
    return {
      id: `${closureId}-${ord.code}`,
      code: ord.code,
      customer_name: ord.customer_name,
      customer_phone: ord.customer_phone ?? "",
      fulfillment_type: ord.fulfillment_type,
      delivery_zone_id: ord.delivery_zone_id ?? null,
      delivery_zone_name: ord.delivery_zone_name ?? null,
      address: ord.address ?? null,
      address_notes: ord.address_notes ?? null,
      payment_method: ord.payment_method,
      cash_tendered: ord.cash_tendered ?? null,
      items: ord.items,
      subtotal: ord.subtotal ?? computedSubtotal,
      delivery_fee: ord.delivery_fee ?? Math.max(0, ord.total - computedSubtotal),
      total: ord.total,
      status: "completed",
      whatsapp_message: "",
      wsp_confirmed: true,
      closure_id: closureId,
      created_at: ord.created_at,
      updated_at: ord.created_at,
    };
  };

  return (
    <section className="space-y-5">
      <SectionIndex
        ariaLabel="Secciones de ganancias"
        items={[
          { id: "gan-caja", label: "Caja del turno actual" },
          { id: "gan-historial", label: "Ganancias por fecha" },
          ...visibleClosures.map((c) => ({
            id: `gan-cierre-${c.id}`,
            label: `${formatDateKeyAR(c.date_key)} · ${formatTimeAR(c.closed_at)} hs`,
          })),
        ]}
      />
      {/* Caja abierta actual (Entregados sin cerrar) */}
      <div id="gan-caja" className="rounded-lg border border-navy-border bg-[#0E213B]">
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
            className="rounded-lg bg-gold px-4 py-2 text-xs font-extrabold text-navy-deep transition hover:bg-gold-hover disabled:cursor-not-allowed disabled:opacity-45 tabular-nums"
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
      <div id="gan-historial" className="rounded-lg border border-navy-border bg-[#0E213B] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-navy-border pb-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-extrabold text-[#F8FAFC]">
              <TrendingUp className="h-5 w-5 text-celeste" />
              Ganancias por fecha e insumos vendidos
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

        {visibleClosures.length > 1 && (
          <div className="mt-4 rounded-xl border border-celeste/35 bg-[#071426] p-3.5">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wide text-celeste">
              <Package className="h-3.5 w-3.5" />
              Total de panes, medallones y cheddar en{" "}
              {selectedDate === "all" ? "todo el historial" : formatDateKeyAR(selectedDate)}
            </p>
            <SuppliesBadgeStrip summary={aggregatedPeriodSupplies} />
          </div>
        )}

        {visibleClosures.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-navy-border bg-[#071426]/60 p-6 text-center text-xs text-celeste-soft">
            Todavía no hay cierres de caja registrados. Cuando entregues pedidos y presiones{" "}
            <strong className="text-[#F8FAFC]">Cerrar caja</strong>, aparecerá aquí el detalle por
            fecha, productos vendidos y conteo de panes, medallones y fetas de cheddar.
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {visibleClosures.map((closure) => {
              const supplies = getClosureSupplies(closure);
              return (
                <article
                  key={closure.id}
                  id={`gan-cierre-${closure.id}`}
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

                  {/* Conteo de panes, medallones y fetas de cheddar */}
                  <div className="mt-3">
                    <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-celeste-soft">
                      <Package className="h-3.5 w-3.5 text-celeste" />
                      Panes, medallones y cheddar vendidos en el cierre
                    </p>
                    <SuppliesBadgeStrip summary={supplies} />
                  </div>

                  {/* Detalle de lo vendido */}
                  <div className="mt-4">
                    <p className="mb-2 text-xs font-bold uppercase tracking-wide text-celeste-soft">
                      Detalle de lo vendido
                    </p>
                    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                      {closure.items_summary.map((item, idx) => (
                        <div
                          key={`${item.name}-${item.variantLabel}-${idx}`}
                          className="flex items-center justify-between rounded-lg border border-navy-border bg-[#0E213B] px-3 py-2 text-xs"
                        >
                          <span className="font-bold text-[#F8FAFC] tabular-nums">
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
                      Ver {closure.orders_detail.length} pedidos incluidos en este cierre (tocá una orden para ver detalle completo)
                    </summary>

                    <div className="mt-2.5 space-y-2 border-t border-navy-border/60 pt-2.5">
                      {closure.orders_detail.map((ord) => {
                        const rowKey = `${closure.id}__${ord.code}`;
                        const isExpanded = expandedOrderKey === rowKey;
                        const fullOrder = buildPrintableOrder(ord, closure.id);
                        const hasPhone = Boolean(fullOrder.customer_phone.trim());
                        const cashChange =
                          fullOrder.payment_method === "cash" &&
                          fullOrder.cash_tendered &&
                          fullOrder.cash_tendered > fullOrder.total
                            ? fullOrder.cash_tendered - fullOrder.total
                            : 0;

                        return (
                          <div
                            key={ord.code}
                            className="rounded-xl border border-navy-border bg-[#071426] transition"
                          >
                            <button
                              type="button"
                              onClick={() => setExpandedOrderKey(isExpanded ? null : rowKey)}
                              className="flex w-full flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-left text-xs hover:bg-[#0E213B]/60"
                            >
                              <span className="flex flex-wrap items-center gap-2 text-celeste-soft">
                                <strong className="font-mono text-gold">#{ord.code}</strong>
                                <span className="font-bold text-[#F8FAFC]">{ord.customer_name}</span>
                                <span className="inline-flex items-center gap-1 rounded border border-navy-border bg-[#0E213B] px-1.5 py-0.5 text-[10px] font-semibold">
                                  {fullOrder.fulfillment_type === "delivery" ? (
                                    <>
                                      <Truck className="h-3 w-3 text-celeste" />
                                      Delivery
                                      {fullOrder.delivery_zone_name
                                        ? ` · ${fullOrder.delivery_zone_name}`
                                        : ""}
                                    </>
                                  ) : (
                                    <>
                                      <Store className="h-3 w-3 text-celeste" />
                                      Retiro
                                    </>
                                  )}
                                </span>
                                <span>
                                  ({ord.payment_method === "cash" ? "Efectivo" : "Transferencia"})
                                </span>
                                <span className="tabular-nums">
                                  · {formatTimeAR(ord.created_at)} hs
                                </span>
                              </span>

                              <span className="inline-flex items-center gap-2 font-bold text-[#F8FAFC] tabular-nums">
                                <span className="text-gold">{formatARS(ord.total)}</span>
                                {isExpanded ? (
                                  <ChevronUp className="h-4 w-4 text-celeste" />
                                ) : (
                                  <ChevronDown className="h-4 w-4 text-celeste-soft" />
                                )}
                              </span>
                            </button>

                            {isExpanded && (
                              <div className="space-y-3 border-t border-navy-border px-3.5 py-3 text-xs">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-bold text-[#F8FAFC]">
                                      Cliente: {fullOrder.customer_name}
                                    </span>
                                    {hasPhone ? (
                                      <>
                                        <span className="text-celeste-soft tabular-nums">
                                          · Tel: {fullOrder.customer_phone}
                                        </span>
                                        <a
                                          href={buildCustomerWhatsappUrl(fullOrder)}
                                          target="_blank"
                                          rel="noopener noreferrer"
                                          onClick={(e) => wspClick(e, buildCustomerWhatsappUrl(fullOrder), fullOrder.customer_name)}
                                          className="inline-flex items-center gap-1 rounded border border-emerald-400/45 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-bold text-emerald-200 hover:bg-emerald-500/25"
                                        >
                                          <MessageCircle className="h-3 w-3" />
                                          WSP
                                        </a>
                                      </>
                                    ) : (
                                      <span className="text-celeste-soft">
                                        · Mostrador (sin tel.)
                                      </span>
                                    )}
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() => onPrintOrder(fullOrder)}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-celeste/45 bg-celeste/15 px-2.5 py-1 text-[11px] font-bold text-[#F8FAFC] hover:bg-celeste/25"
                                  >
                                    <Printer className="h-3.5 w-3.5 text-celeste" />
                                    Ver / Imprimir Comanda
                                  </button>
                                </div>

                                {fullOrder.fulfillment_type === "delivery" ? (
                                  <div className="flex items-start gap-2 rounded-lg border border-celeste/40 bg-celeste/10 px-2.5 py-2 text-xs">
                                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-celeste" />
                                    <div>
                                      <p className="font-bold text-[#F8FAFC]">
                                        {fullOrder.delivery_zone_name
                                          ? `${fullOrder.delivery_zone_name} — `
                                          : ""}
                                        {fullOrder.address || "No especificada"}
                                      </p>
                                      {fullOrder.address_notes && (
                                        <p className="text-[11px] text-celeste-soft">
                                          Ref: {fullOrder.address_notes}
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                ) : (
                                  <p className="rounded-lg border border-navy-border bg-[#0E213B] px-2.5 py-1.5 text-celeste-soft">
                                    Modalidad: Retira en local / mostrador
                                  </p>
                                )}

                                <ul className="space-y-1.5 rounded-lg border border-navy-border bg-[#0E213B] p-2.5">
                                  {fullOrder.items.map((item, idx) => (
                                    <li key={`${item.productId}-${idx}`}>
                                      <div className="flex items-baseline justify-between gap-2 font-bold text-[#F8FAFC] tabular-nums">
                                        <span>
                                          {item.quantity}x {item.name}{" "}
                                          {item.patties > 0 && (
                                            <span className="text-celeste">
                                              ({item.variantLabel})
                                            </span>
                                          )}
                                          {item.bread ? (
                                            <span className="font-normal text-celeste-soft">
                                              {" "}
                                              · {item.bread}
                                            </span>
                                          ) : null}
                                        </span>
                                        <span className="tabular-nums text-gold">
                                          {formatARS(item.unitPrice * item.quantity)}
                                        </span>
                                      </div>
                                      {item.combo_items?.length ? (
                                        <p className="mt-0.5 text-[11px] text-celeste-soft tabular-nums">
                                          Incluye:{" "}
                                          {formatComboSummary(
                                            item.combo_items,
                                            item.quantity,
                                            products
                                          )}
                                        </p>
                                      ) : null}
                                      {item.comment.trim() && (
                                        <p className="mt-1 rounded border border-amber-400/50 bg-amber-500/10 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                                          Comentario: {item.comment.trim()}
                                        </p>
                                      )}
                                    </li>
                                  ))}
                                </ul>

                                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-navy-border pt-2 text-xs tabular-nums">
                                  <span className="text-celeste-soft">
                                    Subtotal {formatARS(fullOrder.subtotal)}
                                    {fullOrder.fulfillment_type === "delivery"
                                      ? ` · Envío ${formatARS(fullOrder.delivery_fee)}`
                                      : ""}{" "}
                                    · Pago:{" "}
                                    <strong className="text-[#F8FAFC]">
                                      {fullOrder.payment_method === "transfer"
                                        ? "Transferencia"
                                        : cashChange > 0 && fullOrder.cash_tendered
                                          ? `Efectivo (abonó ${formatARS(fullOrder.cash_tendered)} · Vuelto ${formatARS(cashChange)})`
                                          : "Efectivo"}
                                    </strong>
                                  </span>
                                  <span className="text-sm font-extrabold text-gold">
                                    Total: {formatARS(fullOrder.total)}
                                  </span>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </details>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
