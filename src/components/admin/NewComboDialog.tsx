"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { ImagePlus, Minus, Plus, Sparkles, Trash2, X } from "lucide-react";
import { UndoBanner } from "@/components/UndoBanner";
import { formatARS } from "@/lib/format";
import type { ComboComponentItem, Product } from "@/types/domain";

interface DraftComboRow {
  key: string;
  product: Product;
  variantId: string;
  variantLabel: string;
  unitPrice: number;
  patties: number;
  quantity: number;
}

interface NewComboDialogProps {
  open: boolean;
  products: Product[];
  adminPin: string;
  onClose: () => void;
  onCreated: () => void;
  onUnauthorized?: () => void;
}

export function NewComboDialog({
  open,
  products,
  adminPin,
  onClose,
  onCreated,
  onUnauthorized,
}: NewComboDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const wasOpenRef = useRef(false);
  const titleId = useId();
  const nameId = useId();
  const descId = useId();
  const fileId = useId();
  const pctId = useId();
  const fixedId = useId();

  const baseProducts = useMemo(
    () => products.filter((p) => p.category !== "combos"),
    [products]
  );

  const [selectedProdId, setSelectedProdId] = useState<string>("");
  const [selectedVarId, setSelectedVarId] = useState<string>("");
  const [addQtyInput, setAddQtyInput] = useState<string>("2");
  const [rows, setRows] = useState<DraftComboRow[]>([]);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [pricingType, setPricingType] = useState<"percent" | "fixed">("percent");
  const [discountPct, setDiscountPct] = useState("15");
  const [fixedPrice, setFixedPrice] = useState("24999");
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [removedRowSnapshot, setRemovedRowSnapshot] = useState<{
    row: DraftComboRow;
    index: number;
  } | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!wasOpenRef.current) {
        wasOpenRef.current = true;
        setErrorMsg(null);
        if (!selectedProdId && baseProducts[0]) {
          setSelectedProdId(baseProducts[0].id);
          setSelectedVarId(baseProducts[0].variants[0]?.id ?? "");
        }
      }
      if (!dialog.open) dialog.showModal();
    } else {
      wasOpenRef.current = false;
      if (dialog.open) dialog.close();
    }
  }, [open, baseProducts, selectedProdId]);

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

  const currentProd = useMemo(
    () => baseProducts.find((p) => p.id === selectedProdId) ?? baseProducts[0] ?? null,
    [baseProducts, selectedProdId]
  );

  const handleSelectProduct = (prodId: string) => {
    setSelectedProdId(prodId);
    const found = baseProducts.find((p) => p.id === prodId);
    setSelectedVarId(found?.variants[0]?.id ?? "");
  };

  const handleAddComponent = () => {
    if (!currentProd) return;
    const variant =
      currentProd.variants.find((v) => v.id === selectedVarId) ?? currentProd.variants[0];
    if (!variant) return;

    const qty = Math.max(1, Math.min(20, Math.floor(Number(addQtyInput) || 1)));
    const key = `${currentProd.id}__${variant.id}`;

    setRows((prev) => {
      const existing = prev.find((r) => r.key === key);
      if (existing) {
        return prev.map((r) =>
          r.key === key ? { ...r, quantity: Math.min(20, r.quantity + qty) } : r
        );
      }
      return [
        ...prev,
        {
          key,
          product: currentProd,
          variantId: variant.id,
          variantLabel: variant.label,
          unitPrice: variant.price,
          patties: variant.patties,
          quantity: qty,
        },
      ];
    });
    setErrorMsg(null);
  };

  const updateRowQty = (key: string, delta: number) => {
    const idx = rows.findIndex((r) => r.key === key);
    const target = idx >= 0 ? rows[idx] : null;
    if (target && target.quantity + delta <= 0) {
      setRemovedRowSnapshot({ row: target, index: idx });
      setRows((prev) => prev.filter((r) => r.key !== key));
      return;
    }
    setRows((prev) =>
      prev
        .map((r) => (r.key === key ? { ...r, quantity: r.quantity + delta } : r))
        .filter((r) => r.quantity > 0)
    );
  };

  const regularTotal = useMemo(
    () => rows.reduce((sum, r) => sum + r.unitPrice * r.quantity, 0),
    [rows]
  );

  const totalPatties = useMemo(
    () => rows.reduce((sum, r) => sum + r.patties * r.quantity, 0),
    [rows]
  );

  const autoSummary = useMemo(
    () =>
      rows
        .map(
          (r) =>
            `${r.quantity}x ${r.product.name}${r.patties > 0 ? ` (${r.variantLabel})` : ""}`
        )
        .join(" + "),
    [rows]
  );

  const finalPrice = useMemo(() => {
    if (pricingType === "percent") {
      const pct = Math.max(0, Math.min(90, Number(discountPct) || 0));
      return Math.round(regularTotal * (1 - pct / 100));
    }
    return Math.max(0, Math.round(Number(fixedPrice) || 0));
  }, [pricingType, discountPct, fixedPrice, regularTotal]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setErrorMsg("La imagen no puede superar los 5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setImageDataUrl(reader.result);
        setErrorMsg(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const resetForm = () => {
    setRows([]);
    setAddQtyInput("2");
    setName("");
    setDescription("");
    setPricingType("percent");
    setDiscountPct("15");
    setFixedPrice("24999");
    setImageDataUrl(null);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rows.length === 0) {
      setErrorMsg("Agregá al menos un producto para armar el combo.");
      return;
    }
    if (finalPrice <= 0) {
      setErrorMsg("El precio final del combo debe ser mayor a 0.");
      return;
    }

    const comboName = name.trim() || autoSummary.slice(0, 75);
    const comboDesc = description.trim() || `Incluye: ${autoSummary}.`;
    const fallbackImage = rows[0]?.product.image_url ?? null;

    const comboItems: ComboComponentItem[] = rows.map((r) => ({
      productId: r.product.id,
      name: r.product.name,
      category: r.product.category,
      bread: r.product.bread,
      variantId: r.variantId,
      variantLabel: r.variantLabel,
      patties: r.patties,
      quantity: r.quantity,
    }));

    setSaving(true);
    setErrorMsg(null);

    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-pin": adminPin,
        },
        body: JSON.stringify({
          name: comboName,
          category: "combos",
          bread: null,
          description: comboDesc,
          imageDataUrl: imageDataUrl || fallbackImage,
          combo_items: comboItems,
          variants: [
            {
              id: "combo",
              label: "Promo",
              patties: totalPatties,
              price: finalPrice,
              compareAtPrice: regularTotal > finalPrice ? regularTotal : null,
            },
          ],
        }),
      });

      if (res.status === 401) {
        onUnauthorized?.();
        return;
      }

      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "No se pudo crear el combo.");
      }

      resetForm();
      onCreated();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error creando el combo.");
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
      className="m-auto w-full max-w-xl rounded-2xl border border-navy-border bg-[#0E213B] p-0 text-[#F8FAFC] shadow-2xl"
    >
      <form onSubmit={handleSubmit} className="flex max-h-[90dvh] flex-col">
        <div className="flex items-center justify-between border-b border-navy-border px-5 py-4">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-gold" />
            <h2 id={titleId} className="text-base font-extrabold text-[#F8FAFC]">
              Crear combo / promo destacada
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar crear combo"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-navy-border bg-[#071426] text-[#F8FAFC] hover:border-celeste"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4">
          {/* Selector de productos que integran el combo */}
          <div className="rounded-xl border border-navy-border bg-[#071426] p-3.5">
            <p className="mb-2 text-xs font-bold text-celeste-soft">
              1. Elegí qué productos componen el combo
            </p>
            <div className="grid gap-2 sm:grid-cols-[1fr,130px,76px,auto]">
              <select
                aria-label="Producto para el combo"
                value={currentProd?.id ?? ""}
                onChange={(e) => handleSelectProduct(e.target.value)}
                className="rounded-xl border border-navy-border bg-[#0E213B] px-3 py-2 text-xs font-bold text-[#F8FAFC] focus:border-celeste focus:outline-none"
              >
                {baseProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Tamaño o variante"
                value={selectedVarId}
                onChange={(e) => setSelectedVarId(e.target.value)}
                disabled={!currentProd || currentProd.variants.length <= 1}
                className="rounded-xl border border-navy-border bg-[#0E213B] px-2.5 py-2 text-xs font-bold text-[#F8FAFC] focus:border-celeste focus:outline-none disabled:opacity-60"
              >
                {(currentProd?.variants ?? []).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.label} ({formatARS(v.price)})
                  </option>
                ))}
              </select>

              <input
                type="number"
                aria-label="Cantidad"
                min={1}
                max={20}
                value={addQtyInput}
                onChange={(e) => setAddQtyInput(e.target.value)}
                className="rounded-xl border border-navy-border bg-[#0E213B] px-2.5 py-2 text-center font-mono text-xs font-bold text-[#F8FAFC] focus:border-celeste focus:outline-none tabular-nums"
              />

              <button
                type="button"
                onClick={handleAddComponent}
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-navy-elevated px-3 py-2 text-xs font-extrabold text-[#F8FAFC] ring-1 ring-celeste/40 hover:bg-gold hover:text-navy-deep hover:ring-gold"
              >
                <Plus className="h-3.5 w-3.5" />
                Sumar
              </button>
            </div>

            <div className="mt-3">
              <UndoBanner
                message={
                  removedRowSnapshot
                    ? `Quitaste "${removedRowSnapshot.row.product.name}" del combo.`
                    : null
                }
                onUndo={() => {
                  if (removedRowSnapshot) {
                    setRows((prev) => {
                      const next = [...prev];
                      next.splice(
                        Math.min(next.length, removedRowSnapshot.index),
                        0,
                        removedRowSnapshot.row
                      );
                      return next;
                    });
                    setRemovedRowSnapshot(null);
                  }
                }}
                onDismiss={() => setRemovedRowSnapshot(null)}
              />
            </div>

            {rows.length > 0 && (
              <div className="mt-3 space-y-1.5 border-t border-navy-border pt-3">
                {rows.map((row) => (
                  <div
                    key={row.key}
                    className="flex items-center justify-between gap-2 rounded-lg border border-navy-border bg-[#0E213B] px-3 py-2 text-xs"
                  >
                    <span className="font-bold text-[#F8FAFC]">
                      {row.quantity}x {row.product.name}{" "}
                      {row.patties > 0 && (
                        <span className="text-celeste">({row.variantLabel})</span>
                      )}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-celeste-soft tabular-nums">
                        {formatARS(row.unitPrice * row.quantity)}
                      </span>
                      <div className="flex items-center rounded-md border border-navy-border bg-[#071426]">
                        <button
                          type="button"
                          onClick={() => updateRowQty(row.key, -1)}
                          aria-label="Restar"
                          className="flex h-6 w-6 items-center justify-center text-celeste-soft hover:text-[#F8FAFC]"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => updateRowQty(row.key, 1)}
                          aria-label="Sumar"
                          className="flex h-6 w-6 items-center justify-center text-celeste-soft hover:text-[#F8FAFC]"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateRowQty(row.key, -row.quantity)}
                        aria-label="Quitar del combo"
                        className="text-celeste-soft hover:text-red-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
                <div className="flex justify-between pt-1 text-xs font-bold text-celeste-soft tabular-nums">
                  <span>Suma de lista sin descuento</span>
                  <span className="text-[#F8FAFC]">{formatARS(regularTotal)}</span>
                </div>
              </div>
            )}
          </div>

          {/* Precio por porcentaje o fijo */}
          <div className="space-y-2.5 rounded-xl border border-navy-border bg-[#071426] p-3.5">
            <p className="text-xs font-bold text-celeste-soft">
              2. Definí el precio promocional
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setPricingType("percent")}
                className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                  pricingType === "percent"
                    ? "border-celeste bg-celeste/15 text-[#F8FAFC]"
                    : "border-navy-border bg-[#0E213B] text-celeste-soft"
                }`}
              >
                Calcular por % OFF
              </button>
              <button
                type="button"
                onClick={() => setPricingType("fixed")}
                className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                  pricingType === "fixed"
                    ? "border-celeste bg-celeste/15 text-[#F8FAFC]"
                    : "border-navy-border bg-[#0E213B] text-celeste-soft"
                }`}
              >
                Precio fijo manual
              </button>
            </div>

            {pricingType === "percent" ? (
              <div className="flex items-center justify-between gap-3">
                <div className="flex-1">
                  <label htmlFor={pctId} className="mb-1 block text-[11px] font-bold text-celeste-soft">
                    Porcentaje de descuento (%)
                  </label>
                  <input
                    id={pctId}
                    type="number"
                    min={0}
                    max={90}
                    step={1}
                    value={discountPct}
                    onChange={(e) => setDiscountPct(e.target.value)}
                    className="w-full rounded-xl border border-navy-border bg-[#0E213B] px-3 py-2 font-mono text-sm font-bold text-[#F8FAFC] focus:border-celeste focus:outline-none tabular-nums"
                  />
                </div>
                <div className="text-right tabular-nums">
                  <span className="block text-[11px] text-celeste-soft">Precio final combo</span>
                  <span className="text-xl font-extrabold text-gold">{formatARS(finalPrice)}</span>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-3">
                <div className="flex-1">
                  <label htmlFor={fixedId} className="mb-1 block text-[11px] font-bold text-celeste-soft">
                    Precio fijo del combo (ARS)
                  </label>
                  <input
                    id={fixedId}
                    type="number"
                    min={0}
                    step={100}
                    value={fixedPrice}
                    onChange={(e) => setFixedPrice(e.target.value)}
                    className="w-full rounded-xl border border-navy-border bg-[#0E213B] px-3 py-2 font-mono text-sm font-bold text-gold focus:border-celeste focus:outline-none tabular-nums"
                  />
                </div>
                {regularTotal > finalPrice && finalPrice > 0 && (
                  <div className="text-right tabular-nums">
                    <span className="block text-[11px] text-emerald-300">Ahorro cliente</span>
                    <span className="text-sm font-extrabold text-emerald-300">
                      {formatARS(regularTotal - finalPrice)}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Nombre y descripción */}
          <div className="space-y-3">
            <div>
              <label htmlFor={nameId} className="mb-1 block text-xs font-bold text-celeste-soft">
                Nombre del combo en tienda (aparecerá primero)
              </label>
              <input
                id={nameId}
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={autoSummary ? `Ej: Promo ${autoSummary}` : "Ej: 2 Enzo Dobles"}
                className="w-full rounded-xl border border-navy-border bg-[#071426] px-3 py-2 text-sm text-[#F8FAFC] placeholder:text-celeste-soft/50 focus:border-celeste focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor={descId} className="mb-1 block text-xs font-bold text-celeste-soft">
                Descripción (si lo dejás vacío se genera sola con los platos elegidos)
              </label>
              <textarea
                id={descId}
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={autoSummary ? `Incluye: ${autoSummary}.` : "Detalle de la promo..."}
                className="w-full resize-none rounded-xl border border-navy-border bg-[#071426] px-3 py-2 text-sm text-[#F8FAFC] placeholder:text-celeste-soft/50 focus:border-celeste focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor={fileId}
              className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-celeste/45 bg-[#071426]/60 p-3.5 text-center transition hover:border-celeste"
            >
              {imageDataUrl ? (
                <img
                  src={imageDataUrl}
                  alt="Vista previa del combo"
                  className="h-24 w-24 rounded-xl object-cover"
                />
              ) : (
                <ImagePlus className="h-5 w-5 text-celeste" />
              )}
              <span className="text-xs font-bold text-[#F8FAFC]">
                {imageDataUrl
                  ? "Cambiar foto personalizada"
                  : "Subir foto del combo (opcional — usa la foto del primer plato)"}
              </span>
              <input
                id={fileId}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleFileChange}
                className="sr-only"
              />
            </label>
          </div>

          {errorMsg && (
            <p className="rounded-xl border border-red-400/50 bg-red-950/60 p-3 text-xs font-semibold text-red-100">
              {errorMsg}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-navy-border px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-navy-border bg-[#071426] px-4 py-2.5 text-xs font-bold text-celeste-soft hover:text-[#F8FAFC]"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving || rows.length === 0}
            className="rounded-xl bg-gold px-4 py-2.5 text-xs font-extrabold text-navy-deep hover:bg-gold-hover disabled:opacity-50 tabular-nums"
          >
            {saving
              ? "Publicando..."
              : `Publicar combo · ${formatARS(finalPrice)}`}
          </button>
        </div>
      </form>
    </dialog>
  );
}
