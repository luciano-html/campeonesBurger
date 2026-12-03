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
  Order,
  OrderItem,
  PaymentMethod,
  Product,
  ProductVariant,
  StoreSettings,
} from "@/types/domain";

interface EditableLine extends OrderItem {
  lineKey: string;
}

interface EditOrderDialogProps {
  order: Order | null;
  products: Product[];
  categories: CategoryConfig[];
  settings: StoreSettings;
  onClose: () => void;
  onSaved: () => void;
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

export function EditOrderDialog({
  order,
  products,
  categories,
  settings,
  onClose,
  onSaved,
  onUnauthorized,
}: EditOrderDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const initializedOrderIdRef = useRef<string | null>(null);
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

  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [lines, setLines] = useState<EditableLine[]>([]);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [fulfillmentType, setFulfillmentType] = useState<FulfillmentType>("delivery");
  const [selectedZoneId, setSelectedZoneId] = useState<string>("");
  const [address, setAddress] = useState("");
  const [addressNotes, setAddressNotes] = useState("");
  const [scheduledTime, setScheduledTime] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cash");
  const [cashTendered, setCashTendered] = useState("");
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [removedLineSnapshot, setRemovedLineSnapshot] = useState<{
    line: EditableLine;
    index: number;
  } | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (!order) {
      initializedOrderIdRef.current = null;
      if (dialog.open) dialog.close();
      return;
    }

    if (initializedOrderIdRef.current !== order.id) {
      initializedOrderIdRef.current = order.id;
      setCustomerName(order.customer_name);
      setCustomerPhone(order.customer_phone);
      setFulfillmentType(order.fulfillment_type);
      const matchedZone =
        (order.delivery_zone_id && zones.find((z) => z.id === order.delivery_zone_id)) ||
        (order.delivery_zone_name &&
          zones.find(
            (z) => z.name.toLowerCase() === order.delivery_zone_name?.toLowerCase()
          )) ||
        (order.delivery_fee > 0 && zones.find((z) => z.price === order.delivery_fee)) ||
        null;
      // Sin zona fijada (pedido web "a confirmar") no se preselecciona ninguna: el envío queda como está.
      setSelectedZoneId(matchedZone ? matchedZone.id : "");
      setAddress(order.address ?? "");
      setAddressNotes(order.address_notes ?? "");
      setScheduledTime(order.scheduled_time ?? "");
      setPaymentMethod(order.payment_method);
      setCashTendered(order.cash_tendered ? String(order.cash_tendered) : "");
      setLines(
        order.items.map((it, idx) => ({
          ...it,
          lineKey: `${it.productId}__${it.variantId}__${idx}`,
        }))
      );
      setQuery("");
      setCategoryFilter("all");
      setErrorMsg(null);
      setRemovedLineSnapshot(null);
    }

    if (!dialog.open) dialog.showModal();
  }, [order, zones]);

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

  const categoriesMap = useMemo(() => {
    const map = new Map(categories.map((c) => [c.id, c.name]));
    map.set("combos", "Combos y Promos");
    return map;
  }, [categories]);

  const hasCombos = useMemo(() => products.some((p) => p.category === "combos"), [products]);

  const filteredCatalog = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (!p.is_available) return false;
      if (categoryFilter !== "all" && p.category !== categoryFilter) return false;
      if (q && !p.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, categoryFilter, query]);

  const selectedZone = useMemo(
    () => zones.find((z) => z.id === selectedZoneId) ?? null,
    [zones, selectedZoneId]
  );

  const handleAddProduct = (product: Product, variant: ProductVariant) => {
    setErrorMsg(null);
    setLines((prev) => {
      const existing = prev.find(
        (l) => l.productId === product.id && l.variantId === variant.id && !l.comment.trim()
      );
      if (existing) {
        return prev.map((l) =>
          l.lineKey === existing.lineKey
            ? { ...l, quantity: Math.min(30, l.quantity + 1) }
            : l
        );
      }
      return [
        ...prev,
        {
          lineKey: `${product.id}__${variant.id}__${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          productId: product.id,
          name: product.name,
          category: product.category,
          bread: product.bread,
          variantId: variant.id,
          variantLabel: variant.label,
          patties: variant.patties,
          unitPrice: variant.price,
          quantity: 1,
          comment: "",
          removed_ingredients: null,
          combo_items: product.combo_items ?? null,
        },
      ];
    });
  };

  const removeLineWithUndo = (line: EditableLine, index: number) => {
    setRemovedLineSnapshot({ line, index });
    setLines((prev) => prev.filter((l) => l.lineKey !== line.lineKey));
  };

  const updateLineQty = (line: EditableLine, index: number, delta: number) => {
    if (delta < 0 && line.quantity + delta <= 0) {
      removeLineWithUndo(line, index);
      return;
    }
    setLines((prev) =>
      prev.map((l) => (l.lineKey === line.lineKey ? { ...l, quantity: l.quantity + delta } : l))
    );
  };

  const restoreRemovedLine = () => {
    if (!removedLineSnapshot) return;
    const { line, index } = removedLineSnapshot;
    setLines((prev) => {
      const next = [...prev];
      const safeIndex = Math.max(0, Math.min(next.length, index));
      next.splice(safeIndex, 0, line);
      return next;
    });
    setRemovedLineSnapshot(null);
  };

  const updateLineComment = (lineKey: string, comment: string) => {
    setLines((prev) => prev.map((l) => (l.lineKey === lineKey ? { ...l, comment } : l)));
  };

  const subtotal = lines.reduce((sum, l) => sum + l.unitPrice * l.quantity, 0);
  const deliveryFee =
    fulfillmentType === "delivery"
      ? selectedZone?.price ?? (order?.fulfillment_type === "delivery" ? order.delivery_fee : 0)
      : 0;
  const total = subtotal + deliveryFee;
  const parsedCash = Number(cashTendered.replace(/\D/g, "")) || 0;
  const changeAmount = parsedCash > total ? parsedCash - total : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    if (lines.length === 0) {
      setErrorMsg("La comanda debe tener al menos un ítem.");
      return;
    }
    if (!customerName.trim()) {
      setErrorMsg("El nombre del cliente es obligatorio.");
      return;
    }
    if (fulfillmentType === "delivery" && !address.trim()) {
      setErrorMsg("Ingresá la dirección de entrega para Delivery.");
      return;
    }

    setSaving(true);
    setErrorMsg(null);

    try {
      const cleanItems: OrderItem[] = lines.map(({ lineKey: _omit, ...rest }) => {
        void _omit;
        return rest;
      });

      const res = await fetch(`/api/orders/${order.code}`, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          customer_name: customerName.trim(),
          customer_phone: customerPhone.trim(),
          fulfillment_type: fulfillmentType,
          delivery_zone_id: fulfillmentType === "delivery" ? selectedZone?.id ?? null : null,
          address: fulfillmentType === "delivery" ? address.trim() : null,
          address_notes: fulfillmentType === "delivery" ? addressNotes.trim() : null,
          scheduled_time: scheduledTime || null,
          payment_method: paymentMethod,
          cash_tendered: paymentMethod === "cash" && parsedCash > 0 ? parsedCash : null,
          items: cleanItems,
        }),
      });

      if (res.status === 401) {
        onUnauthorized?.();
        return;
      }

      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "No se pudo guardar la comanda.");
      }

      onSaved();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error guardando los cambios.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto w-full max-w-5xl rounded-2xl border border-navy-border bg-[#0E213B] p-0 text-[#F8FAFC] shadow-2xl"
    >
      {order && (
        <form onSubmit={handleSubmit} className="flex max-h-[92dvh] flex-col">
          <div className="flex items-center justify-between border-b border-navy-border px-5 py-3.5">
            <div>
              <h2 id={titleId} className="text-base font-extrabold text-[#F8FAFC]">
                Editar comanda <span className="font-mono text-gold">#{order.code}</span>
              </h2>
              <p className="text-xs text-celeste-soft">
                Modificá platos, zona de envío, dirección o medio de pago sin rehacer el pedido.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar edición de comanda"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-navy-border bg-[#071426] text-[#F8FAFC] hover:border-celeste"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid flex-1 overflow-y-auto lg:grid-cols-[1.25fr,1fr] lg:overflow-hidden">
            {/* Izquierda: Sumar platos rápido */}
            <div className="flex flex-col border-b border-navy-border p-4 lg:border-b-0 lg:border-r lg:overflow-y-auto">
              <p className="mb-2 text-xs font-bold text-celeste-soft">
                Sumar más platos a la comanda
              </p>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-celeste-soft" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar plato..."
                  className="w-full rounded-xl border border-navy-border bg-[#071426] py-2 pl-9 pr-3 text-xs text-[#F8FAFC] placeholder:text-celeste-soft/60 focus:border-celeste focus:outline-none"
                />
              </div>

              <div className="mt-2.5 flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => setCategoryFilter("all")}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                    categoryFilter === "all"
                      ? "border-celeste bg-celeste/20 text-[#F8FAFC]"
                      : "border-navy-border bg-[#071426] text-celeste-soft"
                  }`}
                >
                  Todas
                </button>
                {hasCombos && (
                  <button
                    type="button"
                    onClick={() => setCategoryFilter("combos")}
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                      categoryFilter === "combos"
                        ? "border-gold bg-gold/20 text-[#F8FAFC]"
                        : "border-navy-border bg-[#071426] text-celeste-soft"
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
                    className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                      categoryFilter === cat.id
                        ? "border-celeste bg-celeste/20 text-[#F8FAFC]"
                        : "border-navy-border bg-[#071426] text-celeste-soft"
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>

              <div className="mt-3 space-y-2">
                {filteredCatalog.map((product) => (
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
                          onClick={() => handleAddProduct(product, variant)}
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
                ))}
              </div>
            </div>

            {/* Derecha: Ítems actuales + Cliente + Entrega + Pago */}
            <div className="flex flex-col justify-between p-4 lg:overflow-y-auto">
              <div className="space-y-3.5">
                <div className="space-y-2">
                  <p className="text-xs font-bold text-celeste-soft tabular-nums">
                    Ítems en la comanda ({lines.reduce((s, l) => s + l.quantity, 0)})
                  </p>

                  <UndoBanner
                    message={
                      removedLineSnapshot
                        ? `Quitaste "${removedLineSnapshot.line.name}" de la comanda.`
                        : null
                    }
                    onUndo={restoreRemovedLine}
                    onDismiss={() => setRemovedLineSnapshot(null)}
                  />

                  <div className="space-y-2">
                    {lines.map((line, idx) => (
                      <div
                        key={line.lineKey}
                        className="rounded-xl border border-navy-border bg-[#071426] p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-[#F8FAFC]">
                              {line.name}{" "}
                              {line.patties > 0 && (
                                <span className="text-celeste">({line.variantLabel})</span>
                              )}
                            </p>
                            {line.combo_items?.length ? (
                              <p className="text-[11px] text-celeste-soft tabular-nums">
                                Incluye: {formatComboSummary(line.combo_items, line.quantity, products)}
                              </p>
                            ) : null}
                            <p className="text-[11px] font-bold text-gold tabular-nums">
                              {formatARS(line.unitPrice * line.quantity)}
                            </p>
                          </div>

                          <div className="flex items-center gap-1.5">
                            <div className="flex items-center rounded-lg border border-navy-border bg-[#0E213B]">
                              <button
                                type="button"
                                onClick={() => updateLineQty(line, idx, -1)}
                                aria-label={`Restar ${line.name}`}
                                className="flex h-7 w-7 items-center justify-center text-celeste-soft hover:text-[#F8FAFC]"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="w-5 text-center text-xs font-bold tabular-nums">
                                {line.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateLineQty(line, idx, 1)}
                                aria-label={`Sumar ${line.name}`}
                                className="flex h-7 w-7 items-center justify-center text-celeste-soft hover:text-[#F8FAFC]"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeLineWithUndo(line, idx)}
                              aria-label={`Quitar ${line.name}`}
                              className="p-1 text-celeste-soft hover:text-red-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>

                        <input
                          type="text"
                          maxLength={220}
                          value={line.comment}
                          onChange={(e) => updateLineComment(line.lineKey, e.target.value)}
                          placeholder="Comentario de cocina (opcional)..."
                          className="mt-2 w-full rounded-lg border border-navy-border bg-[#0E213B] px-2.5 py-1.5 text-xs text-[#F8FAFC] placeholder:text-celeste-soft/50 focus:border-celeste focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Modalidad y Zonas */}
                <div className="space-y-2">
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setFulfillmentType("pickup")}
                      className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold ${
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
                      className={`flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold ${
                        fulfillmentType === "delivery"
                          ? "border-celeste bg-celeste/15 text-[#F8FAFC]"
                          : "border-navy-border bg-[#071426] text-celeste-soft"
                      }`}
                    >
                      <Truck className="h-3.5 w-3.5 text-celeste" />
                      Delivery ({deliveryFee > 0 ? `+${formatARS(deliveryFee)}` : "envío a confirmar"})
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

                {/* Cliente */}
                <div className="grid gap-2 sm:grid-cols-2">
                  <div>
                    <label htmlFor={nameId} className="mb-1 block text-[11px] font-bold text-celeste-soft">
                      Nombre del cliente <span className="text-gold">*</span>
                    </label>
                    <input
                      id={nameId}
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      className="w-full rounded-xl border border-navy-border bg-[#071426] px-3 py-2 text-xs text-[#F8FAFC] focus:border-celeste focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor={phoneId} className="mb-1 block text-[11px] font-bold text-celeste-soft">
                      WhatsApp
                    </label>
                    <input
                      id={phoneId}
                      type="tel"
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      className="w-full rounded-xl border border-navy-border bg-[#071426] px-3 py-2 text-xs text-[#F8FAFC] focus:border-celeste focus:outline-none"
                    />
                  </div>
                </div>

                {fulfillmentType === "delivery" && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <div>
                      <label htmlFor={addrId} className="mb-1 block text-[11px] font-bold text-celeste-soft">
                        Dirección de envío <span className="text-gold">*</span>
                      </label>
                      <input
                        id={addrId}
                        type="text"
                        required
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder="Calle y altura"
                        className="w-full rounded-xl border border-navy-border bg-[#071426] px-3 py-2 text-xs text-[#F8FAFC] focus:border-celeste focus:outline-none"
                      />
                    </div>
                    <div>
                      <label htmlFor={notesId} className="mb-1 block text-[11px] font-bold text-celeste-soft">
                        Referencia (opcional)
                      </label>
                      <input
                        id={notesId}
                        type="text"
                        value={addressNotes}
                        onChange={(e) => setAddressNotes(e.target.value)}
                        placeholder="Timbre, portón..."
                        className="w-full rounded-xl border border-navy-border bg-[#071426] px-3 py-2 text-xs text-[#F8FAFC] focus:border-celeste focus:outline-none"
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
                      className={`rounded-xl border px-3 py-2 text-xs font-bold ${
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
                      className={`rounded-xl border px-3 py-2 text-xs font-bold ${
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
                        Abona con (opcional)
                      </label>
                      <div className="flex items-center gap-2">
                        <input
                          id={cashId}
                          type="text"
                          inputMode="numeric"
                          value={cashTendered}
                          onChange={(e) => setCashTendered(e.target.value)}
                          placeholder="Ej: 20000"
                          className="w-full rounded-xl border border-navy-border bg-[#071426] px-3 py-2 text-xs text-[#F8FAFC] focus:border-celeste focus:outline-none tabular-nums"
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
                  <span>Nuevo total comanda</span>
                  <span className="text-lg font-extrabold text-gold">{formatARS(total)}</span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl border border-navy-border bg-[#071426] px-3.5 py-2.5 text-xs font-bold text-celeste-soft hover:text-[#F8FAFC]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={saving || lines.length === 0 || !customerName.trim()}
                    className="flex-1 rounded-xl bg-gold px-4 py-2.5 text-xs font-extrabold text-navy-deep hover:bg-gold-hover disabled:opacity-50 tabular-nums"
                  >
                    {saving ? "Guardando..." : `Guardar cambios · ${formatARS(total)}`}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </form>
      )}
    </dialog>
  );
}
