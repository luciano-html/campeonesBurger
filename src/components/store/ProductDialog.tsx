"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, Minus, Plus, Undo2, X } from "lucide-react";
import {
  doesProductIncludeFries,
  getCustomerChipLabel,
  getEffectiveProductModules,
} from "@/lib/burger-modules";
import { hasDistinctComboDescription, resolveComboComponents } from "@/lib/combos";
import { formatARS } from "@/lib/format";
import type { CategoryConfig, Product, ProductVariant } from "@/types/domain";

interface ProductDialogProps {
  product: Product | null;
  allProducts: Product[];
  categories: CategoryConfig[];
  friesProducts: Product[];
  comboPapasDiscountPct: number;
  onClose: () => void;
  onAddToCart: (item: {
    product: Product;
    variant: ProductVariant;
    quantity: number;
    comment: string;
    removedIngredients?: string[];
  }) => void;
}

export function ProductDialog({
  product,
  allProducts,
  categories,
  friesProducts,
  comboPapasDiscountPct,
  onClose,
  onAddToCart,
}: ProductDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const initializedProductIdRef = useRef<string | null>(null);
  const titleId = useId();
  const commentId = useId();

  const [selectedVariantId, setSelectedVariantId] = useState<string>("");
  const [selectedFriesId, setSelectedFriesId] = useState<string | null>(null);
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [comment, setComment] = useState("");

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (!product) {
      initializedProductIdRef.current = null;
      if (dialog.open) dialog.close();
      return;
    }

    if (initializedProductIdRef.current !== product.id) {
      initializedProductIdRef.current = product.id;
      setSelectedVariantId(product.variants[0]?.id ?? "");
      setSelectedFriesId(null);
      setRemovedIds([]);
      setQuantity(1);
      setComment("");
    }

    if (!dialog.open) {
      dialog.showModal();
    }
  }, [product]);

  // Fallback obligatorio (modern-web-guidance: light-dismiss-a-dialog) para navegadores sin `closedBy`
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

  const activeVariant =
    product?.variants.find((v) => v.id === selectedVariantId) ?? product?.variants[0] ?? null;

  const includesFries = useMemo(
    () => doesProductIncludeFries(product, categories),
    [product, categories]
  );

  const removableModules = useMemo(
    () =>
      getEffectiveProductModules(product, categories).filter(
        (m) => m.removableByCustomer !== false
      ),
    [product, categories]
  );

  const canOfferComboFries = Boolean(
    product &&
      product.category !== "papas" &&
      product.category !== "combos" &&
      friesProducts.length > 0
  );

  const selectedFriesProduct = canOfferComboFries
    ? friesProducts.find((f) => f.id === selectedFriesId) ?? null
    : null;

  const getComboFriesPrice = (fries: Product) => {
    const base = fries.variants[0]?.price ?? 0;
    return Math.round(base * (1 - comboPapasDiscountPct / 100));
  };

  const selectedFriesPrice = selectedFriesProduct
    ? getComboFriesPrice(selectedFriesProduct)
    : 0;

  const comboComponents = product?.combo_items?.length
    ? resolveComboComponents(product.combo_items, allProducts)
    : [];
  const showDistinctDesc = product
    ? !comboComponents.length ||
      hasDistinctComboDescription(product.description, product.combo_items, allProducts)
    : false;

  const lineTotal = activeVariant ? (activeVariant.price + selectedFriesPrice) * quantity : 0;

  const toggleModuleRemoved = (modId: string) => {
    setRemovedIds((prev) =>
      prev.includes(modId) ? prev.filter((id) => id !== modId) : [...prev, modId]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!product || !activeVariant) return;

    const removedNames = removableModules
      .filter((m) => removedIds.includes(m.id))
      .map((m) => getCustomerChipLabel(m));

    onAddToCart({
      product,
      variant: activeVariant,
      quantity,
      comment: comment.trim(),
      removedIngredients: removedNames,
    });

    if (selectedFriesProduct) {
      const basePrice = selectedFriesProduct.variants[0]?.price ?? 0;
      const comboPrice = getComboFriesPrice(selectedFriesProduct);
      onAddToCart({
        product: selectedFriesProduct,
        variant: {
          id: "combo-papas",
          label: comboPapasDiscountPct > 0 ? `Combo -${comboPapasDiscountPct}%` : "Combo",
          patties: 0,
          price: comboPrice,
          compareAtPrice: comboPapasDiscountPct > 0 ? basePrice : null,
        },
        quantity,
        comment: "",
      });
    }

    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto mb-0 w-full max-w-lg rounded-t-3xl border border-navy-border bg-navy-surface p-0 text-[#F8FAFC] shadow-2xl sm:mb-auto sm:rounded-2xl"
    >
      {product && activeVariant && (
        <form onSubmit={handleSubmit} className="flex max-h-[90dvh] flex-col">
          <div className="relative h-52 w-full shrink-0 overflow-hidden bg-[#030914] sm:h-60">
            <img
              src={product.image_url}
              alt={product.name}
              className="h-full w-full object-cover object-center"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-navy-surface to-transparent" />
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar detalle"
              className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-navy-deep/85 text-[#F8FAFC] transition hover:bg-navy-elevated"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="flex-1 space-y-5 overflow-y-auto px-5 pb-4 pt-3">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                  id={titleId}
                  className="font-display text-3xl font-extrabold uppercase tracking-tight text-[#F8FAFC]"
                >
                  {product.name}
                </h2>
                <div className="flex flex-wrap items-center gap-1.5">
                  {product.bread && (
                    <span className="rounded-md border border-celeste/35 bg-celeste/10 px-2.5 py-0.5 text-xs font-semibold text-celeste">
                      {product.bread}
                    </span>
                  )}
                  {includesFries && (
                    <span className="rounded-md border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-bold text-emerald-200">
                      Incluye porción de papas
                    </span>
                  )}
                </div>
              </div>
              {showDistinctDesc && (
                <p className="mt-2 text-sm leading-relaxed text-celeste-soft">
                  {product.description}
                </p>
              )}
            </div>

            {comboComponents.length > 0 && (
              <div className="rounded-xl border border-celeste/35 bg-navy-deep/80 p-3.5">
                <p className="text-xs font-bold text-celeste">
                  Qué incluye esta promo{quantity > 1 ? ` (llevando ${quantity})` : ""}
                </p>
                <ul className="mt-2 space-y-2.5">
                  {comboComponents.map((sub, idx) => {
                    const totalUnits = sub.quantity * quantity;
                    return (
                      <li
                        key={`${sub.productId}-${sub.variantId}-${idx}`}
                        className="border-t border-navy-border/70 pt-2 first:border-t-0 first:pt-0"
                      >
                        <p className="text-xs font-bold text-[#F8FAFC] tabular-nums">
                          <span className="font-extrabold text-gold">{totalUnits}x</span> {sub.name}
                          {sub.patties > 0 && (
                            <span className="font-semibold text-celeste">
                              {" "}
                              ({sub.variantLabel} ·{" "}
                              {sub.patties === 1 ? "1 medallón" : `${sub.patties} medallones`}
                              {totalUnits > 1 ? " c/u" : ""})
                            </span>
                          )}
                          {sub.bread && (
                            <span className="font-normal text-celeste-soft"> · {sub.bread}</span>
                          )}
                          {sub.patties > 0 && (
                            <span className="ml-1.5 rounded border border-emerald-400/35 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                              Incluye papas
                            </span>
                          )}
                        </p>
                        {sub.description && (
                          <p className="mt-0.5 text-xs leading-relaxed text-celeste-soft">
                            {sub.description}
                          </p>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {product.variants.length > 1 ? (
              <fieldset className="space-y-2.5">
                <legend className="text-sm font-bold text-[#F8FAFC]">
                  Elegí cuántos medallones
                </legend>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {product.variants.map((variant) => {
                    const selected = variant.id === activeVariant.id;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        onClick={() => setSelectedVariantId(variant.id)}
                        className={`flex flex-col items-start rounded-xl border p-3 text-left transition ${
                          selected
                            ? "border-celeste bg-celeste/15 text-[#F8FAFC]"
                            : "border-navy-border bg-navy-elevated/60 text-celeste-soft hover:border-celeste/45"
                        }`}
                      >
                        <span className="font-display text-lg font-bold uppercase leading-none text-[#F8FAFC]">
                          {variant.label}
                        </span>
                        <span className="mt-1 text-[11px] text-celeste-soft tabular-nums">
                          {variant.patties === 1 ? "1 medallón" : `${variant.patties} medallones`}
                        </span>
                        <span className="mt-2 text-sm font-extrabold text-gold tabular-nums">
                          {formatARS(variant.price)}
                        </span>
                        {variant.compareAtPrice && variant.compareAtPrice > variant.price && (
                          <span className="text-[11px] text-celeste-soft/75 line-through tabular-nums">
                            {formatARS(variant.compareAtPrice)}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            ) : (
              <div className="flex items-center justify-between rounded-xl border border-navy-border bg-navy-elevated/60 px-4 py-3">
                <div>
                  <span className="text-sm font-bold text-[#F8FAFC]">
                    {comboComponents.length > 0
                      ? activeVariant.label === "Promo"
                        ? "Precio promocional"
                        : `Precio promocional · ${activeVariant.label}`
                      : activeVariant.label}
                  </span>
                  {activeVariant.patties > 0 && (
                    <span className="ml-2 text-xs text-celeste-soft tabular-nums">
                      ({activeVariant.patties === 1 ? "1 medallón" : `${activeVariant.patties} medallones`})
                    </span>
                  )}
                </div>
                <div className="flex items-baseline gap-2">
                  {activeVariant.compareAtPrice && activeVariant.compareAtPrice > activeVariant.price && (
                    <span className="text-xs text-celeste-soft/75 line-through tabular-nums">
                      {formatARS(activeVariant.compareAtPrice)}
                    </span>
                  )}
                  <span className="text-base font-extrabold text-gold tabular-nums">
                    {formatARS(activeVariant.price)}
                  </span>
                </div>
              </div>
            )}

            {/* Ingredientes modulares de la burger (tocá para quitar en 1 clic) */}
            {removableModules.length > 0 && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-[#F8FAFC]">
                    Ingredientes de esta burger{" "}
                    <span className="text-xs font-normal text-celeste-soft">
                      (tocá para quitar)
                    </span>
                  </p>
                  {removedIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setRemovedIds([])}
                      className="inline-flex items-center gap-1 rounded-lg border border-gold/45 bg-gold/10 px-2 py-1 text-[11px] font-bold text-gold transition hover:bg-gold/20"
                    >
                      <Undo2 className="h-3 w-3" />
                      Deshacer quitas
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {removableModules.map((m) => {
                    const isRemoved = removedIds.includes(m.id);
                    const label = getCustomerChipLabel(m);
                    return (
                      <button
                        key={m.id}
                        type="button"
                        aria-pressed={!isRemoved}
                        onClick={() => toggleModuleRemoved(m.id)}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                          isRemoved
                            ? "border-amber-400/55 bg-amber-500/15 text-amber-200"
                            : "border-celeste/45 bg-celeste/15 text-[#F8FAFC] hover:border-celeste"
                        }`}
                      >
                        {isRemoved ? (
                          <>
                            <X className="h-3.5 w-3.5 text-amber-300" />
                            <span>Sin {label.toLowerCase()}</span>
                          </>
                        ) : (
                          <>
                            <Check className="h-3.5 w-3.5 text-celeste" />
                            <span>{label}</span>
                          </>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Armado de Combo con otra Bandeja de Papas extra en 1 clic */}
            {canOfferComboFries && (
              <fieldset className="space-y-2 rounded-xl border border-navy-border bg-navy-deep/65 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <legend className="text-sm font-bold text-[#F8FAFC]">
                    ¿Sumás otra bandeja de papas aparte?
                    {comboPapasDiscountPct > 0 ? (
                      <span className="ml-2 rounded-md border border-gold/40 bg-gold/15 px-2 py-0.5 text-[11px] font-extrabold text-gold">
                        -{comboPapasDiscountPct}% OFF
                      </span>
                    ) : null}
                  </legend>
                </div>
                <p className="text-xs leading-relaxed text-celeste-soft">
                  {includesFries
                    ? "Tu burger ya viene con su porción de papas. Esta opción agrega otra bandeja extra al pedido."
                    : "Sumá una bandeja de papas a precio promocional."}
                </p>

                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedFriesId(null)}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2.5 text-left text-xs font-bold transition ${
                      selectedFriesId === null
                        ? "border-celeste bg-celeste/15 text-[#F8FAFC]"
                        : "border-navy-border bg-navy-elevated/50 text-celeste-soft hover:border-celeste/45"
                    }`}
                  >
                    <span>
                      {includesFries ? "Con las papas que ya trae" : "Sin bandeja extra"}
                    </span>
                    {selectedFriesId === null && <Check className="h-3.5 w-3.5 text-celeste" />}
                  </button>

                  {friesProducts.map((fries) => {
                    const basePrice = fries.variants[0]?.price ?? 0;
                    const comboPrice = getComboFriesPrice(fries);
                    const isSelected = selectedFriesId === fries.id;

                    return (
                      <button
                        key={fries.id}
                        type="button"
                        onClick={() => setSelectedFriesId(isSelected ? null : fries.id)}
                        className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left text-xs transition ${
                          isSelected
                            ? "border-celeste bg-celeste/15 text-[#F8FAFC]"
                            : "border-navy-border bg-navy-elevated/50 text-celeste-soft hover:border-celeste/45"
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="block font-bold leading-snug text-[#F8FAFC]">
                            + {fries.name}
                          </span>
                          <span className="block text-[11px] font-normal text-celeste-soft">
                            Otra bandeja aparte
                          </span>
                        </div>
                        <span className="shrink-0 text-right tabular-nums">
                          {comboPapasDiscountPct > 0 && basePrice > comboPrice && (
                            <span className="mr-1.5 text-[11px] text-celeste-soft/75 line-through">
                              {formatARS(basePrice)}
                            </span>
                          )}
                          <span className="font-extrabold text-gold">{formatARS(comboPrice)}</span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}

            <div className="space-y-1.5">
              <label htmlFor={commentId} className="block text-sm font-bold text-[#F8FAFC]">
                Comentarios adicionales (opcional)
              </label>
              <textarea
                id={commentId}
                rows={2}
                maxLength={220}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={
                  comboComponents.length > 0
                    ? "Ej: Una sin cebolla, las dos bien cocidas, poco ketchup..."
                    : "Ej: Bien cocida, poco ketchup, cortar al medio..."
                }
                className="w-full resize-none rounded-xl border border-navy-border bg-navy-deep/80 px-3.5 py-2.5 text-sm text-[#F8FAFC] placeholder:text-celeste-soft/60 focus:border-celeste focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-3 border-t border-navy-border bg-navy-deep/90 px-5 py-4">
            <div className="flex items-center rounded-xl border border-navy-border bg-navy-surface">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Restar unidad"
                className="flex h-11 w-10 items-center justify-center text-[#F8FAFC] transition hover:text-gold"
              >
                <Minus className="h-4 w-4" />
              </button>
              <span className="w-8 text-center text-sm font-bold tabular-nums">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                aria-label="Sumar unidad"
                className="flex h-11 w-10 items-center justify-center text-[#F8FAFC] transition hover:text-gold"
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>

            <button
              type="submit"
              className="flex-1 rounded-xl bg-gold px-4 py-3 text-center text-sm font-extrabold text-navy-deep transition hover:bg-gold-hover active:scale-[0.99] tabular-nums"
            >
              Agregar al pedido · {formatARS(lineTotal)}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
