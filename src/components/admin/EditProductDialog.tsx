"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ImagePlus, Minus, Package, Plus, Sparkles, Trash2, Wand2, X } from "lucide-react";
import { UndoBanner } from "@/components/UndoBanner";
import {
  buildDescriptionFromModules,
  doesProductIncludeFries,
  getEffectiveProductModules,
  inferModulesFromDescription,
  PRESET_INGREDIENT_MODULES,
} from "@/lib/burger-modules";
import { formatARS } from "@/lib/format";
import { STANDARD_BREAD_OPTIONS } from "@/lib/supplies";
import type {
  CategoryConfig,
  ComboComponentItem,
  Product,
  ProductIngredientModule,
  ProductVariant,
} from "@/types/domain";

interface DraftVariant {
  id: string;
  label: string;
  pattiesInput: string;
  priceInput: string;
  compareAtInput: string;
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
  const customModId = useId();

  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [bread, setBread] = useState("");
  const [includesFries, setIncludesFries] = useState(false);
  const [modules, setModules] = useState<ProductIngredientModule[]>([]);
  const [customModName, setCustomModName] = useState("");
  const [variants, setVariants] = useState<DraftVariant[]>([]);
  const [comboItems, setComboItems] = useState<ComboComponentItem[]>([]);
  const [newComboProdId, setNewComboProdId] = useState("");
  const [newComboVarId, setNewComboVarId] = useState("");
  const [newImageDataUrl, setNewImageDataUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [undoState, setUndoState] = useState<{
    message: string;
    restore: () => void;
  } | null>(null);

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
      setIncludesFries(doesProductIncludeFries(product, categories));
      setModules(getEffectiveProductModules(product, categories));
      setCustomModName("");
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
      setUndoState(null);
    }

    if (!dialog.open) dialog.showModal();
  }, [product, categories]);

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

  const cheddarModule = useMemo(
    () => modules.find((m) => m.isCheddarSlices || m.id === "cheddar") ?? null,
    [modules]
  );
  const cheddarPerPatty = cheddarModule ? cheddarModule.quantity : 0;

  const nonCheddarPresets = useMemo(
    () => PRESET_INGREDIENT_MODULES.filter((p) => !p.isCheddarSlices),
    []
  );
  const nonCheddarModules = useMemo(
    () => modules.filter((m) => !m.isCheddarSlices && m.id !== "cheddar"),
    [modules]
  );

  const handleSetCheddarPerPatty = (nextCount: number) => {
    const clamped = Math.max(0, Math.min(8, nextCount));
    setModules((prev) => {
      const others = prev.filter((m) => !m.isCheddarSlices && m.id !== "cheddar");
      if (clamped === 0) return others;
      const existing = prev.find((m) => m.isCheddarSlices || m.id === "cheddar");
      return [
        {
          id: "cheddar",
          name: "Fetas de cheddar",
          quantity: clamped,
          scaleWithPatties: true,
          isCheddarSlices: true,
          removableByCustomer: existing ? existing.removableByCustomer !== false : true,
        },
        ...others,
      ];
    });
  };

  const handleTogglePresetModule = (preset: ProductIngredientModule) => {
    const existingIdx = modules.findIndex((m) => m.id === preset.id);
    if (existingIdx !== -1) {
      const removed = modules[existingIdx];
      setUndoState({
        message: `Quitaste "${removed.name}" de los módulos.`,
        restore: () => {
          setModules((prev) => {
            if (prev.some((m) => m.id === removed.id)) return prev;
            const next = [...prev];
            next.splice(Math.min(next.length, existingIdx), 0, removed);
            return next;
          });
        },
      });
      setModules((prev) => prev.filter((m) => m.id !== preset.id));
    } else {
      setModules((prev) => [...prev, { ...preset }]);
    }
  };

  const handleAddCustomModule = () => {
    const clean = customModName.trim();
    if (!clean) return;
    const id = clean
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    if (!id) return;
    if (!modules.some((m) => m.id === id)) {
      setModules((prev) => [
        ...prev,
        {
          id,
          name: clean,
          quantity: 1,
          scaleWithPatties: false,
          isCheddarSlices: /cheddar/i.test(clean),
          removableByCustomer: true,
        },
      ]);
    }
    setCustomModName("");
  };

  const handleToggleModuleRemovable = (id: string) => {
    setModules((prev) =>
      prev.map((m) =>
        m.id === id ? { ...m, removableByCustomer: m.removableByCustomer === false } : m
      )
    );
  };

  const handleRemoveModule = (modItem: ProductIngredientModule, idxInModules: number) => {
    setUndoState({
      message: `Quitaste el módulo "${modItem.name}".`,
      restore: () => {
        setModules((prev) => {
          if (prev.some((m) => m.id === modItem.id)) return prev;
          const next = [...prev];
          next.splice(Math.min(next.length, idxInModules), 0, modItem);
          return next;
        });
      },
    });
    setModules((prev) => prev.filter((m) => m.id !== modItem.id));
  };

  const handleRebuildFromDescription = () => {
    const inferred = inferModulesFromDescription(description, true);
    setModules(inferred);
  };

  const handleSyncDescriptionFromModules = () => {
    const generated = buildDescriptionFromModules(bread || null, modules, includesFries);
    if (generated) setDescription(generated);
  };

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
    const removed = variants[idx];
    setUndoState({
      message: `Eliminaste la variante "${removed.label}".`,
      restore: () => {
        setVariants((prev) => {
          const next = [...prev];
          next.splice(Math.min(next.length, idx), 0, removed);
          return next;
        });
      },
    });
    setVariants((prev) => prev.filter((_, i) => i !== idx));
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
    const target = comboItems[idx];
    if (!target) return;
    if (delta < 0 && target.quantity + delta <= 0) {
      setUndoState({
        message: `Quitaste "${target.name}" del combo.`,
        restore: () => {
          setComboItems((prev) => {
            const next = [...prev];
            next.splice(Math.min(next.length, idx), 0, target);
            return next;
          });
        },
      });
      setComboItems((prev) => prev.filter((_, i) => i !== idx));
      return;
    }
    setComboItems((prev) =>
      prev.map((ci, i) => (i === idx ? { ...ci, quantity: ci.quantity + delta } : ci))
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
          includes_fries: isCombo ? null : includesFries,
          ingredients: isCombo ? null : modules,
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
                Editar {isCombo ? "combo" : "burger / producto"}: {product.name}
              </h2>
              <p className="text-xs text-celeste-soft">
                Armado modular de panes, medallones, fetas de cheddar e ingredientes quitables por el cliente.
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
            <UndoBanner
              message={undoState?.message ?? null}
              onUndo={() => {
                undoState?.restore();
                setUndoState(null);
              }}
              onDismiss={() => setUndoState(null)}
            />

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
                  <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor={descId} className="text-xs font-bold text-celeste-soft">
                      Descripción en la carta
                    </label>
                    {!isCombo && (
                      <button
                        type="button"
                        onClick={handleSyncDescriptionFromModules}
                        className="inline-flex items-center gap-1 text-[11px] font-bold text-celeste hover:underline"
                      >
                        <Sparkles className="h-3 w-3" />
                        Redactar desde módulos
                      </button>
                    )}
                  </div>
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

            {/* Receta Modular e Insumos para Cierre de Caja */}
            <div className="space-y-3.5 rounded-xl border border-navy-border bg-[#071426] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-navy-border pb-2">
                <div className="flex items-center gap-2">
                  <Package className="h-4 w-4 text-celeste" />
                  <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#F8FAFC]">
                    {isCombo
                      ? "Componentes incluidos en la promo"
                      : "Receta modular (Pan, Cheddar, Papas e Ingredientes)"}
                  </h3>
                </div>

                {!isCombo && (
                  <button
                    type="button"
                    onClick={handleRebuildFromDescription}
                    className="inline-flex items-center gap-1 rounded-lg border border-celeste/40 bg-[#0E213B] px-2.5 py-1 text-[11px] font-bold text-celeste hover:border-celeste"
                  >
                    <Wand2 className="h-3 w-3" />
                    Reconstruir desde descripción
                  </button>
                )}
              </div>

              {isCombo ? (
                <div className="space-y-2.5">
                  <p className="text-xs text-celeste-soft">
                    Al cerrar caja se contabilizan automáticamente los panes, medallones y fetas de cheddar de los platos que integran este combo:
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
                        <span className="font-bold text-[#F8FAFC] tabular-nums">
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
                      Tipo de pan (contabilizado en el cierre de caja)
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

                  {/* Fetas de cheddar por medallón + Incluye papas */}
                  <div className="grid gap-3 border-t border-navy-border/60 pt-3 sm:grid-cols-2">
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-navy-border bg-[#0E213B] px-3 py-2.5">
                      <div>
                        <span className="block text-xs font-bold text-[#F8FAFC]">
                          Fetas de cheddar por medallón
                        </span>
                        <span className="text-[11px] text-celeste-soft">
                          Ej: 2 en doble cheddar (Doble = 4 fetas)
                        </span>
                      </div>
                      <div className="flex items-center rounded-lg border border-navy-border bg-[#071426]">
                        <button
                          type="button"
                          onClick={() => handleSetCheddarPerPatty(cheddarPerPatty - 1)}
                          aria-label="Restar feta de cheddar"
                          className="flex h-8 w-8 items-center justify-center text-celeste-soft hover:text-[#F8FAFC]"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-7 text-center font-mono text-sm font-extrabold text-gold tabular-nums">
                          {cheddarPerPatty}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleSetCheddarPerPatty(cheddarPerPatty + 1)}
                          aria-label="Sumar feta de cheddar"
                          className="flex h-8 w-8 items-center justify-center text-celeste-soft hover:text-[#F8FAFC]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setIncludesFries((v) => !v)}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left transition ${
                        includesFries
                          ? "border-emerald-400/50 bg-emerald-500/15 text-[#F8FAFC]"
                          : "border-navy-border bg-[#0E213B] text-celeste-soft"
                      }`}
                    >
                      <div>
                        <span className="block text-xs font-bold text-[#F8FAFC]">
                          Incluye porción de papas
                        </span>
                        <span className="text-[11px] text-celeste-soft">
                          Muestra el aviso en mobile y desktop
                        </span>
                      </div>
                      <span
                        className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border ${
                          includesFries
                            ? "border-emerald-400 bg-emerald-400 text-navy-deep"
                            : "border-navy-border bg-[#071426]"
                        }`}
                      >
                        {includesFries && <Check className="h-3.5 w-3.5" />}
                      </span>
                    </button>
                  </div>

                  {/* Módulos de ingredientes propios de la burger */}
                  <div className="space-y-2.5 border-t border-navy-border/60 pt-3">
                    <span className="block text-xs font-bold text-celeste-soft">
                      Módulos de ingredientes propios (tocá para activar/quitar en esta burger)
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {nonCheddarPresets.map((preset) => {
                        const active = modules.some((m) => m.id === preset.id);
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => handleTogglePresetModule(preset)}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                              active
                                ? "border-celeste bg-celeste/20 text-[#F8FAFC]"
                                : "border-navy-border bg-[#0E213B] text-celeste-soft hover:border-celeste/45"
                            }`}
                          >
                            {active && <Check className="h-3 w-3 text-celeste" />}
                            {preset.name}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex gap-2">
                      <input
                        id={customModId}
                        type="text"
                        maxLength={40}
                        value={customModName}
                        onChange={(e) => setCustomModName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddCustomModule();
                          }
                        }}
                        placeholder="Otro ingrediente propio (ej: Huevo a la plancha, Rúcula...)"
                        className="flex-1 rounded-lg border border-navy-border bg-[#0E213B] px-2.5 py-1.5 text-xs text-[#F8FAFC] placeholder:text-celeste-soft/50 focus:border-celeste focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleAddCustomModule}
                        className="inline-flex items-center gap-1 rounded-lg border border-celeste/40 bg-[#0E213B] px-3 py-1.5 text-xs font-bold text-[#F8FAFC] hover:border-celeste"
                      >
                        <Plus className="h-3.5 w-3.5 text-celeste" />
                        Sumar módulo
                      </button>
                    </div>

                    {nonCheddarModules.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        {modules.map((m, idx) => {
                          if (m.isCheddarSlices || m.id === "cheddar") return null;
                          const isRemovable = m.removableByCustomer !== false;
                          return (
                            <div
                              key={m.id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-navy-border bg-[#0E213B] px-3 py-1.5 text-xs"
                            >
                              <span className="font-bold text-[#F8FAFC]">{m.name}</span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => handleToggleModuleRemovable(m.id)}
                                  className={`rounded border px-2 py-0.5 text-[10px] font-bold transition ${
                                    isRemovable
                                      ? "border-celeste/45 bg-celeste/15 text-celeste"
                                      : "border-navy-border bg-[#071426] text-celeste-soft"
                                  }`}
                                >
                                  {isRemovable
                                    ? "Cliente puede quitar en 1 clic"
                                    : "Fijo en receta"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveModule(m, idx)}
                                  aria-label={`Quitar ${m.name}`}
                                  className="text-celeste-soft hover:text-red-300"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </>
              )}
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
