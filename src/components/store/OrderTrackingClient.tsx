"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, CheckCircle2, ChefHat, Clock, Copy, MessageCircle, Truck } from "lucide-react";
import { CampeonesEmblem } from "@/components/CampeonesEmblem";
import { formatARS, formatTimeAR } from "@/lib/format";
import { buildWhatsappUrl } from "@/lib/whatsapp";
import type { Order } from "@/types/domain";

interface OrderTrackingClientProps {
  initialOrder: Order;
  whatsappNumber: string;
}

const STATUS_META = {
  pending_wsp: {
    label: "Esperando tu mensaje en WhatsApp",
    hint: "Enviá el mensaje prearmado al WhatsApp del negocio para que confirmemos tu pedido y pase a plancha.",
    tone: "border-amber-400/45 bg-amber-500/10 text-amber-200",
    icon: Clock,
  },
  preparing: {
    label: "En preparación en plancha",
    hint: "¡Confirmado! Tu pedido ya está en cocina.",
    tone: "border-celeste/50 bg-celeste/15 text-celeste",
    icon: ChefHat,
  },
  delivering: {
    label: "En reparto / Listo para retirar",
    hint: "Tu pedido salió de cocina y está en camino con el cadete (o listo en el mostrador).",
    tone: "border-sky-400/50 bg-sky-500/15 text-sky-200",
    icon: Truck,
  },
  completed: {
    label: "Entregado",
    hint: "Tu pedido fue entregado. ¡Buen provecho!",
    tone: "border-emerald-400/50 bg-emerald-500/15 text-emerald-200",
    icon: CheckCircle2,
  },
  cancelled: {
    label: "Cancelado",
    hint: "Este pedido fue cancelado desde el mostrador.",
    tone: "border-red-400/50 bg-red-500/15 text-red-200",
    icon: Clock,
  },
};

export function OrderTrackingClient({ initialOrder, whatsappNumber }: OrderTrackingClientProps) {
  const [order, setOrder] = useState<Order>(initialOrder);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch(`/api/orders/${order.code}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { order?: Order };
        if (data.order) setOrder(data.order);
      } catch {
        // Ignora errores transitorios
      }
    }, 2500);
    return () => window.clearInterval(timer);
  }, [order.code]);

  const meta = STATUS_META[order.status];
  const StatusIcon = meta.icon;
  const waUrl = buildWhatsappUrl(whatsappNumber, order.whatsapp_message);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(order.whatsapp_message);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="min-h-screen bg-navy-deep px-4 pb-12 pt-5 text-[#F8FAFC]">
      <div className="mx-auto max-w-lg space-y-5">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-navy-border bg-navy-surface px-3 py-2 text-xs font-bold text-celeste-soft transition hover:border-celeste hover:text-[#F8FAFC]"
          >
            <ArrowLeft className="h-4 w-4" />
            Volver a la carta
          </Link>
          <CampeonesEmblem className="h-9 w-9" />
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

          <div className={`mt-4 flex items-start gap-3 rounded-xl border p-3.5 ${meta.tone}`}>
            <StatusIcon className="mt-0.5 h-5 w-5 shrink-0" />
            <div>
              <p className="text-sm font-extrabold">{meta.label}</p>
              <p className="mt-0.5 text-xs opacity-90">{meta.hint}</p>
            </div>
          </div>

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

        {/* Vista previa del layout exacto que recibe el negocio por WhatsApp */}
        <section className="rounded-2xl border border-navy-border bg-navy-surface p-5">
          <h2 className="font-display text-xl font-extrabold uppercase tracking-tight text-[#F8FAFC]">
            Mensaje armado para WhatsApp
          </h2>
          <pre className="mt-3 whitespace-pre-wrap rounded-xl border border-navy-border bg-navy-deep p-3.5 font-mono text-xs leading-relaxed text-celeste-soft">
            {order.whatsapp_message}
          </pre>
          <div className="mt-3 flex items-center justify-between text-sm font-bold tabular-nums">
            <span className="text-celeste-soft">Total del pedido</span>
            <span className="text-gold">{formatARS(order.total)}</span>
          </div>
        </section>
      </div>
    </div>
  );
}
