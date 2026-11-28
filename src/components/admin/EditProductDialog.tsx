"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { ImagePlus, Minus, Package, Plus, Trash2, X } from "lucide-react";
import { formatARS } from "@/lib/format";
import { getEffectiveTraysPerUnit, STANDARD_BREAD_OPTIONS } from "@/lib/supplies";
import type {
  CategoryConfig,
  ComboComponentItem,
  Product,
  ProductSupplyItem,
  ProductVariant,
} from "@/types/domain";

interface DraftVariant {
  id: string;
  label: string;
  pattiesInput: string;
  priceInput: string;
  compareAtInput: string;
}

interface DraftSupplyItem {
  name: string;
  quantityInput: string;
}

interface EditProductDialogProps {
  product: Product | null;
  allProducts: Product[];
  categories: CategoryConfig[];
  adminPin: string;
  onClose: () => void;
  onSaved: () => void;
  onUnauthorized?: () => void;
}

export function EditProductDialog({
  product,
  allProducts,
  categories,
  adminPin,
  onClose,
  onSaved,
  onUnauthorized,
}: EditProductDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const initializedProductIdRef = useRef<string | null>(null);
  const titleId = useId();
  const nameId = useId();
  const catId = useId();
  const breadId = useId();
  const descId = useId();
  const fileId = useId();

  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [bread, setBread] = useState("");
  const [traysPerUnit, setTraysPerUnit] = useState(0);
  const [extraSupplies, setExtraSupplies] = useState<DraftSupplyItem[]>([]);
  const [variants, setVariants] = useState<DraftVariant[]>([]);
  const [comboItems, setComboItems] = useState<ComboComponentItem[]>([]);
  const [newComboProdId, setNewComboProdId] = useState("");
  const [newComboVarId, setNewComboVarId] = useState("");
  const [newImageDataUrl, setNewImageDataUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const baseProducts = useMemo(
    () => allProducts.filter((p) => p.category !== "combos"),
    [allProducts]
  );

  // Inicializa solo al abrir o cambiar de producto (nunca durante el polling de fondo)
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
      setName(product.name);
      setCategory(product.category);
      setDescription(product.description);
      setBread(product.bread ?? "");
      setTraysPerUnit(getEffectiveTraysPerUnit(product));
      setExtraSupplies(
        Array.isArray(product.extra_supplies)
          ? product.extra_supplies.map((e) => ({
              name: e.name,
              quantityInput: String(e.quantity),
            }))
          : []
      );
      setVariants(
        product.variants.map((v) => ({
          id: v.id,
          label: v.label,
          pattiesInput: String(v.patties),
          priceInput: String(v.price),
          compareAtInput: v.compareAtPrice ? String(v.compareAtPrice) : "",
        }))
      );
      setComboItems(
        Array.isArray(product.combo_items)
          ? product.combo_items.map((ci) => ({ ...ci }))
          : []
      );
      setNewImageDataUrl(null);
      setErrorMsg(null);
    }

    if (!dialog.open) dialog.showModal();
  }, [product]);

  useEffect(() => {
    if (!newComboProdId && baseProducts[0]) {
      setNewComboProdId(baseProducts[0].id);
      setNewComboVarId(baseProducts[0].variants[0]?.id ?? "");
    }
  }, [newComboProdId, baseProducts]);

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

  const isCombo = product?.category === "combos";
  const selectedComboBase = useMemo(
    () => baseProducts.find((p) => p.id === newComboProdId) ?? baseProducts[0] ?? null,
    [baseProducts, newComboProdId]
  );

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
        setNewImageDataUrl(reader.result);
        setErrorMsg(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleVariantChange = (
    idx: number,
    field: "label" | "pattiesInput" | "priceInput" | "compareAtInput",
    value: string
  ) => {
    setVariants((prev) =>
      prev.map((v, i) => (i === idx ? { ...v, [field]: value } : v))
    );
  };

  const handleAddVariant = () => {
    setVariants((prev) => [
      ...prev,
      {
        id: `var-${Date.now().toString().slice(-4)}`,
        label: "Nueva variante",
        pattiesInput: "1",
        priceInput: prev[prev.length - 1]?.priceInput || "12000",
        compareAtInput: "",
      },
    ]);
  };

  const handleRemoveVariant = (idx: number) => {
    if (variants.length <= 1) return;
    setVariants((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleAddExtraSupply = () => {
    setExtraSupplies((prev) => [...prev, { name: "", quantityInput: "1" }]);
  };

  const handleUpdateExtraSupply = (
    idx: number,
    field: "name" | "quantityInput",
    value: string
  ) => {
    setExtraSupplies((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, [field]: value } : item))
    );
  };

  const handleRemoveExtraSupply = (idx: number) => {
    setExtraSupplies((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleAddComboComponent = () => {
    if (!selectedComboBase) return;
    const variant =
      selectedComboBase.variants.find((v) => v.id === newComboVarId) ??
      selectedComboBase.variants[0];
    if (!variant) return;

    setComboItems((prev) => {
      const existingIdx = prev.findIndex(
        (ci) => ci.productId === selectedComboBase.id && ci.variantId === variant.id
      );
      if (existingIdx !== -1) {
        return prev.map((ci, i) =>
          i === existingIdx ? { ...ci, quantity: Math.min(20, ci.quantity + 1) } : ci
        );
      }
      return [
        ...prev,
        {
          productId: selectedComboBase.id,
          name: selectedComboBase.name,
          category: selectedComboBase.category,
          bread: selectedComboBase.bread,
          variantId: variant.id,
          variantLabel: variant.label,
          patties: variant.patties,
          quantity: 1,
        },
      ];
    });
  };

  const handleComboItemQty = (idx: number, delta: number) => {
    setComboItems((prev) =>
      prev
        .map((ci, i) => (i === idx ? { ...ci, quantity: ci.quantity + delta } : ci))
        .filter((ci) => ci.quantity > 0)
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product) return;

    const validVariants: ProductVariant[] = variants
      .map((v) => {
        const parsedCompare = Number(v.compareAtInput) || 0;
        return {
          id: v.id,
          label: v.label.trim(),
          patties: Math.max(0, Math.min(20, Math.floor(Number(v.pattiesInput) || 0))),
          price: Math.max(0, Math.round(Number(v.priceInput) || 0)),
          compareAtPrice: parsedCompare > 0 ? Math.round(parsedCompare) : null,
        };
      })
      .filter((v) => v.price > 0 && v.label.length > 0);

    if (validVariants.length === 0) {
      setErrorMsg("Dejá al menos una variante con nombre y precio mayor a 0.");
      return;
    }

    if (isCombo && comboItems.length === 0) {
      setErrorMsg("El combo debe incluir al menos un producto para contabilizar insumos.");
      return;
    }

    setSaving(true);
    setErrorMsg(null);

    try {
      const cleanExtras: ProductSupplyItem[] = extraSupplies
        .map((eItem) => ({
          name: eItem.name.trim(),
          quantity: Math.max(0, Math.min(50, Math.floor(Number(eItem.quantityInput) || 0))),
        }))
        .filter((eItem) => eItem.name.length > 0 && eItem.quantity > 0);

      const res = await fetch(`/api/products/${product.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-admin-pin": adminPin,
        },
        body: JSON.stringify({
          name: name.trim(),
          category: isCombo ? "combos" : category,
          description: description.trim(),
          bread: isCombo ? null : bread.trim() || null,
          trays_per_unit: traysPerUnit,
          extra_supplies: cleanExtras,
          variants: validVariants,
          ...(isCombo ? { combo_items: comboItems } : {}),
          ...(newImageDataUrl ? { imageDataUrl: newImageDataUrl } : {}),
        }),
      });

      if (res.status === 401) {
        onUnauthorized?.();
        return;
      }

      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "No se pudo actualizar el producto.");
      }

      onSaved();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error guardando producto.");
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
      className="m-auto w-full max-w-2xl rounded-2xl border border-navy-border bg-[#0E213B] p-0 text-[#F8FAFC] shadow-2xl"
    >
      {product && (
        <form onSubmit={handleSubmit} className="flex max-h-[92dvh] flex-col">
          <div className="flex items-center justify-between border-b border-navy-border px-5 py-4">
            <div>
              <h2 id={titleId} className="text-base font-extrabold text-[#F8FAFC]">
                Editar {isCombo ? "combo" : "producto"}: {product.name}
              </h2>
              <p className="text-xs text-celeste-soft">
                Definí panes, medallones por tamaño, bandejas e ingredientes para el conteo de cierre de caja.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar edición de producto"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-navy-border bg-[#071426] text-[#F8FAFC] hover:border-celeste"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-4 overflow-y-auto px-5 py-4">
            {/* Identidad y foto */}
            <div className="grid gap-3 sm:grid-cols-[96px,1fr]">
              <label
                htmlFor={fileId}
                className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-celeste/45 bg-[#071426] p-2 text-center transition hover:border-celeste"
              >
                <img
                  src={newImageDataUrl || product.image_url}
                  alt={product.name}
                  className="h-20 w-20 rounded-lg object-cover"
                />
                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-celeste">
                  <ImagePlus className="h-3 w-3" />
                  Cambiar foto
                </span>
                <input
                  id={fileId}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>

              <div className="space-y-3">
                <div className={`grid gap-3 ${isCombo ? "" : "sm:grid-cols-2"}`}>
                  <div>
                    <label htmlFor={nameId} className="mb-1 block text-xs font-bold text-celeste-soft">
                      Nombre
                    </label>
                    <input
                      id={nameId}
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      className="w-full rounded-xl border border-navy-border bg-[#071426] px-3 py-2 text-sm font-bold text-[#F8FAFC] focus:border-celeste focus:outline-none"
                    />
                  </div>

                  {!isCombo && (
                    <div>
                      <label htmlFor={catId} className="mb-1 block text-xs font-bold text-celeste-soft">
                        Categoría
                      </label>
                      <select
                        id={catId}
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        className="w-full rounded-xl border border-navy-border bg-[#071426] px-3 py-2 text-sm text-[#F8FAFC] focus:border-celeste focus:outline-none"
                      >
                        {!categories.some((c) => c.id === category) && category && (
                          <option value={category}>Sin categoría ({category})</option>
                        )}
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div>
                  <label htmlFor={descId} className="mb-1 block text-xs font-bold text-celeste-soft">
                    Descripción / Ingredientes
                  </label>
                  <textarea
                    id={descId}
                    rows={2}
                    required
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full resize-none rounded-xl border border-navy-border bg-[#071426] px-3 py-2 text-xs leading-relaxed text-[#F8FAFC] focus:border-celeste focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Configuración de Insumos para Cierre de Caja */}
            <div className="space-y-3 rounded-xl border border-navy-border bg-[#071426] p-4">
              <div className="flex items-center gap-2 border-b border-navy-border pb-2">
                <Package className="h-4 w-4 text-celeste" />
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#F8FAFC]">
                  Insumos por unidad vendida (para cierre de caja)
                </h3>
              </div>

              {isCombo ? (
                <div className="space-y-2.5">
                  <p className="text-xs text-celeste-soft">
                    El conteo de cierre suma automáticamente los medallones, panes y bandejas de los productos que integran este combo:
                  </p>

                  <div className="grid gap-2 sm:grid-cols-[1fr,150px,auto]">
                    <select
                      aria-label="Producto a sumar al combo"
                      value={selectedComboBase?.id ?? ""}
                      onChange={(e) => {
                        setNewComboProdId(e.target.value);
                        const found = baseProducts.find((p) => p.id === e.target.value);
                        setNewComboVarId(found?.variants[0]?.id ?? "");
                      }}
                      className="rounded-lg border border-navy-border bg-[#0E213B] px-2.5 py-1.5 text-xs font-bold text-[#F8FAFC]"
                    >
                      {baseProducts.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label="Tamaño a sumar al combo"
                      value={newComboVarId}
                      onChange={(e) => setNewComboVarId(e.target.value)}
                      className="rounded-lg border border-navy-border bg-[#0E213B] px-2.5 py-1.5 text-xs font-bold text-[#F8FAFC]"
                    >
                      {(selectedComboBase?.variants ?? []).map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.label} ({formatARS(v.price)})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleAddComboComponent}
                      className="inline-flex items-center justify-center gap-1 rounded-lg bg-navy-elevated px-3 py-1.5 text-xs font-bold text-[#F8FAFC] ring-1 ring-celeste/35 hover:bg-gold hover:text-navy-deep hover:ring-gold"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Agregar
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    {comboItems.map((ci, idx) => (
                      <div
                        key={`${ci.productId}-${ci.variantId}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-lg border border-navy-border bg-[#0E213B] px-3 py-2 text-xs"
                      >
                        <span className="font-bold text-[#F8FAFC]">
                          {ci.quantity}x {ci.name}{" "}
                          {ci.patties > 0 && (
                            <span className="text-celeste">
                              ({ci.variantLabel} · {ci.patties} med.)
                            </span>
                          )}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleComboItemQty(idx, -1)}
                            aria-label="Restar componente"
                            className="flex h-6 w-6 items-center justify-center rounded border border-navy-border bg-[#071426] text-celeste-soft hover:text-[#F8FAFC]"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-5 text-center font-mono font-bold tabular-nums">
                            {ci.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleComboItemQty(idx, 1)}
                            aria-label="Sumar componente"
                            className="flex h-6 w-6 items-center justify-center rounded border border-navy-border bg-[#071426] text-celeste-soft hover:text-[#F8FAFC]"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <>
                  {/* Pan utilizado */}
                  <div>
                    <label htmlFor={breadId} className="mb-1.5 block text-xs font-bold text-celeste-soft">
                      Tipo de pan (1 pan por unidad vendida)
                    </label>
                    <div className="mb-2 flex flex-wrap gap-1.5">
                      {STANDARD_BREAD_OPTIONS.map((option) => (
                        <button
                          key={option}
                          type="button"
                          onClick={() => setBread(option)}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                            bread.trim().toLowerCase() === option.toLowerCase()
                              ? "border-celeste bg-celeste/20 text-[#F8FAFC]"
                              : "border-navy-border bg-[#0E213B] text-celeste-soft hover:border-celeste/50"
                          }`}
                        >
                          {option}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setBread("")}
                        className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                          bread.trim() === ""
                            ? "border-celeste bg-celeste/20 text-[#F8FAFC]"
                            : "border-navy-border bg-[#0E213B] text-celeste-soft hover:border-celeste/50"
                        }`}
                      >
                        Sin pan
                      </button>
                    </div>
                    <input
                      id={breadId}
                      type="text"
                      maxLength={60}
                      value={bread}
                      onChange={(e) => setBread(e.target.value)}
                      placeholder="Dejar vacío si no usa pan (ej: papas, bebidas)"
                      className="w-full rounded-xl border border-navy-border bg-[#0E213B] px-3 py-2 text-xs text-[#F8FAFC] placeholder:text-celeste-soft/50 focus:border-celeste focus:outline-none"
                    />
                  </div>
                </>
              )}

              {/* Bandejas descartables por unidad */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-navy-border/60 pt-3">
                <div>
                  <span className="block text-xs font-bold text-[#F8FAFC]">
                    Bandejas por unidad vendida
                  </span>
                  <span className="text-[11px] text-celeste-soft">
                    Ej: 1 en bandejas de papas o 0 en burgers en caja
                  </span>
                </div>
                <div className="flex items-center rounded-xl border border-navy-border bg-[#0E213B]">
                  <button
                    type="button"
                    onClick={() => setTraysPerUnit((n) => Math.max(0, n - 1))}
                    aria-label="Restar bandeja"
                    className="flex h-8 w-8 items-center justify-center text-celeste-soft hover:text-[#F8FAFC]"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                  <span className="w-8 text-center font-mono text-sm font-extrabold text-gold tabular-nums">
                    {traysPerUnit}
                  </span>
                  <button
                    type="button"
                    onClick={() => setTraysPerUnit((n) => Math.min(20, n + 1))}
                    aria-label="Sumar bandeja"
                    className="flex h-8 w-8 items-center justify-center text-celeste-soft hover:text-[#F8FAFC]"
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Insumos extra personalizados por unidad */}
              <div className="border-t border-navy-border/60 pt-3">
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-celeste-soft">
                    Otros insumos a contabilizar por unidad (opcional)
                  </span>
                  <button
                    type="button"
                    onClick={handleAddExtraSupply}
                    className="inline-flex items-center gap-1 rounded-lg border border-navy-border bg-[#0E213B] px-2.5 py-1 text-[11px] font-bold text-celeste hover:border-celeste"
                  >
                    <Plus className="h-3 w-3" />
                    Agregar insumo
                  </button>
                </div>

                {extraSupplies.length > 0 && (
                  <div className="space-y-1.5">
                    {extraSupplies.map((extra, idx) => (
                      <div key={idx} className="grid grid-cols-[1fr,80px,auto] gap-2">
                        <input
                          type="text"
                          maxLength={40}
                          value={extra.name}
                          onChange={(e) =>
                            handleUpdateExtraSupply(idx, "name", e.target.value)
                          }
                          placeholder="Ej: Fetas cheddar, Salchicha, Bolsa..."
                          className="rounded-lg border border-navy-border bg-[#0E213B] px-2.5 py-1.5 text-xs text-[#F8FAFC] placeholder:text-celeste-soft/50 focus:border-celeste focus:outline-none"
                        />
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={extra.quantityInput}
                          onChange={(e) =>
                            handleUpdateExtraSupply(idx, "quantityInput", e.target.value)
                          }
                          aria-label="Cantidad de insumo"
                          className="rounded-lg border border-navy-border bg-[#0E213B] px-2.5 py-1.5 text-center font-mono text-xs font-bold text-gold focus:border-celeste focus:outline-none tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => handleRemoveExtraSupply(idx)}
                          aria-label="Quitar insumo"
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-navy-border bg-[#0E213B] text-celeste-soft hover:border-red-400/60 hover:text-red-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Variantes, Medallones Smash y Precios */}
            <div className="space-y-2.5 rounded-xl border border-navy-border bg-[#071426] p-4">
              <div className="flex items-center justify-between gap-2 border-b border-navy-border pb-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#F8FAFC]">
                  Tamaños, Medallones Smash y Precios
                </h3>
                {!isCombo && (
                  <button
                    type="button"
                    onClick={handleAddVariant}
                    className="inline-flex items-center gap-1 rounded-lg border border-navy-border bg-[#0E213B] px-2.5 py-1 text-[11px] font-bold text-celeste hover:border-celeste"
                  >
                    <Plus className="h-3 w-3" />
                    Agregar variante
                  </button>
                )}
              </div>

              <div className="space-y-2">
                {variants.map((v, idx) => (
                  <div
                    key={`${v.id}-${idx}`}
                    className="grid gap-2 rounded-xl border border-navy-border bg-[#0E213B] p-2.5 sm:grid-cols-[1fr,90px,110px,110px,auto]"
                  >
                    <label className="text-[11px] font-bold text-celeste-soft">
                      Nombre variante
                      <input
                        type="text"
                        required
                        value={v.label}
                        onChange={(e) => handleVariantChange(idx, "label", e.target.value)}
                        className="mt-1 w-full rounded-lg border border-navy-border bg-[#071426] px-2.5 py-1.5 text-xs font-bold text-[#F8FAFC] focus:border-celeste focus:outline-none"
                      />
                    </label>

                    <label className="text-[11px] font-bold text-celeste-soft">
                      Medallones
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={v.pattiesInput}
                        onChange={(e) => handleVariantChange(idx, "pattiesInput", e.target.value)}
                        className="mt-1 w-full rounded-lg border border-navy-border bg-[#071426] px-2.5 py-1.5 font-mono text-xs font-bold text-celeste focus:border-celeste focus:outline-none tabular-nums"
                      />
                    </label>

                    <label className="text-[11px] font-bold text-celeste-soft">
                      Precio (ARS)
                      <input
                        type="number"
                        min={1}
                        step={100}
                        required
                        value={v.priceInput}
                        onChange={(e) => handleVariantChange(idx, "priceInput", e.target.value)}
                        className="mt-1 w-full rounded-lg border border-navy-border bg-[#071426] px-2.5 py-1.5 font-mono text-xs font-bold text-gold focus:border-celeste focus:outline-none tabular-nums"
                      />
                    </label>

                    <label className="text-[11px] font-bold text-celeste-soft">
                      Antes (opcional)
                      <input
                        type="number"
                        min={0}
                        step={100}
                        value={v.compareAtInput}
                        placeholder="0"
                        onChange={(e) =>
                          handleVariantChange(idx, "compareAtInput", e.target.value)
                        }
                        className="mt-1 w-full rounded-lg border border-navy-border bg-[#071426] px-2.5 py-1.5 font-mono text-xs font-bold text-celeste-soft focus:border-celeste focus:outline-none tabular-nums"
                      />
                    </label>

                    <div className="flex items-end">
                      <button
                        type="button"
                        disabled={variants.length <= 1}
                        onClick={() => handleRemoveVariant(idx)}
                        aria-label={`Quitar variante ${v.label}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-navy-border bg-[#071426] text-celeste-soft hover:border-red-400/60 hover:text-red-300 disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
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
              disabled={saving}
              className="rounded-xl bg-gold px-5 py-2.5 text-xs font-extrabold text-navy-deep hover:bg-gold-hover disabled:opacity-50"
            >
              {saving ? "Guardando..." : "Guardar cambios completos"}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
