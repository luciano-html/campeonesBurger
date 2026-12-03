"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Minus, Plus, Search, Store, Trash2, Truck, X } from "lucide-react";
import { UndoBanner } from "@/components/UndoBanner";
import { DEFAULT_DELIVERY_ZONES } from "@/lib/burger-modules";
import { formatComboSummary } from "@/lib/combos";
import { formatARS } from "@/lib/format";
import { ScheduledTimeField } from "@/components/ScheduledTimeField";
import type {
  CategoryConfig,
  FulfillmentType,
  PaymentMethod,
  Product,
  ProductVariant,
  StoreSettings,
} from "@/types/domain";

interface PosCartItem {
  key: string;
  product: Product;
  variant: ProductVariant;
  quantity: number;
  comment: string;
  showComment: boolean;
}

interface PosOrderDialogProps {
  open: boolean;
  onClose: () => void;
  products: Product[];
  categories: CategoryConfig[];
  settings: StoreSettings;
  onOrderCreated: () => void;
  onUnauthorized?: () => void;
}

function getShortVariantLabel(variant: ProductVariant): string {
  const lower = variant.label.toLowerCase();
  if (lower.startsWith("simple")) return "S";
  if (lower.startsWith("doble")) return "D";
  if (lower.startsWith("triple")) return "T";
  if (lower.startsWith("cuádruple") || lower.startsWith("cuadruple")) return "C";
  return variant.label.slice(0, 6);
}

export function PosOrderDialog({
  open,
  onClose,
  products,
  categories,
  settings,
  onOrderCreated,
  onUnauthorized,
}: PosOrderDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const wasOpenRef = useRef(false);
  const titleId = useId();
  const nameId = useId();
  const phoneId = useId();
  const addrId = useId();
  const notesId = useId();
  const cashId = useId();

  const zones = useMemo(
    () =>
      settings.delivery_zones?.length ? settings.delivery_zones : DEFAULT_DELIVERY_ZONES,
    [settings.delivery_zones]
  );

  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [cart, setCart] = useState<PosCartItem[]>([]);
  const [fulfillmentType, setFulfillmentType] = useState<FulfillmentType>("pickup");
  const [selectedZoneId, setSelectedZoneId] = useState<string>(zones[0]?.id ?? "centro");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [address, setAddress] = useState("");
  const [addressNotes, setAddressNotes] = useState("");
  const [scheduledTime, setScheduledTime] = useState("");
  const [cashTendered, setCashTendered] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [removedPosSnapshot, setRemovedPosSnapshot] = useState<{
    item: PosCartItem;
    index: number;
  } | null>(null);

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
        resetPos();
      }
      if (!dialog.open) dialog.showModal();
    } else {
      if (wasOpenRef.current) {
        wasOpenRef.current = false;
        resetPos();
      }
      if (dialog.open) dialog.close();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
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

  const availableProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (!p.is_available) return false;
      if (categoryFilter !== "all" && p.category !== categoryFilter) return false;
      if (q && !p.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, categoryFilter, query]);

  const categoriesMap = useMemo(() => {
    const map = new Map(categories.map((c) => [c.id, c.name]));
    map.set("combos", "Combos y Promos");
    return map;
  }, [categories]);

  const hasCombos = useMemo(
    () => products.some((p) => p.category === "combos" && p.is_available),
    [products]
  );

  const selectedZone = useMemo(
    () => zones.find((z) => z.id === selectedZoneId) ?? zones[0] ?? null,
    [zones, selectedZoneId]
  );

  const addOne = (product: Product, variant: ProductVariant) => {
    setErrorMsg(null);
    setCart((prev) => {
      const existing = prev.find(
        (item) =>
          item.product.id === product.id &&
          item.variant.id === variant.id &&
          !item.showComment &&
          !item.comment
      );
      if (existing) {
        return prev.map((item) =>
          item.key === existing.key
            ? { ...item, quantity: Math.min(20, item.quantity + 1) }
            : item
        );
      }
      const key = `${product.id}__${variant.id}__${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      return [
        ...prev,
        {
          key,
          product,
          variant,
          quantity: 1,
          comment: "",
          showComment: false,
        },
      ];
    });
  };

  const removeItemWithUndo = (item: PosCartItem, index: number) => {
    setRemovedPosSnapshot({ item, index });
    setCart((prev) => prev.filter((i) => i.key !== item.key));
  };

  const updateQty = (item: PosCartItem, index: number, delta: number) => {
    if (delta < 0 && item.quantity + delta <= 0) {
      removeItemWithUndo(item, index);
      return;
    }
    setCart((prev) =>
      prev.map((i) => (i.key === item.key ? { ...i, quantity: i.quantity + delta } : i))
    );
  };

  const restoreRemovedPosItem = () => {
    if (!removedPosSnapshot) return;
    const { item, index } = removedPosSnapshot;
    setCart((prev) => {
      const next = [...prev];
      const safeIndex = Math.max(0, Math.min(next.length, index));
      next.splice(safeIndex, 0, item);
      return next;
    });
    setRemovedPosSnapshot(null);
  };

  const toggleComment = (key: string) => {
    setCart((prev) =>
      prev.map((item) =>
        item.key === key ? { ...item, showComment: !item.showComment } : item
      )
    );
  };

  const updateComment = (key: string, value: string) => {
    setCart((prev) =>
      prev.map((item) => (item.key === key ? { ...item, comment: value } : item))
    );
  };

  const subtotal = cart.reduce((sum, item) => sum + item.variant.price * item.quantity, 0);
  const deliveryFee =
    fulfillmentType === "delivery" ? selectedZone?.price ?? settings.delivery_fee : 0;
  const total = subtotal + deliveryFee;
  const parsedCash = Number(cashTendered.replace(/\D/g, "")) || 0;
  const changeAmount = parsedCash > total ? parsedCash - total : 0;

  const handleFieldKeyDown = (
    e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    if (e.key !== "Enter" || e.shiftKey) return;
    e.preventDefault();
    const form = e.currentTarget.form;
    if (!form) return;
    const fields = Array.from(
      form.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
        "input:not([type='hidden']):not([type='search']):not(:disabled), textarea:not(:disabled)"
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

  const resetPos = () => {
    setCart([]);
    setQuery("");
    setCategoryFilter("all");
    setFulfillmentType("pickup");
    setSelectedZoneId(zones[0]?.id ?? "centro");
    setPaymentMethod("cash");
    setCustomerName("");
    setCustomerPhone("");
    setAddress("");
    setAddressNotes("");
    setScheduledTime("");
    setCashTendered("");
    setErrorMsg(null);
    setRemovedPosSnapshot(null);
  };

  const handleClose = () => {
    resetPos();
    onClose();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0) {
      setErrorMsg("Agregá al menos un producto al pedido.");
      return;
    }
    if (!customerName.trim()) {
      setErrorMsg("El nombre del cliente es obligatorio en las ventas del local.");
      return;
    }
    if (fulfillmentType === "delivery" && !address.trim()) {
      setErrorMsg("Ingresá la dirección para Delivery.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          source: "pos",
          customer_name: customerName.trim(),
          customer_phone: customerPhone.trim(),
          fulfillment_type: fulfillmentType,
          delivery_zone_id: fulfillmentType === "delivery" ? selectedZone?.id ?? null : null,
          address: fulfillmentType === "delivery" ? address.trim() : null,
          address_notes: fulfillmentType === "delivery" ? addressNotes.trim() : null,
          scheduled_time: scheduledTime || null,
          payment_method: paymentMethod,
          cash_tendered: paymentMethod === "cash" && parsedCash > 0 ? parsedCash : null,
          items: cart.map((item) => ({
            productId: item.product.id,
            variantId: item.variant.id,
            quantity: item.quantity,
            comment: item.comment.trim(),
          })),
        }),
      });

      if (res.status === 401) {
        onUnauthorized?.();
        return;
      }

      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "No se pudo cargar el pedido.");
      }

      resetPos();
      onOrderCreated();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error cargando el pedido.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={titleId}
      onClose={handleClose}
      className="m-auto w-full max-w-5xl rounded-2xl border border-navy-border bg-[#0E213B] p-0 text-[#F8FAFC] shadow-2xl"
    >
      <form onSubmit={handleSubmit} className="flex max-h-[92dvh] flex-col">
        <div className="flex items-center justify-between border-b border-navy-border px-5 py-3.5">
          <div>
            <h2 id={titleId} className="text-base font-extrabold text-[#F8FAFC]">
              Carga rápida de mostrador / WhatsApp directo
            </h2>
            <p className="text-xs text-celeste-soft">
              Entra a Pendiente WSP/MOSTRADOR ya marcado como venta concretada.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Cerrar carga rápida"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-navy-border bg-[#071426] text-[#F8FAFC] hover:border-celeste"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid flex-1 overflow-y-auto lg:grid-cols-[1.35fr,1fr] lg:overflow-hidden">
          {/* Izquierda: Botonera táctil sin fotos */}
          <div className="flex flex-col border-b border-navy-border p-4 lg:border-b-0 lg:border-r lg:overflow-y-auto">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-celeste-soft" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar plato rápido..."
                className="w-full rounded-xl border border-navy-border bg-[#071426] py-2 pl-9 pr-3 text-xs text-[#F8FAFC] placeholder:text-celeste-soft/60 focus:border-celeste focus:outline-none"
              />
            </div>

            <div className="mt-2.5 flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setCategoryFilter("all")}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                  categoryFilter === "all"
                    ? "border-celeste bg-celeste/20 text-[#F8FAFC]"
                    : "border-navy-border bg-[#071426] text-celeste-soft hover:border-celeste/50"
                }`}
              >
                Todas
              </button>
              {hasCombos && (
                <button
                  type="button"
                  onClick={() => setCategoryFilter("combos")}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                    categoryFilter === "combos"
                      ? "border-gold bg-gold/20 text-[#F8FAFC]"
                      : "border-navy-border bg-[#071426] text-celeste-soft hover:border-gold/50"
                  }`}
                >
                  Combos
                </button>
              )}
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-bold transition ${
                    categoryFilter === cat.id
                      ? "border-celeste bg-celeste/20 text-[#F8FAFC]"
                      : "border-navy-border bg-[#071426] text-celeste-soft hover:border-celeste/50"
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>

            <div className="mt-3 space-y-2">
              {availableProducts.length === 0 ? (
                <p className="rounded-xl border border-dashed border-navy-border bg-[#071426]/60 p-4 text-center text-xs text-celeste-soft">
                  No hay platos disponibles con ese filtro.
                </p>
              ) : (
                availableProducts.map((product) => (
                  <div
                    key={product.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-navy-border bg-[#071426] px-3 py-2"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-extrabold text-[#F8FAFC]">{product.name}</p>
                      <p className="text-[11px] text-celeste-soft">
                        {categoriesMap.get(product.category) ?? product.category}
                      </p>
                      {product.combo_items?.length ? (
                        <p className="mt-0.5 text-[11px] text-celeste tabular-nums">
                          Incluye: {formatComboSummary(product.combo_items, 1, products)}
                        </p>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {product.variants.map((variant) => (
                        <button
                          key={variant.id}
                          type="button"
                          onClick={() => addOne(product, variant)}
                          title={`Agregar ${product.name} (${variant.label})`}
                          className="inline-flex items-center gap-1 rounded-lg border border-celeste/35 bg-navy-elevated px-2 py-1.5 text-[11px] font-extrabold text-[#F8FAFC] transition hover:border-gold hover:bg-gold hover:text-navy-deep tabular-nums"
                        >
                          {product.variants.length > 1 && (
                            <span className="text-celeste">{getShortVariantLabel(variant)}</span>
                          )}
                          <span>{formatARS(variant.price)}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Derecha: Resumen + entrega + pago */}
          <div className="flex flex-col justify-between p-4 lg:overflow-y-auto">
            <div className="space-y-3.5">
              {/* Ítems cargados */}
              <div className="space-y-2">
                <p className="text-xs font-bold text-celeste-soft tabular-nums">
                  Ítems del pedido ({cart.reduce((s, i) => s + i.quantity, 0)})
                </p>

                <UndoBanner
                  message={
                    removedPosSnapshot
                      ? `Quitaste "${removedPosSnapshot.item.product.name}".`
                      : null
                  }
                  onUndo={restoreRemovedPosItem}
                  onDismiss={() => setRemovedPosSnapshot(null)}
                />

                {cart.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-navy-border bg-[#071426]/60 p-3 text-center text-xs text-celeste-soft">
                    Tocá cualquier plato a la izquierda para sumarlo.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {cart.map((item, idx) => (
                      <div
                        key={item.key}
                        className="rounded-xl border border-navy-border bg-[#071426] p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-[#F8FAFC]">
                              {item.product.name}{" "}
                              {item.variant.patties > 0 && (
                                <span className="text-celeste">({item.variant.label})</span>
                              )}
                            </p>
                            {item.product.combo_items?.length ? (
                              <p className="text-[11px] text-celeste-soft tabular-nums">
                                Incluye:{" "}
                                {formatComboSummary(
                                  item.product.combo_items,
                                  item.quantity,
                                  products
                                )}
                              </p>
                            ) : null}
                            <p className="text-[11px] font-bold text-gold tabular-nums">
                              {formatARS(item.variant.price * item.quantity)}
                            </p>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => toggleComment(item.key)}
                              className="rounded-md border border-navy-border bg-[#0E213B] px-2 py-1 text-[10px] font-bold text-celeste-soft hover:border-celeste hover:text-[#F8FAFC]"
                            >
                              {item.showComment || item.comment ? "Nota" : "+ Nota"}
                            </button>
                            <div className="flex items-center rounded-lg border border-navy-border bg-[#0E213B]">
                              <button
                                type="button"
                                onClick={() => updateQty(item, idx, -1)}
                                aria-label={`Restar ${item.product.name}`}
                                className="flex h-7 w-7 items-center justify-center text-celeste-soft hover:text-[#F8FAFC]"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="w-5 text-center text-xs font-bold tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateQty(item, idx, 1)}
                                aria-label={`Sumar ${item.product.name}`}
                                className="flex h-7 w-7 items-center justify-center text-celeste-soft hover:text-[#F8FAFC]"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeItemWithUndo(item, idx)}
                              aria-label={`Quitar ${item.product.name}`}
                              className="p-1 text-celeste-soft hover:text-red-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        {(item.showComment || item.comment) && (
                          <input
                            type="text"
                            maxLength={220}
                            value={item.comment}
                            onChange={(e) => updateComment(item.key, e.target.value)}
                            onKeyDown={handleFieldKeyDown}
                            placeholder="Ej: Sin cebolla, bien cocida..."
                            className="mt-2 w-full rounded-lg border border-navy-border bg-[#0E213B] px-2.5 py-1.5 text-xs text-[#F8FAFC] placeholder:text-celeste-soft/50 focus:border-celeste focus:outline-none"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Modalidad y Zonas */}
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFulfillmentType("pickup")}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      fulfillmentType === "pickup"
                        ? "border-celeste bg-celeste/15 text-[#F8FAFC]"
                        : "border-navy-border bg-[#071426] text-celeste-soft"
                    }`}
                  >
                    <Store className="h-3.5 w-3.5 text-celeste" />
                    Mostrador / Retiro
                  </button>
                  <button
                    type="button"
                    onClick={() => setFulfillmentType("delivery")}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      fulfillmentType === "delivery"
                        ? "border-celeste bg-celeste/15 text-[#F8FAFC]"
                        : "border-navy-border bg-[#071426] text-celeste-soft"
                    }`}
                  >
                    <Truck className="h-3.5 w-3.5 text-celeste" />
                    Delivery (+{formatARS(selectedZone?.price ?? settings.delivery_fee)})
                  </button>
                </div>

                {fulfillmentType === "delivery" && (
                  <div className="rounded-xl border border-navy-border bg-[#071426] p-2.5">
                    <p className="mb-1.5 text-[11px] font-bold text-celeste">Zona de envío</p>
                    <div className="grid gap-1.5 sm:grid-cols-2">
                      {zones.map((zone) => {
                        const selected = selectedZone?.id === zone.id;
                        return (
                          <button
                            key={zone.id}
                            type="button"
                            onClick={() => setSelectedZoneId(zone.id)}
                            className={`flex items-center justify-between gap-1.5 rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition ${
                              selected
                                ? "border-celeste bg-celeste/15 text-[#F8FAFC]"
                                : "border-navy-border bg-[#0E213B] text-celeste-soft hover:border-celeste/45"
                            }`}
                          >
                            <span className="min-w-0 font-bold leading-snug text-[#F8FAFC]">{zone.name}</span>
                            <span className="shrink-0 font-extrabold text-gold tabular-nums">
                              {formatARS(zone.price)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Cliente (Nombre obligatorio) */}
              <div className="grid gap-2 sm:grid-cols-2">
                <div>
                  <label htmlFor={nameId} className="mb-1 block text-[11px] font-bold text-celeste-soft">
                    Nombre del cliente <span className="text-gold">*</span>
                  </label>
                  <input
                    id={nameId}
                    type="text"
                    enterKeyHint="next"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    onKeyDown={handleFieldKeyDown}
                    placeholder="Ej: Claudio (obligatorio)"
                    className="w-full rounded-xl border border-navy-border bg-[#071426] px-3 py-2 text-xs text-[#F8FAFC] placeholder:text-celeste-soft/50 focus:border-celeste focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor={phoneId} className="mb-1 block text-[11px] font-bold text-celeste-soft">
                    WhatsApp (opcional)
                  </label>
                  <input
                    id={phoneId}
                    type="tel"
                    inputMode="tel"
                    enterKeyHint="next"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    onKeyDown={handleFieldKeyDown}
                    placeholder="342..."
                    className="w-full rounded-xl border border-navy-border bg-[#071426] px-3 py-2 text-xs text-[#F8FAFC] placeholder:text-celeste-soft/50 focus:border-celeste focus:outline-none"
                  />
                </div>
              </div>

              {fulfillmentType === "delivery" && (
                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <label htmlFor={addrId} className="mb-1 block text-[11px] font-bold text-celeste-soft">
                      Dirección de entrega <span className="text-gold">*</span>
                    </label>
                    <input
                      id={addrId}
                      type="text"
                      enterKeyHint="next"
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      onKeyDown={handleFieldKeyDown}
                      placeholder="Calle y altura"
                      className="w-full rounded-xl border border-navy-border bg-[#071426] px-3 py-2 text-xs text-[#F8FAFC] placeholder:text-celeste-soft/50 focus:border-celeste focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor={notesId} className="mb-1 block text-[11px] font-bold text-celeste-soft">
                      Referencia (opcional)
                    </label>
                    <input
                      id={notesId}
                      type="text"
                      enterKeyHint="next"
                      value={addressNotes}
                      onChange={(e) => setAddressNotes(e.target.value)}
                      onKeyDown={handleFieldKeyDown}
                      placeholder="Timbre, piso..."
                      className="w-full rounded-xl border border-navy-border bg-[#071426] px-3 py-2 text-xs text-[#F8FAFC] placeholder:text-celeste-soft/50 focus:border-celeste focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <ScheduledTimeField value={scheduledTime} onChange={setScheduledTime} fulfillment={fulfillmentType} />

              {/* Pago */}
              <div className="space-y-2">
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("cash")}
                    className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      paymentMethod === "cash"
                        ? "border-celeste bg-celeste/15 text-[#F8FAFC]"
                        : "border-navy-border bg-[#071426] text-celeste-soft"
                    }`}
                  >
                    Efectivo
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("transfer")}
                    className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                      paymentMethod === "transfer"
                        ? "border-celeste bg-celeste/15 text-[#F8FAFC]"
                        : "border-navy-border bg-[#071426] text-celeste-soft"
                    }`}
                  >
                    Transferencia
                  </button>
                </div>

                {paymentMethod === "cash" && (
                  <div>
                    <label htmlFor={cashId} className="mb-1 block text-[11px] font-bold text-celeste-soft">
                      Abona con (opcional, calcula vuelto)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        id={cashId}
                        type="text"
                        inputMode="numeric"
                        enterKeyHint="done"
                        value={cashTendered}
                        onChange={(e) => setCashTendered(e.target.value)}
                        onKeyDown={handleFieldKeyDown}
                        placeholder="Ej: 20000"
                        className="w-full rounded-xl border border-navy-border bg-[#071426] px-3 py-2 text-xs text-[#F8FAFC] placeholder:text-celeste-soft/50 focus:border-celeste focus:outline-none tabular-nums"
                      />
                      {changeAmount > 0 && (
                        <span className="shrink-0 rounded-lg border border-emerald-400/45 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-extrabold text-emerald-200 tabular-nums">
                          Vuelto: {formatARS(changeAmount)}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {errorMsg && (
                <p className="rounded-xl border border-red-400/50 bg-red-950/60 p-2.5 text-xs font-semibold text-red-100">
                  {errorMsg}
                </p>
              )}
            </div>

            <div className="mt-4 space-y-2 border-t border-navy-border pt-3">
              <div className="flex items-center justify-between text-xs text-celeste-soft tabular-nums">
                <span>Total pedido</span>
                <span className="text-lg font-extrabold text-gold">{formatARS(total)}</span>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleClose}
                  className="rounded-xl border border-navy-border bg-[#071426] px-3.5 py-2.5 text-xs font-bold text-celeste-soft hover:text-[#F8FAFC]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting || cart.length === 0 || !customerName.trim()}
                  className="flex-1 rounded-xl bg-gold px-4 py-2.5 text-xs font-extrabold text-navy-deep hover:bg-gold-hover disabled:opacity-50 tabular-nums"
                >
                  {submitting ? "Cargando..." : `Cargar pedido · ${formatARS(total)}`}
                </button>
              </div>
            </div>
          </div>
        </div>
      </form>
    </dialog>
  );
}
