"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bell,
  BellOff,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  Copy,
  MapPin,
  MessageCircle,
  Store,
  Truck,
} from "lucide-react";
import { CampeonesEmblem } from "@/components/CampeonesEmblem";
import { useStatusChime } from "@/hooks/useStatusChime";
import { formatARS, formatTimeAR } from "@/lib/format";
import { buildWhatsappUrl } from "@/lib/whatsapp";
import type { Order, OrderStatus } from "@/types/domain";

interface OrderTrackingClientProps {
  initialOrder: Order;
  /** Llave del link de seguimiento (corta, de 12 caracteres). */
  trackingToken: string;
  whatsappNumber: string;
  transferAlias: string;
  pickupAddress: string;
}

function getStatusMeta(order: Order) {
  if (
    order.status === "ready_pickup" ||
    (order.status === "delivering" && order.fulfillment_type === "pickup")
  ) {
    return {
      label: "Listo para retirar en el local",
      hint: "¡Tu pedido ya salió de cocina! Podés pasar a retirarlo por el mostrador.",
      tone: "border-sky-400/50 bg-sky-500/15 text-sky-200",
      icon: Store,
    };
  }

  switch (order.status) {
    case "pending_wsp":
      return order.wsp_confirmed
        ? {
            label: "Pedido confirmado",
            hint: "En breve pasa a la plancha.",
            tone: "border-emerald-400/50 bg-emerald-500/15 text-emerald-200",
            icon: CheckCircle2,
          }
        : {
            label: "Recibimos tu pedido",
            hint: "Confirmalo por WhatsApp: mandanos el mensaje prearmado o respondé el chat si ya te escribimos.",
            tone: "border-amber-400/45 bg-amber-500/10 text-amber-200",
            icon: Clock,
          };
    case "preparing":
      return {
        label: "En preparación en plancha",
        hint: "¡Confirmado! Tu pedido ya está en cocina.",
        tone: "border-celeste/50 bg-celeste/15 text-celeste",
        icon: ChefHat,
      };
    case "delivering":
      return {
        label: "En reparto",
        hint: "Tu pedido salió de cocina y está en camino con el cadete.",
        tone: "border-sky-400/50 bg-sky-500/15 text-sky-200",
        icon: Truck,
      };
    case "completed":
      return {
        label: "Entregado",
        hint: "Tu pedido fue entregado. ¡Buen provecho!",
        tone: "border-emerald-400/50 bg-emerald-500/15 text-emerald-200",
        icon: CheckCircle2,
      };
    case "cancelled":
      return {
        label: "Cancelado",
        hint: "Este pedido fue cancelado desde el mostrador.",
        tone: "border-red-400/50 bg-red-500/15 text-red-200",
        icon: Clock,
      };
  }
}

const STEP_INDEX: Record<OrderStatus, number> = {
  pending_wsp: 0,
  preparing: 1,
  ready_pickup: 2,
  delivering: 2,
  completed: 3,
  cancelled: -1,
};

export function OrderTrackingClient({
  initialOrder,
  trackingToken,
  whatsappNumber,
  transferAlias,
  pickupAddress,
}: OrderTrackingClientProps) {
  const [order, setOrder] = useState<Order>(initialOrder);
  const [liveWhatsapp, setLiveWhatsapp] = useState(whatsappNumber);
  const [liveAlias, setLiveAlias] = useState(transferAlias);
  const [livePickupAddress, setLivePickupAddress] = useState(pickupAddress);
  const [copied, setCopied] = useState(false);
  const [copiedAlias, setCopiedAlias] = useState(false);
  const [expired, setExpired] = useState(false);
  const chime = useStatusChime();
  const { notify } = chime;

  // Aviso sonoro cuando el local cambia el estado (o confirma el pedido)
  const statusSignature = `${order.status}|${order.wsp_confirmed ? 1 : 0}`;
  const lastSignatureRef = useRef(statusSignature);
  useEffect(() => {
    if (lastSignatureRef.current === statusSignature) return;
    lastSignatureRef.current = statusSignature;
    notify();
  }, [statusSignature, notify]);

  useEffect(() => {
    if (expired) return;
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch(`/api/orders/${order.code}?k=${encodeURIComponent(trackingToken)}`, {
          cache: "no-store",
        });
        if (res.status === 410) {
          setExpired(true);
          return;
        }
        if (!res.ok) return;
        const data = (await res.json()) as {
          order?: Order;
          settings?: {
            whatsapp_number?: string;
            transfer_alias?: string;
            pickup_address?: string;
          };
        };
        if (data.order) setOrder(data.order);
        if (data.settings?.whatsapp_number) setLiveWhatsapp(data.settings.whatsapp_number);
        if (data.settings?.transfer_alias) setLiveAlias(data.settings.transfer_alias);
        if (data.settings?.pickup_address) setLivePickupAddress(data.settings.pickup_address);
      } catch {
        // Ignora errores transitorios
      }
    }, 2500);
    return () => window.clearInterval(timer);
  }, [order.code, trackingToken, expired]);

  const meta = getStatusMeta(order);
  const StatusIcon = meta.icon;
  const currentStepIdx = STEP_INDEX[order.status];
  const waUrl = buildWhatsappUrl(liveWhatsapp, order.whatsapp_message);
  const cashChange =
    order.payment_method === "cash" && order.cash_tendered && order.cash_tendered > order.total
      ? order.cash_tendered - order.total
      : 0;

  const progressSteps = [
    {
      key: "pending_wsp",
      label: order.wsp_confirmed ? "Confirmado" : "Confirmar WSP",
      icon: MessageCircle,
    },
    { key: "preparing", label: "En plancha", icon: ChefHat },
    {
      key: "delivering",
      label: order.fulfillment_type === "delivery" ? "En reparto" : "Listo en local",
      icon: order.fulfillment_type === "delivery" ? Truck : Store,
    },
    { key: "completed", label: "Entregado", icon: CheckCircle2 },
  ] as const;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(order.whatsapp_message);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handleCopyAlias = async () => {
    try {
      await navigator.clipboard.writeText(liveAlias);
      setCopiedAlias(true);
      window.setTimeout(() => setCopiedAlias(false), 2000);
    } catch {
      setCopiedAlias(false);
    }
  };

  if (expired) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-navy-deep px-4 text-center text-[#F8FAFC]">
        <h1 className="font-display text-3xl font-extrabold uppercase">Este link ya venció</h1>
        <p className="mt-2 max-w-sm text-sm text-celeste-soft">
          El pedido #{order.code} ya fue entregado. Por tu privacidad, el seguimiento deja de estar
          disponible 4 horas después. ¡Gracias por elegirnos!
        </p>
        <Link
          href="/"
          className="mt-5 rounded-xl bg-gold px-5 py-2.5 text-sm font-extrabold text-navy-deep transition hover:bg-gold-hover"
        >
          Volver a la carta
        </Link>
      </main>
    );
  }

  // Mientras el local no confirma la venta (no manda el link de seguimiento), el cliente solo ve que su
  // pedido llegó bien. Al confirmar, esta misma pantalla se actualiza sola con el seguimiento.
  if (order.status === "pending_wsp" && !order.wsp_confirmed) {
    return (
      <div className="cb-page-in min-h-screen bg-navy-deep px-4 pb-12 pt-5 text-[#F8FAFC]">
        <div className="mx-auto max-w-lg space-y-5">
          <div className="flex items-center justify-between">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-xl border border-navy-border bg-navy-surface px-3 py-2 text-xs font-bold text-celeste-soft transition hover:border-celeste hover:text-[#F8FAFC]"
            >
              <ArrowLeft className="h-4 w-4" />
              Volver a la carta
            </Link>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={chime.toggle}
                aria-pressed={chime.enabled}
                className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
                  chime.enabled
                    ? "border-celeste/50 bg-celeste/10 text-[#F8FAFC] hover:border-celeste"
                    : "border-navy-border bg-navy-surface text-celeste-soft hover:border-celeste"
                }`}
              >
                {chime.enabled ? (
                  <Bell className="h-4 w-4 text-celeste" />
                ) : (
                  <BellOff className="h-4 w-4" />
                )}
                {chime.enabled ? "Aviso con sonido" : "Sonido apagado"}
              </button>
              <CampeonesEmblem className="h-9 w-9" />
            </div>
          </div>

          <section className="rounded-2xl border border-navy-border bg-navy-surface p-6 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border-2 border-emerald-400/60 bg-emerald-500/15">
              <CheckCircle2 className="h-9 w-9 text-emerald-300" />
            </div>
            <p className="mt-4 text-xs font-semibold text-celeste-soft tabular-nums">
              {formatTimeAR(order.created_at)} hs
            </p>
            <h1 className="mt-1 font-display text-4xl font-extrabold uppercase tracking-tight text-[#F8FAFC]">
              Pedido <span className="font-mono text-gold">#{order.code}</span>
            </h1>
            <p className="mt-3 text-lg font-extrabold text-emerald-200">¡Tu pedido se envió con éxito!</p>
            <p className="mt-1 text-sm text-celeste-soft">
              Ya lo recibimos. Ahora el local lo está revisando y te va a confirmar por WhatsApp.
            </p>

            <div
              role="status"
              aria-live="polite"
              className="mt-5 flex items-center justify-center gap-2 rounded-xl border border-amber-400/45 bg-amber-500/10 px-3 py-3 text-sm font-bold text-amber-200"
            >
              <Clock className="h-4 w-4 shrink-0 motion-safe:animate-pulse" />
              Esperando la confirmación del local…
            </div>

            <p className="mt-4 text-xs text-celeste-soft">
              No hace falta que hagas nada más. Cuando lo confirmen, esta pantalla se actualiza sola y vas a
              poder seguir tu pedido paso a paso. Si el local te escribe, respondele por WhatsApp.
            </p>
            {chime.enabled && !chime.unlocked && (
              <p className="mt-2 text-xs text-celeste-soft">
                Tocá la pantalla una vez y te avisamos con un sonido cuando lo confirmen.
              </p>
            )}

            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#25D366] underline underline-offset-2 hover:text-[#4ADE80]"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              ¿No se abrió WhatsApp? Abrí el chat con el local
            </a>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="cb-page-in min-h-screen bg-navy-deep px-4 pb-12 pt-5 text-[#F8FAFC]">
      <div className="mx-auto max-w-lg space-y-5">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-navy-border bg-navy-surface px-3 py-2 text-xs font-bold text-celeste-soft transition hover:border-celeste hover:text-[#F8FAFC]"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver a la carta
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={chime.toggle}
              aria-pressed={chime.enabled}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
                chime.enabled
                  ? "border-celeste/50 bg-celeste/10 text-[#F8FAFC] hover:border-celeste"
                  : "border-navy-border bg-navy-surface text-celeste-soft hover:border-celeste"
              }`}
            >
              {chime.enabled ? (
                <Bell className="h-4 w-4 text-celeste" />
              ) : (
                <BellOff className="h-4 w-4" />
              )}
              {chime.enabled ? "Aviso con sonido" : "Sonido apagado"}
            </button>
            <CampeonesEmblem className="h-9 w-9" />
          </div>
        </div>

        <section className="rounded-2xl border border-navy-border bg-navy-surface p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h1 className="font-display text-4xl font-extrabold uppercase tracking-tight text-[#F8FAFC]">
              Pedido <span className="font-mono text-gold">#{order.code}</span>
            </h1>
            <span className="text-xs font-semibold text-celeste-soft tabular-nums">
              {formatTimeAR(order.created_at)} hs
            </span>
          </div>

          <div
            role="status"
            aria-live="polite"
            className={`mt-4 flex items-start gap-3 rounded-xl border p-3.5 ${meta.tone}`}
          >
            <StatusIcon className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="text-sm font-extrabold">{meta.label}</p>
              <p className="mt-0.5 text-xs opacity-90">{meta.hint}</p>
            </div>
          </div>
          {chime.enabled && !chime.unlocked && order.status !== "completed" && order.status !== "cancelled" && (
            <p className="mt-2 text-xs text-celeste-soft">
              Tocá la pantalla una vez y te avisamos con un sonido cuando cambie el estado.
            </p>
          )}

          {/* Trazado visual paso a paso desde el pedido hasta la entrega */}
          {order.status !== "cancelled" && (
            <ol
              aria-label="Etapas del pedido"
              className="mt-4 grid grid-cols-4 gap-1.5"
            >
              {progressSteps.map((step, idx) => {
                const StepIcon = step.icon;
                const isDone = idx < currentStepIdx;
                const isCurrent = idx === currentStepIdx;
                return (
                  <li
                    key={step.key}
                    aria-current={isCurrent ? "step" : undefined}
                    className={`flex flex-col items-center gap-1 rounded-xl border px-1.5 py-2.5 text-center transition ${
                      isCurrent
                        ? "border-gold bg-gold/15 text-[#F8FAFC]"
                        : isDone
                          ? "border-celeste/50 bg-celeste/15 text-celeste"
                          : "border-navy-border bg-navy-deep/70 text-celeste-soft/65"
                    }`}
                  >
                    <StepIcon
                      className={`h-4 w-4 ${
                        isCurrent
                          ? "text-gold"
                          : isDone
                            ? "text-celeste"
                            : "text-celeste-soft/60"
                      }`}
                    />
                    <span className="text-[11px] font-bold leading-tight">{step.label}</span>
                  </li>
                );
              })}
            </ol>
          )}

          <div className="mt-4 flex flex-col gap-2.5">
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gold px-4 py-3.5 text-sm font-extrabold text-navy-deep transition hover:bg-gold-hover"
            >
              <MessageCircle className="h-4 w-4" />
              Enviar / Abrir pedido en WhatsApp
            </a>

            <button
              type="button"
              onClick={handleCopy}
              className="flex w-full items-center justify-center gap-2 rounded-xl border border-navy-border bg-navy-elevated px-4 py-2.5 text-xs font-bold text-[#F8FAFC] transition hover:border-celeste"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-400" />
                  Mensaje copiado al portapapeles
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-celeste" />
                  Copiar mensaje layout para WhatsApp
                </>
              )}
            </button>
          </div>
        </section>

        {/* Detalle estructurado del pedido y entrega */}
        <section className="rounded-2xl border border-navy-border bg-navy-surface p-5">
          <h2 className="font-display text-xl font-extrabold uppercase tracking-tight text-[#F8FAFC]">
            Detalle completo del pedido
          </h2>

          <div className="mt-3 space-y-2 rounded-xl border border-navy-border bg-navy-deep p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-bold text-[#F8FAFC]">
                {order.customer_name}
                {order.customer_phone.trim() ? ` · ${order.customer_phone}` : ""}
              </span>
              <span className="inline-flex items-center gap-1 rounded-md border border-celeste/35 bg-celeste/10 px-2 py-0.5 text-[11px] font-bold text-celeste">
                {order.fulfillment_type === "delivery" ? (
                  <>
                    <Truck className="h-3 w-3" />
                    Delivery{order.delivery_zone_name ? ` · ${order.delivery_zone_name}` : ""}
                  </>
                ) : (
                  <>
                    <Store className="h-3 w-3" />
                    Retiro en local
                  </>
                )}
              </span>
            </div>

            {order.fulfillment_type === "delivery" ? (
              <div className="flex items-start gap-2 text-celeste-soft">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-celeste" />
                <div>
                  <p className="font-semibold text-[#F8FAFC]">
                    {order.address || "Dirección a confirmar"}
                  </p>
                  {order.address_notes?.trim() && (
                    <p className="mt-0.5 text-xs text-celeste-soft">
                      Referencia: {order.address_notes.trim()}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-2 text-celeste-soft">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-celeste" />
                <p>Punto de retiro: {livePickupAddress}</p>
              </div>
            )}
          </div>

          <ul className="mt-3 divide-y divide-navy-border/80 rounded-xl border border-navy-border bg-navy-deep px-3.5 py-1">
            {order.items.map((item, idx) => (
              <li key={`${item.productId}-${idx}`} className="py-2.5 text-xs">
                <div className="flex items-baseline justify-between gap-2 font-bold text-[#F8FAFC]">
                  <span>
                    <span className="text-gold tabular-nums">{item.quantity}x</span> {item.name}{" "}
                    {(item.combo_items?.length || item.patties > 0) && (
                      <span className="text-celeste">({item.variantLabel})</span>
                    )}
                  </span>
                  <span className="shrink-0 font-bold text-gold tabular-nums">
                    {formatARS(item.unitPrice * item.quantity)}
                  </span>
                </div>

                {item.combo_items?.length ? (
                  <ul className="mt-1 space-y-0.5 pl-3 text-xs text-celeste-soft tabular-nums">
                    {item.combo_items.map((sub, sIdx) => (
                      <li key={`${sub.productId}-${sIdx}`}>
                        · {sub.quantity * item.quantity}x {sub.name}
                        {sub.patties > 0 ? ` (${sub.variantLabel})` : ""}
                      </li>
                    ))}
                  </ul>
                ) : null}

                {item.comment.trim() && (
                  <p className="mt-1.5 rounded-lg border border-amber-400/50 bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-200">
                    Comentario: {item.comment.trim()}
                  </p>
                )}
              </li>
            ))}
          </ul>

          <div className="mt-3 rounded-xl border border-navy-border bg-navy-deep p-3.5 text-xs">
            {order.payment_method === "transfer" ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-[#F8FAFC]">Pago por Transferencia</p>
                  <p className="mt-0.5 text-celeste-soft">
                    Alias: <span className="font-mono font-bold text-celeste">{liveAlias}</span> ·
                    Enviá el comprobante por WhatsApp
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyAlias}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-celeste/40 bg-navy-surface px-2.5 py-1.5 text-xs font-bold text-[#F8FAFC] transition hover:border-celeste"
                >
                  {copiedAlias ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-celeste" />
                      Copiar alias
                    </>
                  )}
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2 tabular-nums">
                <span className="font-bold text-[#F8FAFC]">Pago en Efectivo</span>
                <span className="text-celeste-soft">
                  {cashChange > 0 && order.cash_tendered
                    ? `Abonás ${formatARS(order.cash_tendered)} · Vuelto ${formatARS(cashChange)}`
                    : "Pago justo"}
                </span>
              </div>
            )}
          </div>

          <div className="mt-3 space-y-1 border-t border-navy-border pt-3 text-xs text-celeste-soft tabular-nums">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{formatARS(order.subtotal)}</span>
            </div>
            {order.fulfillment_type === "delivery" && (
              <div className="flex justify-between">
                <span>
                  Envío{order.delivery_zone_name ? ` (${order.delivery_zone_name})` : ""}
                </span>
                <span>
                  {order.delivery_fee > 0 ? formatARS(order.delivery_fee) : "A confirmar por WhatsApp"}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between pt-1 text-base font-extrabold text-[#F8FAFC]">
              <span>Total del pedido</span>
              <span className="text-gold">{formatARS(order.total)}</span>
            </div>
          </div>
        </section>

        {/* Vista previa del layout exacto que recibe el negocio por WhatsApp */}
        <section className="rounded-2xl border border-navy-border bg-navy-surface p-5">
          <h2 className="font-display text-xl font-extrabold uppercase tracking-tight text-[#F8FAFC]">
            Mensaje armado para WhatsApp
          </h2>
          <pre className="mt-3 whitespace-pre-wrap rounded-xl border border-navy-border bg-navy-deep p-3.5 font-mono text-xs leading-relaxed text-celeste-soft">
            {order.whatsapp_message}
          </pre>
        </section>
      </div>
    </div>
  );
}
