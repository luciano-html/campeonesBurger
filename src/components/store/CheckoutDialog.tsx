"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, Copy, MapPin, Minus, Plus, Send, Store, Trash2, Truck, X } from "lucide-react";
import { UndoBanner } from "@/components/UndoBanner";
import {
  DEFAULT_DELIVERY_ZONES,
  doesProductIncludeFries,
  mergeRemovedIntoComment,
} from "@/lib/burger-modules";
import { resolveComboComponents } from "@/lib/combos";
import { formatARS } from "@/lib/format";
import type {
  FulfillmentType,
  Order,
  PaymentMethod,
  Product,
  ProductVariant,
  StoreSettings,
} from "@/types/domain";

export interface CartItem {
  key: string;
  product: Product;
  variant: ProductVariant;
  quantity: number;
  comment: string;
  removedIngredients?: string[];
}

interface CheckoutDialogProps {
  open: boolean;
  onClose: () => void;
  cart: CartItem[];
  onUpdateQty: (key: string, delta: number) => void;
  onRemoveItem: (key: string) => void;
  onRestoreItem: (item: CartItem, index: number) => void;
  settings: StoreSettings;
  onOrderCreated: (order: Order) => void;
}

const SAVED_CUSTOMER_KEY = "cb_saved_customer_v1";

export function CheckoutDialog({
  open,
  onClose,
  cart,
  onUpdateQty,
  onRemoveItem,
  onRestoreItem,
  settings,
  onOrderCreated,
}: CheckoutDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const wasOpenRef = useRef(false);
  const titleId = useId();
  const nameId = useId();
  const phoneId = useId();
  const addressId = useId();
  const notesId = useId();
  const cashId = useId();

  const zones = useMemo(
    () =>
      settings.delivery_zones?.length ? settings.delivery_zones : DEFAULT_DELIVERY_ZONES,
    [settings.delivery_zones]
  );

  const [fulfillmentType, setFulfillmentType] = useState<FulfillmentType>("delivery");
  const [selectedZoneId, setSelectedZoneId] = useState<string>(zones[0]?.id ?? "centro");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("transfer");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [address, setAddress] = useState("");
  const [addressNotes, setAddressNotes] = useState("");
  const [cashTendered, setCashTendered] = useState("");
  const [copiedAlias, setCopiedAlias] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [removedSnapshot, setRemovedSnapshot] = useState<{
    item: CartItem;
    index: number;
  } | null>(null);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(SAVED_CUSTOMER_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          customerName?: string;
          customerPhone?: string;
          address?: string;
          deliveryZoneId?: string;
        };
        if (parsed.customerName) setCustomerName(parsed.customerName);
        if (parsed.customerPhone) setCustomerPhone(parsed.customerPhone);
        if (parsed.address) setAddress(parsed.address);
        if (parsed.deliveryZoneId) setSelectedZoneId(parsed.deliveryZoneId);
      }
    } catch {
      // Ignora error de storage
    }
  }, []);

  useEffect(() => {
    if (!zones.some((z) => z.id === selectedZoneId) && zones[0]) {
      setSelectedZoneId(zones[0].id);
    }
  }, [zones, selectedZoneId]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!wasOpenRef.current) {
        wasOpenRef.current = true;
        setErrorMsg(null);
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

  const selectedZone = useMemo(
    () => zones.find((z) => z.id === selectedZoneId) ?? zones[0] ?? null,
    [zones, selectedZoneId]
  );

  const subtotal = cart.reduce((acc, item) => acc + item.variant.price * item.quantity, 0);
  const deliveryFee =
    fulfillmentType === "delivery" ? selectedZone?.price ?? settings.delivery_fee : 0;
  const total = subtotal + deliveryFee;

  const hasCashInput = cashTendered.trim() !== "";
  const parsedCash = Number(cashTendered.replace(/\D/g, "")) || 0;
  const changeAmount = hasCashInput && parsedCash > total ? parsedCash - total : 0;
  const isCashValid = paymentMethod !== "cash" || !hasCashInput || parsedCash >= total;

  const handleDeleteWithUndo = (item: CartItem, index: number) => {
    setRemovedSnapshot({ item, index });
    onRemoveItem(item.key);
  };

  const handleDecreaseQty = (item: CartItem, index: number) => {
    if (item.quantity <= 1) {
      handleDeleteWithUndo(item, index);
    } else {
      onUpdateQty(item.key, -1);
    }
  };

  const handleCopyAlias = async () => {
    try {
      await navigator.clipboard.writeText(settings.transfer_alias);
      setCopiedAlias(true);
      window.setTimeout(() => setCopiedAlias(false), 2000);
    } catch {
      setCopiedAlias(false);
    }
  };

  const handleFieldKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    if (e.key !== "Enter" || e.shiftKey) return;
    e.preventDefault();
    const form = e.currentTarget.form;
    if (!form) return;
    const fields = Array.from(
      form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
        "input:not([type='hidden']):not(:disabled), textarea:not(:disabled)"
      )
    );
    const currentIndex = fields.indexOf(e.currentTarget);
    const nextField = currentIndex >= 0 ? fields[currentIndex + 1] : null;
    if (nextField) {
      nextField.focus();
    } else {
      e.currentTarget.blur();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settings.is_open) {
      setErrorMsg("El local está cerrado en este momento.");
      return;
    }
    if (cart.length === 0) {
      setErrorMsg("Agregá al menos un producto al pedido.");
      return;
    }
    if (paymentMethod === "cash" && hasCashInput && parsedCash < total) {
      setErrorMsg(
        `Si indicás un monto en efectivo, debe ser mayor o igual al total (${formatARS(total)}), o dejalo vacío.`
      );
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      window.localStorage.setItem(
        SAVED_CUSTOMER_KEY,
        JSON.stringify({
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          address: address.trim(),
          deliveryZoneId: selectedZone?.id,
        })
      );
    } catch {
      // Continúa si falla storage
    }

    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_name: customerName.trim(),
          customer_phone: customerPhone.trim(),
          fulfillment_type: fulfillmentType,
          delivery_zone_id: fulfillmentType === "delivery" ? selectedZone?.id ?? null : null,
          address: fulfillmentType === "delivery" ? address.trim() : null,
          address_notes: fulfillmentType === "delivery" ? addressNotes.trim() : null,
          payment_method: paymentMethod,
          cash_tendered:
            paymentMethod === "cash" && hasCashInput && parsedCash > 0 ? parsedCash : null,
          items: cart.map((item) => ({
            productId: item.product.id,
            variantId: item.variant.id,
            quantity: item.quantity,
            comment: item.comment,
            removed_ingredients: item.removedIngredients ?? null,
          })),
        }),
      });

      const data = (await res.json()) as { order?: Order; error?: string };
      if (!res.ok || !data.order) {
        throw new Error(data.error || "No se pudo registrar el pedido.");
      }

      onOrderCreated(data.order);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Ocurrió un error al enviar el pedido.");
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
      className="m-auto mb-0 w-full max-w-lg rounded-t-3xl border border-navy-border bg-navy-surface p-0 text-[#F8FAFC] shadow-2xl sm:mb-auto sm:rounded-2xl"
    >
      <div className="flex max-h-[92dvh] flex-col">
        <div className="flex items-center justify-between border-b border-navy-border px-5 py-4">
          <h2 id={titleId} className="font-display text-2xl font-extrabold uppercase tracking-tight">
            Tu pedido
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar pedido"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-navy-border bg-navy-elevated text-[#F8FAFC] transition hover:border-celeste"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-1 flex-col overflow-hidden">
          <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
            {!settings.is_open && (
              <div className="rounded-xl border border-red-400/50 bg-red-950/50 p-3 text-sm text-red-100">
                El local está cerrado en este momento:{" "}
                {settings.closed_message || settings.schedule_label}
              </div>
            )}

            <UndoBanner
              message={
                removedSnapshot
                  ? `Quitaste "${removedSnapshot.item.product.name}" del pedido.`
                  : null
              }
              onUndo={() => {
                if (removedSnapshot) {
                  onRestoreItem(removedSnapshot.item, removedSnapshot.index);
                  setRemovedSnapshot(null);
                }
              }}
              onDismiss={() => setRemovedSnapshot(null)}
            />

            {/* Lista de ítems */}
            <div className="space-y-2.5">
              {cart.length === 0 ? (
                <p className="rounded-xl border border-navy-border bg-navy-deep/60 p-4 text-center text-sm text-celeste-soft">
                  Todavía no agregaste productos.
                </p>
              ) : (
                cart.map((item, index) => {
                  const fullNote = mergeRemovedIntoComment(
                    item.removedIngredients,
                    item.comment
                  );
                  const itemIncludesFries = doesProductIncludeFries(
                    item.product,
                    settings.categories
                  );
                  const isExtraFries = item.variant.id === "combo-papas";

                  return (
                    <div
                      key={item.key}
                      className="rounded-xl border border-navy-border bg-navy-deep/70 p-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="font-bold text-[#F8FAFC]">
                            {item.product.name}{" "}
                            <span className="text-xs font-semibold text-celeste">
                              ({isExtraFries ? `Bandeja extra · ${item.variant.label}` : item.variant.label})
                            </span>
                          </p>
                          {itemIncludesFries && (
                            <p className="mt-0.5 text-[11px] font-semibold text-emerald-300">
                              Incluye porción de papas
                            </p>
                          )}
                          {item.product.combo_items?.length ? (
                            <ul className="mt-1 space-y-0.5 text-xs text-celeste-soft tabular-nums">
                              {resolveComboComponents(item.product.combo_items).map((sub, idx) => (
                                <li key={`${sub.productId}-${sub.variantId}-${idx}`}>
                                  · {sub.quantity * item.quantity}x {sub.name}
                                  {sub.patties > 0 ? ` (${sub.variantLabel})` : ""}
                                </li>
                              ))}
                            </ul>
                          ) : null}
                          {fullNote && (
                            <p className="mt-1 rounded-lg border border-gold/30 bg-gold/10 px-2.5 py-1 text-xs text-gold">
                              Nota: {fullNote}
                            </p>
                          )}
                        </div>
                        <p className="shrink-0 text-sm font-extrabold text-gold tabular-nums">
                          {formatARS(item.variant.price * item.quantity)}
                        </p>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between">
                        <div className="flex items-center rounded-lg border border-navy-border bg-navy-surface">
                          <button
                            type="button"
                            onClick={() => handleDecreaseQty(item, index)}
                            aria-label={`Quitar una unidad de ${item.product.name}`}
                            className="flex h-8 w-8 items-center justify-center text-celeste-soft hover:text-[#F8FAFC]"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-7 text-center text-xs font-bold tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.key, 1)}
                            aria-label={`Sumar una unidad de ${item.product.name}`}
                            className="flex h-8 w-8 items-center justify-center text-celeste-soft hover:text-[#F8FAFC]"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleDeleteWithUndo(item, index)}
                          aria-label={`Eliminar ${item.product.name}`}
                          className="inline-flex items-center gap-1 text-xs font-medium text-celeste-soft transition hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Quitar
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Modalidad y Zonas de Envío */}
            <div className="space-y-2.5">
              <span className="block text-sm font-bold text-[#F8FAFC]">¿Cómo lo recibís?</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setFulfillmentType("delivery")}
                  className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-bold transition ${
                    fulfillmentType === "delivery"
                      ? "border-celeste bg-celeste/15 text-[#F8FAFC]"
                      : "border-navy-border bg-navy-elevated/50 text-celeste-soft"
                  }`}
                >
                  <Truck className="h-4 w-4 text-celeste" />
                  <span>Envío a domicilio</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFulfillmentType("pickup")}
                  className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-bold transition ${
                    fulfillmentType === "pickup"
                      ? "border-celeste bg-celeste/15 text-[#F8FAFC]"
                      : "border-navy-border bg-navy-elevated/50 text-celeste-soft"
                  }`}
                >
                  <Store className="h-4 w-4 text-celeste" />
                  <span>Retiro en local</span>
                </button>
              </div>

              {fulfillmentType === "delivery" ? (
                <fieldset className="space-y-2 rounded-xl border border-navy-border bg-navy-deep/65 p-3">
                  <legend className="px-1 text-xs font-bold text-celeste">
                    Elegí tu zona de envío
                  </legend>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {zones.map((zone) => {
                      const isSelected = selectedZone?.id === zone.id;
                      return (
                        <button
                          key={zone.id}
                          type="button"
                          onClick={() => setSelectedZoneId(zone.id)}
                          className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs transition ${
                            isSelected
                              ? "border-celeste bg-celeste/15 text-[#F8FAFC]"
                              : "border-navy-border bg-navy-surface/70 text-celeste-soft hover:border-celeste/45"
                          }`}
                        >
                          <span className="min-w-0 font-bold leading-snug text-[#F8FAFC]">
                            {zone.name}
                          </span>
                          <span className="shrink-0 font-extrabold text-gold tabular-nums">
                            {formatARS(zone.price)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              ) : (
                <p className="flex items-center gap-1.5 rounded-lg border border-navy-border bg-navy-deep/70 px-3 py-2 text-xs text-celeste-soft">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-celeste" />
                  {settings.pickup_address}
                </p>
              )}
            </div>

            {/* Datos de contacto y entrega */}
            <div className="space-y-3">
              <div>
                <label htmlFor={nameId} className="mb-1 block text-xs font-bold text-celeste-soft">
                  Tu nombre y apellido
                </label>
                <input
                  id={nameId}
                  name="name"
                  type="text"
                  autoComplete="name"
                  enterKeyHint="next"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  onKeyDown={handleFieldKeyDown}
                  placeholder="Ej: Lucas Gómez"
                  className="w-full rounded-xl border border-navy-border bg-navy-deep px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-celeste-soft/50 focus:border-celeste focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor={phoneId} className="mb-1 block text-xs font-bold text-celeste-soft">
                  WhatsApp de contacto
                </label>
                <input
                  id={phoneId}
                  name="tel"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  enterKeyHint="next"
                  required
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  onKeyDown={handleFieldKeyDown}
                  placeholder="Ej: 342 512 3456"
                  className="w-full rounded-xl border border-navy-border bg-navy-deep px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-celeste-soft/50 focus:border-celeste focus:outline-none"
                />
              </div>

              {fulfillmentType === "delivery" && (
                <>
                  <div>
                    <label
                      htmlFor={addressId}
                      className="mb-1 block text-xs font-bold text-celeste-soft"
                    >
                      Dirección exacta
                    </label>
                    <textarea
                      id={addressId}
                      name="street-address"
                      autoComplete="street-address"
                      enterKeyHint="next"
                      rows={2}
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      onKeyDown={handleFieldKeyDown}
                      placeholder="Calle y altura (ej: Av. 7 de Marzo 1840)"
                      className="w-full resize-none rounded-xl border border-navy-border bg-navy-deep px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-celeste-soft/50 focus:border-celeste focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={notesId}
                      className="mb-1 block text-xs font-bold text-celeste-soft"
                    >
                      Referencias para el cadete (opcional)
                    </label>
                    <input
                      id={notesId}
                      type="text"
                      enterKeyHint={paymentMethod === "cash" ? "next" : "done"}
                      value={addressNotes}
                      onChange={(e) => setAddressNotes(e.target.value)}
                      onKeyDown={handleFieldKeyDown}
                      placeholder="Casa de rejas negras, timbre 2..."
                      className="w-full rounded-xl border border-navy-border bg-navy-deep px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-celeste-soft/50 focus:border-celeste focus:outline-none"
                    />
                  </div>
                </>
              )}
            </div>

            {/* Medio de pago */}
            <div className="space-y-2.5">
              <span className="block text-sm font-bold text-[#F8FAFC]">Medio de pago</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod("transfer")}
                  className={`rounded-xl border px-3 py-2.5 text-sm font-bold transition ${
                    paymentMethod === "transfer"
                      ? "border-celeste bg-celeste/15 text-[#F8FAFC]"
                      : "border-navy-border bg-navy-elevated/50 text-celeste-soft"
                  }`}
                >
                  Transferencia
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod("cash")}
                  className={`rounded-xl border px-3 py-2.5 text-sm font-bold transition ${
                    paymentMethod === "cash"
                      ? "border-celeste bg-celeste/15 text-[#F8FAFC]"
                      : "border-navy-border bg-navy-elevated/50 text-celeste-soft"
                  }`}
                >
                  Efectivo
                </button>
              </div>

              {paymentMethod === "transfer" ? (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-celeste/35 bg-celeste/10 px-3.5 py-2.5">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-celeste">
                      Alias (enviás el comprobante por WSP)
                    </p>
                    <p className="truncate font-mono text-sm font-bold text-[#F8FAFC]">
                      {settings.transfer_alias}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyAlias}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-celeste/40 bg-navy-deep px-2.5 py-1.5 text-xs font-bold text-[#F8FAFC] transition hover:border-celeste"
                  >
                    {copiedAlias ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-celeste" />
                        Copiar
                      </>
                    )}
                  </button>
                </div>
              ) : (
                <div>
                  <label
                    htmlFor={cashId}
                    className="mb-1 block text-xs font-bold text-celeste-soft"
                  >
                    ¿Con cuánto pagás? (opcional — calcula tu vuelto)
                  </label>
                  <input
                    id={cashId}
                    type="text"
                    inputMode="numeric"
                    enterKeyHint="done"
                    value={cashTendered}
                    onChange={(e) => setCashTendered(e.target.value)}
                    onKeyDown={handleFieldKeyDown}
                    placeholder={`Opcional (ej: ${total})`}
                    className="w-full rounded-xl border border-navy-border bg-navy-deep px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-celeste-soft/50 focus:border-celeste focus:outline-none tabular-nums"
                  />
                  {!hasCashInput ? (
                    <p className="mt-1 text-xs text-celeste-soft">
                      Opcional: dejalo vacío o ingresá el monto para ver tu vuelto.
                    </p>
                  ) : parsedCash < total ? (
                    <p className="mt-1 text-xs font-semibold text-red-300 tabular-nums">
                      Si ingresás un monto, debe ser mayor o igual al total ({formatARS(total)}).
                    </p>
                  ) : changeAmount > 0 ? (
                    <p className="mt-1 text-xs font-semibold text-emerald-300 tabular-nums">
                      Vuelto estimado: {formatARS(changeAmount)}
                    </p>
                  ) : (
                    <p className="mt-1 text-xs font-semibold text-emerald-300 tabular-nums">
                      Pago justo confirmado ({formatARS(total)}).
                    </p>
                  )}
                </div>
              )}
            </div>

            {errorMsg && (
              <p className="rounded-xl border border-red-400/50 bg-red-950/60 p-3 text-xs font-semibold text-red-100">
                {errorMsg}
              </p>
            )}
          </div>

          <div className="space-y-3 border-t border-navy-border bg-navy-deep/95 px-5 py-4">
            <div className="space-y-1 text-xs text-celeste-soft tabular-nums">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span>{formatARS(subtotal)}</span>
              </div>
              {fulfillmentType === "delivery" && (
                <div className="flex justify-between">
                  <span>Envío ({selectedZone?.name ?? "Zona"})</span>
                  <span>{formatARS(deliveryFee)}</span>
                </div>
              )}
              <div className="flex justify-between pt-1 text-base font-extrabold text-[#F8FAFC]">
                <span>Total</span>
                <span className="text-gold">{formatARS(total)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || cart.length === 0 || !settings.is_open || !isCashValid}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gold px-4 py-3.5 text-sm font-extrabold text-navy-deep transition hover:bg-gold-hover disabled:cursor-not-allowed disabled:opacity-50 tabular-nums"
            >
              <Send className="h-4 w-4" />
              {submitting
                ? "Generando pedido..."
                : `Confirmar y enviar por WhatsApp · ${formatARS(total)}`}
            </button>
          </div>
        </form>
      </div>
    </dialog>
  );
}
