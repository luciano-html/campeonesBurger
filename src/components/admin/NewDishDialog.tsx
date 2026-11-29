"use client";

import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ImagePlus, Minus, Plus, Sparkles, X } from "lucide-react";
import {
  buildDescriptionFromModules,
  PRESET_INGREDIENT_MODULES,
} from "@/lib/burger-modules";
import { STANDARD_BREAD_OPTIONS } from "@/lib/supplies";
import type {
  CategoryConfig,
  ProductCategory,
  ProductIngredientModule,
  ProductVariant,
} from "@/types/domain";

interface NewDishDialogProps {
  open: boolean;
  categories: CategoryConfig[];
  adminPin: string;
  onClose: () => void;
  onCreated: () => void;
  onUnauthorized?: () => void;
}

export function NewDishDialog({
  open,
  categories,
  adminPin,
  onClose,
  onCreated,
  onUnauthorized,
}: NewDishDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const wasOpenRef = useRef(false);
  const titleId = useId();
  const nameId = useId();
  const catId = useId();
  const breadId = useId();
  const descId = useId();
  const singlePriceId = useId();
  const fileId = useId();

  const [name, setName] = useState("");
  const [category, setCategory] = useState<ProductCategory>(categories[0]?.id ?? "titulares");
  const [bread, setBread] = useState("Pan Brioche");
  const [includesFries, setIncludesFries] = useState(true);
  const [cheddarPerPatty, setCheddarPerPatty] = useState(2);
  const [selectedModuleIds, setSelectedModuleIds] = useState<string[]>([]);
  const [description, setDescription] = useState("");
  const [simplePrice, setSimplePrice] = useState("12500");
  const [doblePrice, setDoblePrice] = useState("14500");
  const [triplePrice, setTriplePrice] = useState("16000");
  const [cuadruplePrice, setCuadruplePrice] = useState("18000");
  const [singlePrice, setSinglePrice] = useState("9500");
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (!wasOpenRef.current) {
        wasOpenRef.current = true;
        setErrorMsg(null);
        if (!categories.some((c) => c.id === category)) {
          const fallbackCat = categories[0];
          setCategory(fallbackCat?.id ?? "titulares");
          setIncludesFries(fallbackCat ? fallbackCat.pricing_mode === "burgers" : true);
        }
      }
      if (!dialog.open) dialog.showModal();
    } else {
      wasOpenRef.current = false;
      if (dialog.open) dialog.close();
    }
  }, [open, categories, category]);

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

  const selectedCategory = useMemo(
    () => categories.find((c) => c.id === category) ?? categories[0],
    [categories, category]
  );
  const isSinglePrice = selectedCategory?.pricing_mode === "single";

  const nonCheddarPresets = useMemo(
    () => PRESET_INGREDIENT_MODULES.filter((p) => !p.isCheddarSlices),
    []
  );

  const builtModules = useMemo<ProductIngredientModule[]>(() => {
    if (isSinglePrice) return [];
    const list: ProductIngredientModule[] = [];
    if (cheddarPerPatty > 0) {
      list.push({
        id: "cheddar",
        name: "Fetas de cheddar",
        quantity: cheddarPerPatty,
        scaleWithPatties: true,
        isCheddarSlices: true,
        removableByCustomer: true,
      });
    }
    for (const preset of nonCheddarPresets) {
      if (selectedModuleIds.includes(preset.id)) {
        list.push({ ...preset });
      }
    }
    return list;
  }, [isSinglePrice, cheddarPerPatty, nonCheddarPresets, selectedModuleIds]);

  const handleCategorySelect = (nextCat: string) => {
    setCategory(nextCat);
    const catCfg = categories.find((c) => c.id === nextCat);
    if (nextCat === "papas" || catCfg?.pricing_mode === "single") {
      setIncludesFries(false);
      setBread("");
    } else {
      setIncludesFries(true);
      if (!bread.trim()) setBread("Pan Brioche");
    }
  };

  const togglePreset = (id: string) => {
    setSelectedModuleIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleGenerateDescription = () => {
    const generated = buildDescriptionFromModules(
      isSinglePrice ? null : bread || null,
      builtModules,
      includesFries
    );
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
        setImageDataUrl(reader.result);
        setErrorMsg(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const resetForm = () => {
    setName("");
    setCategory(categories[0]?.id ?? "titulares");
    setBread("Pan Brioche");
    setIncludesFries(true);
    setCheddarPerPatty(2);
    setSelectedModuleIds([]);
    setDescription("");
    setSimplePrice("12500");
    setDoblePrice("14500");
    setTriplePrice("16000");
    setCuadruplePrice("18000");
    setSinglePrice("9500");
    setImageDataUrl(null);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);

    const variants: ProductVariant[] = isSinglePrice
      ? [
          {
            id: category === "papas" ? "bandeja" : "unico",
            label: category === "papas" ? "Bandeja" : "Precio",
            patties: 0,
            price: Number(singlePrice) || 0,
          },
        ]
      : [
          { id: "simple", label: "Simple", patties: 1, price: Number(simplePrice) || 0 },
          { id: "doble", label: "Doble", patties: 2, price: Number(doblePrice) || 0 },
          { id: "triple", label: "Triple", patties: 3, price: Number(triplePrice) || 0 },
          { id: "cuadruple", label: "Cuádruple", patties: 4, price: Number(cuadruplePrice) || 0 },
        ].filter((v) => v.price > 0);

    const finalDesc =
      description.trim() ||
      (!isSinglePrice
        ? buildDescriptionFromModules(bread || null, builtModules, includesFries)
        : "");

    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-pin": adminPin,
        },
        body: JSON.stringify({
          name: name.trim(),
          category,
          bread: isSinglePrice ? null : bread.trim() || null,
          includes_fries: isSinglePrice ? false : includesFries,
          ingredients: isSinglePrice ? [] : builtModules,
          trays_per_unit: category === "papas" ? 1 : 0,
          description: finalDesc,
          imageDataUrl,
          variants,
        }),
      });
      if (res.status === 401) {
        onUnauthorized?.();
        return;
      }
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "No se pudo guardar el plato.");
      }
      resetForm();
      onCreated();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Error al crear plato.");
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
          <h2 id={titleId} className="text-base font-extrabold text-[#F8FAFC]">
            Cargar nuevo plato modular
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar cargar plato"
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-navy-border bg-[#071426] text-[#F8FAFC] hover:border-celeste"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor={nameId} className="mb-1 block text-xs font-bold text-celeste-soft">
                Nombre del plato
              </label>
              <input
                id={nameId}
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej: Dybala o Sánguche de Milanesa"
                className="w-full rounded-xl border border-navy-border bg-[#071426] px-3 py-2 text-sm text-[#F8FAFC] placeholder:text-celeste-soft/50 focus:border-celeste focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor={catId} className="mb-1 block text-xs font-bold text-celeste-soft">
                Categoría
              </label>
              <select
                id={catId}
                value={category}
                onChange={(e) => handleCategorySelect(e.target.value)}
                className="w-full rounded-xl border border-navy-border bg-[#071426] px-3 py-2 text-sm text-[#F8FAFC] focus:border-celeste focus:outline-none"
              >
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!isSinglePrice && (
            <div className="space-y-3 rounded-xl border border-navy-border bg-[#071426] p-3.5">
              <div>
                <label htmlFor={breadId} className="mb-1.5 block text-xs font-bold text-celeste-soft">
                  1. Pan de la burger (para conteo de cierre)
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
                </div>
                <input
                  id={breadId}
                  type="text"
                  value={bread}
                  onChange={(e) => setBread(e.target.value)}
                  placeholder="Pan Brioche / Pan Artesano Bimbo"
                  className="w-full rounded-xl border border-navy-border bg-[#0E213B] px-3 py-2 text-xs text-[#F8FAFC] placeholder:text-celeste-soft/50 focus:border-celeste focus:outline-none"
                />
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <div className="flex items-center justify-between gap-2 rounded-xl border border-navy-border bg-[#0E213B] px-3 py-2">
                  <div>
                    <span className="block text-xs font-bold text-[#F8FAFC]">
                      Fetas cheddar / med.
                    </span>
                    <span className="text-[10px] text-celeste-soft">Para cierre de caja</span>
                  </div>
                  <div className="flex items-center rounded-lg border border-navy-border bg-[#071426]">
                    <button
                      type="button"
                      onClick={() => setCheddarPerPatty((n) => Math.max(0, n - 1))}
                      aria-label="Restar cheddar"
                      className="flex h-7 w-7 items-center justify-center text-celeste-soft hover:text-[#F8FAFC]"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="w-6 text-center font-mono text-xs font-extrabold text-gold tabular-nums">
                      {cheddarPerPatty}
                    </span>
                    <button
                      type="button"
                      onClick={() => setCheddarPerPatty((n) => Math.min(8, n + 1))}
                      aria-label="Sumar cheddar"
                      className="flex h-7 w-7 items-center justify-center text-celeste-soft hover:text-[#F8FAFC]"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setIncludesFries((v) => !v)}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-xs font-bold ${
                    includesFries
                      ? "border-emerald-400/50 bg-emerald-500/15 text-[#F8FAFC]"
                      : "border-navy-border bg-[#0E213B] text-celeste-soft"
                  }`}
                >
                  <span>Incluye porción de papas</span>
                  {includesFries && <Check className="h-3.5 w-3.5 text-emerald-300" />}
                </button>
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-bold text-celeste-soft">
                  2. Elegí los módulos propios de la burger
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {nonCheddarPresets.map((preset) => {
                    const selected = selectedModuleIds.includes(preset.id);
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => togglePreset(preset.id)}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                          selected
                            ? "border-celeste bg-celeste/20 text-[#F8FAFC]"
                            : "border-navy-border bg-[#0E213B] text-celeste-soft hover:border-celeste/45"
                        }`}
                      >
                        {selected && <Check className="h-3 w-3 text-celeste" />}
                        {preset.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label htmlFor={descId} className="text-xs font-bold text-celeste-soft">
                Descripción (si la dejás vacía en burgers se arma sola con los módulos)
              </label>
              {!isSinglePrice && (
                <button
                  type="button"
                  onClick={handleGenerateDescription}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-celeste hover:underline"
                >
                  <Sparkles className="h-3 w-3" />
                  Autocompletar
                </button>
              )}
            </div>
            <textarea
              id={descId}
              rows={2}
              required={isSinglePrice}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Pan brioche, blend smash, cheddar fundido, cebolla crispy..."
              className="w-full resize-none rounded-xl border border-navy-border bg-[#071426] px-3 py-2 text-sm text-[#F8FAFC] placeholder:text-celeste-soft/50 focus:border-celeste focus:outline-none"
            />
          </div>

          {isSinglePrice ? (
            <div>
              <label
                htmlFor={singlePriceId}
                className="mb-1 block text-xs font-bold text-celeste-soft"
              >
                Precio único (ARS)
              </label>
              <input
                id={singlePriceId}
                type="number"
                min={0}
                step={100}
                required
                value={singlePrice}
                onChange={(e) => setSinglePrice(e.target.value)}
                className="w-full rounded-xl border border-navy-border bg-[#071426] px-3 py-2 font-mono text-sm font-bold text-gold focus:border-celeste focus:outline-none tabular-nums"
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <span className="block text-xs font-bold text-celeste-soft">
                Precios por tamaño (dejá en 0 si no aplica esa variante)
              </span>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { label: "Simple", value: simplePrice, set: setSimplePrice },
                  { label: "Doble", value: doblePrice, set: setDoblePrice },
                  { label: "Triple", value: triplePrice, set: setTriplePrice },
                  { label: "Cuádruple", value: cuadruplePrice, set: setCuadruplePrice },
                ].map((slot) => (
                  <label
                    key={slot.label}
                    className="flex flex-col gap-1 rounded-xl border border-navy-border bg-[#071426] p-2.5 text-xs"
                  >
                    <span className="font-bold text-celeste-soft">{slot.label}</span>
                    <input
                      type="number"
                      min={0}
                      step={100}
                      value={slot.value}
                      onChange={(e) => slot.set(e.target.value)}
                      className="w-full rounded-lg border border-navy-border bg-[#0E213B] px-2 py-1 font-mono text-sm font-bold text-gold focus:border-celeste focus:outline-none tabular-nums"
                    />
                  </label>
                ))}
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor={fileId}
              className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-celeste/45 bg-[#071426]/60 p-4 text-center transition hover:border-celeste"
            >
              {imageDataUrl ? (
                <img
                  src={imageDataUrl}
                  alt="Vista previa del plato"
                  className="h-28 w-28 rounded-xl object-cover"
                />
              ) : (
                <ImagePlus className="h-6 w-6 text-celeste" />
              )}
              <span className="text-xs font-bold text-[#F8FAFC]">
                {imageDataUrl ? "Cambiar foto seleccionada" : "Seleccionar foto HD del plato"}
              </span>
              <span className="text-[11px] text-celeste-soft">
                JPG, PNG o WebP (si no cargás una, usa foto por defecto)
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
            disabled={saving}
            className="rounded-xl bg-gold px-4 py-2.5 text-xs font-extrabold text-navy-deep hover:bg-gold-hover disabled:opacity-50"
          >
            {saving ? "Guardando..." : "Publicar plato en la carta"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
