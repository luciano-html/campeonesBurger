import { formatARS } from "@/lib/format";
import type {
  FulfillmentType,
  OrderItem,
  OrderStatus,
  PaymentMethod,
  StoreSettings,
} from "@/types/domain";
import { getDeliveryFromPrice } from "@/lib/delivery";
import { buildTrackingUrl } from "@/lib/site";

interface BuildWhatsappMessageParams {
  code: string;
  customerName: string;
  customerPhone: string;
  fulfillmentType: FulfillmentType;
  deliveryZoneName?: string | null;
  address: string | null;
  addressNotes: string | null;
  scheduledTime?: string | null;
  paymentMethod: PaymentMethod;
  cashTendered: number | null;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  settings: StoreSettings;
}

export function buildWhatsappMessage(params: BuildWhatsappMessageParams): string {
  const {
    code,
    customerName,
    customerPhone,
    fulfillmentType,
    deliveryZoneName,
    address,
    addressNotes,
    scheduledTime,
    paymentMethod,
    cashTendered,
    items,
    subtotal,
    deliveryFee,
    total,
    settings,
  } = params;

  const lines: string[] = [
    `*CAMPEONES BURGER — PEDIDO #${code}*`,
    "--------------------------------",
    `*Cliente:* ${customerName}`,
    `*Tel:* ${customerPhone.trim() || "Mostrador"}`,
  ];

  if (fulfillmentType === "delivery") {
    const zoneLabel = deliveryZoneName?.trim() ? ` — ${deliveryZoneName.trim()}` : "";
    lines.push(
      deliveryFee > 0
        ? `*Entrega:* Delivery${zoneLabel} (${formatARS(deliveryFee)})`
        : "*Entrega:* Delivery (envío a confirmar)"
    );
    lines.push(`*Dirección:* ${address || "-"}`);
    if (addressNotes?.trim()) {
      lines.push(`*Referencia:* ${addressNotes.trim()}`);
    }
  } else {
    lines.push("*Entrega:* Retiro en local");
    lines.push(`*Punto de retiro:* ${settings.pickup_address}`);
  }
  if (scheduledTime) {
    lines.push(`*Horario pedido:* ${scheduledTime} hs`);
  }

  lines.push("");
  lines.push("*DETALLE DEL PEDIDO*");

  for (const item of items) {
    const hasCombo = Boolean(item.combo_items?.length);
    const label =
      hasCombo || item.patties > 0 ? `${item.name} (${item.variantLabel})` : item.name;
    const lineTotal = item.unitPrice * item.quantity;
    lines.push(`• *${item.quantity}x ${label}* — ${formatARS(lineTotal)}`);
    if (item.combo_items?.length) {
      for (const sub of item.combo_items) {
        const subQty = Math.max(1, Math.floor(sub.quantity || 1)) * item.quantity;
        const subVariant = sub.patties > 0 ? ` (${sub.variantLabel})` : "";
        lines.push(`  - ${subQty}x ${sub.name}${subVariant}`);
      }
    }
    if (item.comment.trim()) {
      lines.push(`  _Comentario:_ ${item.comment.trim()}`);
    }
  }

  lines.push("--------------------------------");
  lines.push(`*Subtotal:* ${formatARS(subtotal)}`);
  if (fulfillmentType === "delivery") {
    lines.push(
      deliveryFee > 0
        ? `*Envío${deliveryZoneName?.trim() ? ` (${deliveryZoneName.trim()})` : ""}:* ${formatARS(deliveryFee)}`
        : `*Envío:* a confirmar (desde ${formatARS(getDeliveryFromPrice(settings))})`
    );
  }
  lines.push(`*TOTAL: ${formatARS(total)}*`);

  if (paymentMethod === "transfer") {
    lines.push(
      `*Pago:* Transferencia (Alias: ${settings.transfer_alias}) — Envío comprobante por acá`
    );
  } else if (cashTendered && cashTendered > total) {
    lines.push(
      `*Pago:* Efectivo (Abona con ${formatARS(cashTendered)} · Vuelto ${formatARS(cashTendered - total)})`
    );
  } else if (cashTendered && cashTendered === total) {
    lines.push("*Pago:* Efectivo (Pago justo)");
  } else {
    lines.push("*Pago:* Efectivo");
  }

  return lines.join("\n");
}

export function buildWhatsappUrl(whatsappNumber: string, message: string): string {
  const digits = whatsappNumber.replace(/\D/g, "");
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

/**
 * Separa un link `wa.me` armado por este módulo en teléfono (solo dígitos) y texto ya decodificado.
 * Así el panel reutiliza las mismas plantillas para cualquier forma de envío (app, web o copiar).
 */
export function parseWhatsappUrl(url: string): { phone: string; text: string } {
  const match = /^https:\/\/wa\.me\/(\d*)\?text=([\s\S]*)$/.exec(url);
  if (!match) return { phone: "", text: "" };
  let text = match[2];
  try {
    text = decodeURIComponent(text);
  } catch {
    /* texto mal codificado: se deja tal cual */
  }
  return { phone: match[1], text };
}

/** Abre el chat directo en WhatsApp de escritorio (sin la página intermedia de api.whatsapp.com). */
export function buildDesktopWhatsappUrl(phone: string, text: string): string {
  return `whatsapp://send?phone=${phone.replace(/\D/g, "")}&text=${encodeURIComponent(text)}`;
}

/** Abre el chat directo en WhatsApp Web (sin la página intermedia). */
export function buildWebWhatsappUrl(phone: string, text: string): string {
  const query = text ? `&text=${encodeURIComponent(text)}` : "";
  return `https://web.whatsapp.com/send?phone=${phone.replace(/\D/g, "")}${query}`;
}

export function normalizeArgentinePhone(rawPhone: string): string {
  let digits = rawPhone.replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("549") && digits.length >= 12) return digits;
  if (digits.startsWith("54") && digits.length >= 11) {
    return `549${digits.slice(2)}`;
  }
  if (digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  if (digits.startsWith("34215") && digits.length === 12) {
    digits = `342${digits.slice(5)}`;
  } else if (digits.startsWith("15") && digits.length === 9) {
    digits = `342${digits.slice(2)}`;
  }
  if (digits.length === 7) {
    return `549342${digits}`;
  }
  if (digits.length === 10) {
    return `549${digits}`;
  }
  return `549${digits}`;
}

/**
 * Aviso de "salió el cadete" (pedidos delivery en reparto). Si paga en efectivo, le recuerda
 * cuánto tener listo (y el vuelto si avisó con cuánto paga).
 */
export function buildOnTheWayWhatsappUrl(order: {
  code: string;
  customer_name: string;
  customer_phone: string;
  total: number;
  payment_method?: PaymentMethod;
  cash_tendered?: number | null;
}): string {
  const phone = normalizeArgentinePhone(order.customer_phone);
  const firstName = order.customer_name.trim().split(/\s+/)[0] || order.customer_name;
  let cashNote = "";
  if (order.payment_method === "cash") {
    const change =
      order.cash_tendered && order.cash_tendered > order.total
        ? ` (te llevamos vuelto de ${formatARS(order.cash_tendered - order.total)})`
        : "";
    cashNote = ` Tené a mano *${formatARS(order.total)}* en efectivo${change}.`;
  }
  const message = `¡Hola ${firstName}! Tu pedido *#${order.code}* ya salió y el cadete va en camino.${cashNote} ¡Que lo disfrutes! 🍔`;
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}

/**
 * Mensaje del local al cliente. El panel solo usa las variantes confirmadas (`trackingOnly` en pedidos
 * web, completo en mostrador): la confirmación previa ya no se manda desde la app, el empleado
 * responde a mano por WhatsApp. La variante sin confirmar se conserva por compatibilidad y tests.
 */
export function buildCustomerWhatsappUrl(order: {
  id: string;
  code: string;
  customer_name: string;
  customer_phone: string;
  total: number;
  status: OrderStatus;
  fulfillment_type?: FulfillmentType;
  payment_method?: PaymentMethod;
  source?: "web" | "pos";
  wsp_confirmed?: boolean;
  subtotal?: number;
  delivery_fee?: number;
  delivery_zone_id?: string | null;
  delivery_zone_name?: string | null;
}, options?: { confirmed?: boolean; transferAlias?: string; trackingOnly?: boolean }): string {
  const phone = normalizeArgentinePhone(order.customer_phone);
  const isConfirmed =
    Boolean(options?.confirmed) || Boolean(order.wsp_confirmed) || order.status !== "pending_wsp";
  const alias = options?.transferAlias?.trim();
  const isTransfer = order.payment_method === "transfer" && Boolean(alias);
  const isDelivery = order.fulfillment_type === "delivery";
  // Con envío ya definido el total incluye el envío: se muestra el desglose para que el cliente sepa qué paga.
  const shippingSet =
    isDelivery && (Boolean(order.delivery_zone_id) || (order.delivery_fee ?? 0) > 0);
  const breakdown =
    shippingSet && typeof order.subtotal === "number"
      ? ` Productos ${formatARS(order.subtotal)} + Envío${order.delivery_zone_name ? ` (${order.delivery_zone_name})` : ""} ${formatARS(order.delivery_fee ?? 0)} = Total *${formatARS(order.total)}*.`
      : "";
  const transferNote = isTransfer
    ? ` Transferí *${formatARS(order.total)}* al alias *${alias}* y mandanos el comprobante por acá.`
    : "";

  // El alias viaja SIEMPRE que se paga por transferencia, también en el mensaje de confirmado:
  // así sirve para pedidos cargados a mano (cliente que escribió solo por WhatsApp, sin usar la app).
  const confirmedMessage = `¡Tu pedido está confirmado!${breakdown}${transferNote} Para ver el estado de tu pedido entrá acá: ${buildTrackingUrl(order)}`;

  // Pedido web confirmado (botón 2 y su reenvío): solo el link. El desglose y el alias ya viajaron
  // en el mensaje 1. Los pedidos de mostrador usan el mensaje completo (nunca recibieron el 1).
  if (options?.trackingOnly) {
    const trackingMessage = `¡Tu pedido *#${order.code}* está confirmado! Para ver el estado de tu pedido entrá acá: ${buildTrackingUrl(order)}`;
    return `https://wa.me/${phone}?text=${encodeURIComponent(trackingMessage)}`;
  }

  const message = isConfirmed
    ? confirmedMessage
    : `Hola ${order.customer_name}! Te escribimos de *Campeones Burger* por tu pedido *#${order.code}*. Recibimos tu pedido${breakdown || ` (${formatARS(order.total)})`}, ¿lo confirmamos?${transferNote}`;

  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
}
