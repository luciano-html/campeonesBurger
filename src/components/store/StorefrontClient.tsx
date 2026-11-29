"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowUp, Clock, MapPin, Plus, ShoppingBag, Sparkles } from "lucide-react";
import { CampeonesEmblem } from "@/components/CampeonesEmblem";
import { CheckoutDialog, type CartItem } from "@/components/store/CheckoutDialog";
import { ComboCarousel } from "@/components/store/ComboCarousel";
import { ProductDialog } from "@/components/store/ProductDialog";
import { useAppState } from "@/hooks/useAppState";
import { doesProductIncludeFries } from "@/lib/burger-modules";
import { formatComboSummary, hasDistinctComboDescription } from "@/lib/combos";
import { formatARS } from "@/lib/format";
import { buildWhatsappUrl } from "@/lib/whatsapp";
import type {
  AppStateSnapshot,
  CategoryConfig,
  Order,
  Product,
  ProductVariant,
} from "@/types/domain";

interface StorefrontClientProps {
  initialState: AppStateSnapshot;
}

function normalizeCartComboFries(items: CartItem[]): CartItem[] {
  const hasMainItem = items.some((i) => i.product.category !== "papas");
  if (hasMainItem) return items;

  return items.map((item) => {
    if (item.variant.id !== "combo-papas") return item;
    const regularVariant = item.product.variants[0];
    if (!regularVariant) return item;
    return {
      ...item,
      key: `${item.product.id}__${regularVariant.id}____${item.comment}`,
      variant: regularVariant,
    };
  });
}

export function StorefrontClient({ initialState }: StorefrontClientProps) {
  const router = useRouter();
  const { state } = useAppState(initialState);
  const { settings, products } = state;

  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const productsByCategory = useMemo(() => {
    const map = new Map<string, Product[]>();
    for (const p of products) {
      const list = map.get(p.category) ?? [];
      list.push(p);
      map.set(p.category, list);
    }
    return map;
  }, [products]);

  const combos = useMemo(() => productsByCategory.get("combos") ?? [], [productsByCategory]);
  const refuerzos = useMemo(() => productsByCategory.get("refuerzos") ?? [], [productsByCategory]);
  const availableFries = useMemo(
    () => (productsByCategory.get("papas") ?? []).filter((p) => p.is_available),
    [productsByCategory]
  );

  const minDeliveryFee = useMemo(() => {
    if (settings.delivery_zones?.length) {
      return Math.min(...settings.delivery_zones.map((z) => z.price));
    }
    return settings.delivery_fee;
  }, [settings.delivery_zones, settings.delivery_fee]);

  const filterCategories = useMemo(
    () =>
      (settings.categories ?? []).filter(
        (cat) => cat.id !== "refuerzos" && (productsByCategory.get(cat.id)?.length ?? 0) > 0
      ),
    [settings.categories, productsByCategory]
  );

  const getCategoryTitle = (cat: CategoryConfig) =>
    cat.id === "titulares" ? settings.burgers_section_title || cat.name : cat.name;

  const cartCount = cart.reduce((acc, item) => acc + item.quantity, 0);
  const cartSubtotal = cart.reduce((acc, item) => acc + item.variant.price * item.quantity, 0);

  const handleAddToCart = ({
    product,
    variant,
    quantity,
    comment,
    removedIngredients,
  }: {
    product: Product;
    variant: ProductVariant;
    quantity: number;
    comment: string;
    removedIngredients?: string[];
  }) => {
    const cleanRemoved = removedIngredients?.length ? [...removedIngredients] : [];
    const removedKey = cleanRemoved.slice().sort().join("|");
    const key = `${product.id}__${variant.id}__${removedKey}__${comment}`;
    setCart((prev) => {
      const existing = prev.find((i) => i.key === key);
      if (existing) {
        return prev.map((i) => (i.key === key ? { ...i, quantity: i.quantity + quantity } : i));
      }
      return [
        ...prev,
        { key, product, variant, quantity, comment, removedIngredients: cleanRemoved },
      ];
    });
  };

  const handleUpdateQty = (key: string, delta: number) => {
    setCart((prev) =>
      normalizeCartComboFries(
        prev
          .map((item) => (item.key === key ? { ...item, quantity: item.quantity + delta } : item))
          .filter((item) => item.quantity > 0)
      )
    );
  };

  const handleRemoveItem = (key: string) => {
    setCart((prev) => normalizeCartComboFries(prev.filter((item) => item.key !== key)));
  };

  const handleOrderCreated = (order: Order) => {
    setCart([]);
    setCheckoutOpen(false);
    const waUrl = buildWhatsappUrl(settings.whatsapp_number, order.whatsapp_message);
    window.open(waUrl, "_blank", "noopener,noreferrer");
    router.push(`/p/${order.code}?k=${encodeURIComponent(order.id)}`);
  };

  const featuredRefuerzo = refuerzos[0] ?? null;

  return (
    <div className="min-h-screen bg-navy-deep pb-28 text-[#F8FAFC]">
      {/* Filete cuadrillé celeste y blanco del packaging */}
      <div className="cb-cuadrille h-1.5 w-full" aria-hidden="true" />

      {/* Cabecera y filtros pegajosos */}
      <div className="sticky top-0 z-30 bg-navy-deep/95 backdrop-blur-md">
        <header className="border-b border-navy-border">
          <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <CampeonesEmblem className="h-10 w-10 shrink-0" />
              <div className="min-w-0">
                <p className="font-display text-2xl font-extrabold uppercase leading-none tracking-tight text-[#F8FAFC]">
                  Campeones Burger
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-celeste-soft">
                  <span className="inline-flex min-w-0 items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-celeste" />
                    <span className="truncate">{settings.pickup_address}</span>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1.5 font-semibold">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        settings.is_open ? "bg-emerald-400" : "bg-red-400"
                      }`}
                    />
                    {settings.is_open ? "Abierto" : "Cerrado ahora"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </header>
  {(combos.length > 0 || filterCategories.length > 0) && (
    <nav aria-label="Categorías del menú" className="border-b border-navy-border py-2.5">
      <div className="mx-auto flex max-w-4xl items-center gap-2 px-4">
        <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                        {combos.length > 0 && (
                          <a
                            href="#combos"
                            className="shrink-0 rounded-full border border-gold/45 bg-gold/15 px-3 py-1.5 text-xs font-bold text-[#F8FAFC] transition hover:bg-gold/25"
                          >
                            Combos ({combos.length})
                          </a>
                        )}
                        {filterCategories.map((cat) => {
                          const count = productsByCategory.get(cat.id)?.length ?? 0;
                          const isMainBurgers = cat.id === "titulares";
                          return (
                            <a
                              key={cat.id}
                              href={`#${cat.id}`}
                              className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-bold text-[#F8FAFC] transition ${
                                isMainBurgers
                                  ? "border-celeste/45 bg-celeste/15 hover:bg-celeste/25"
                                  : "border-navy-border bg-navy-surface hover:border-celeste"
                              }`}
                            >
                              {getCategoryTitle(cat)} ({count})
                            </a>
                          );
                        })}
          <span className="ml-auto hidden shrink-0 pl-2 text-xs font-medium text-celeste-soft sm:inline tabular-nums">
            Envío por zona desde {formatARS(minDeliveryFee)} · Retiro gratis
          </span>
        </div>
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="inline-flex shrink-0 items-center gap-1 rounded-full border border-gold/45 bg-gold/10 px-3 py-1.5 text-xs font-bold text-gold transition hover:bg-gold/20"
        >
          <ArrowUp className="h-3.5 w-3.5" />
          Subir
        </button>
      </div>
    </nav>
  )}
      </div>

      <main className="mx-auto max-w-4xl px-4 pt-4">
        {!settings.is_open && (
          <div className="mb-4 flex items-center gap-3 rounded-2xl border border-red-400/40 bg-red-950/40 px-4 py-3 text-sm text-red-100">
            <Clock className="h-5 w-5 shrink-0 text-red-300" />
            <div>
              <p className="font-bold">Ahora estamos cerrados</p>
              <p className="text-xs text-red-200/85">
                {settings.closed_message || settings.schedule_label}
              </p>
            </div>
          </div>
        )}

        {/* PRIMERO EN LA TIENDA: Combos y Promos */}
        {combos.length > 0 && (
          <section id="combos" className="mb-6 scroll-mt-52">
            <div className="mb-3 flex items-baseline justify-between gap-2">
              <h2 className="font-display text-3xl font-extrabold uppercase tracking-tight text-[#F8FAFC]">
                Combos y Promos
              </h2>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-gold">
                <Sparkles className="h-3.5 w-3.5" />
                Precio promocional
              </span>
            </div>

            {combos.length === 1 ? (
              (() => {
                const combo = combos[0];
                const v = combo.variants[0];
                const comboSummary = formatComboSummary(combo.combo_items, 1, products);
                const comboHasBurgers = Boolean(
                  combo.combo_items?.some((sub) => sub.patties > 0)
                );
                const showDistinctDesc = hasDistinctComboDescription(
                  combo.description,
                  combo.combo_items,
                  products
                );

                return (
                  <article
                    className={`overflow-hidden rounded-2xl border shadow-xl transition ${
                      combo.is_available
                        ? "border-gold/45 bg-navy-surface hover:border-gold"
                        : "border-navy-border/50 bg-navy-surface/50 opacity-60"
                    }`}
                  >
                    <div className="grid sm:grid-cols-[240px,1fr]">
                      <div className="relative h-52 w-full bg-[#030914] sm:h-full">
                        <img
                          src={combo.image_url}
                          alt={combo.name}
                          className="h-full w-full object-cover object-center"
                        />
                        <span className="absolute left-3 top-3 rounded-lg bg-gold px-2.5 py-1 text-xs font-extrabold uppercase tracking-wide text-navy-deep">
                          Promo
                        </span>
                      </div>

                      <div className="flex flex-col justify-between p-4 sm:p-5">
                        <div>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="font-display text-4xl font-extrabold uppercase leading-none tracking-tight text-[#F8FAFC]">
                              {combo.name}
                            </h3>
                            {comboHasBurgers && (
                              <span className="rounded-md border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-200">
                                Cada burger incluye papas
                              </span>
                            )}
                          </div>
                          {showDistinctDesc && (
                            <p className="mt-2.5 text-sm leading-relaxed text-celeste-soft">
                              {combo.description}
                            </p>
                          )}
                          {comboSummary && (
                            <div className="mt-2.5 rounded-xl border border-celeste/35 bg-navy-deep/75 px-3 py-2 text-xs text-[#F8FAFC] tabular-nums">
                              <span className="font-bold text-celeste">Incluye: </span>
                              <span>{comboSummary}</span>
                            </div>
                          )}
                        </div>

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-navy-border/80 pt-3">
                          <div className="flex items-baseline gap-2 tabular-nums">
                            <span className="text-2xl font-extrabold text-gold">
                              {formatARS(v?.price ?? 0)}
                            </span>
                            {v?.compareAtPrice && v.compareAtPrice > v.price && (
                              <span className="text-sm text-celeste-soft/75 line-through">
                                {formatARS(v.compareAtPrice)}
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            disabled={!combo.is_available || !settings.is_open}
                            onClick={() => setSelectedProduct(combo)}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-gold px-4 py-2.5 text-sm font-extrabold text-navy-deep transition hover:bg-gold-hover disabled:cursor-not-allowed disabled:bg-navy-elevated disabled:text-celeste-soft"
                          >
                            {!settings.is_open ? (
                              "Local cerrado"
                            ) : combo.is_available ? (
                              <>
                                <Plus className="h-4 w-4" />
                                Pedir Promo
                              </>
                            ) : (
                              "Agotado hoy"
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })()
            ) : (
              <ComboCarousel count={combos.length}>
                {combos.map((combo) => {
                  const v = combo.variants[0];
                  const comboSummary = formatComboSummary(combo.combo_items, 1, products);
                  const comboHasBurgers = Boolean(
                    combo.combo_items?.some((sub) => sub.patties > 0)
                  );
                  const showDistinctDesc = hasDistinctComboDescription(
                    combo.description,
                    combo.combo_items,
                    products
                  );

                  return (
                    <article
                      key={combo.id}
                      className={`flex w-full shrink-0 snap-start gap-3.5 rounded-2xl border p-3.5 shadow-lg transition md:w-[calc(50%-0.375rem)] ${
                        combo.is_available
                          ? "border-gold/45 bg-navy-surface hover:border-gold"
                          : "border-navy-border/50 bg-navy-surface/50 opacity-60"
                      }`}
                    >
                      <div className="relative h-28 w-28 shrink-0 overflow-hidden rounded-xl bg-[#030914] sm:h-32 sm:w-32">
                        <img
                          src={combo.image_url}
                          alt={combo.name}
                          className="h-full w-full object-cover object-center"
                        />
                        <span className="absolute left-2 top-2 rounded-md bg-gold px-2 py-0.5 text-[10px] font-extrabold uppercase text-navy-deep">
                          Promo
                        </span>
                      </div>

                      <div className="flex min-w-0 flex-1 flex-col justify-between">
                        <div>
                          <h3 className="font-display text-2xl font-extrabold uppercase leading-none text-[#F8FAFC]">
                            {combo.name}
                          </h3>
                          {comboHasBurgers && (
                            <span className="mt-1 inline-block rounded border border-emerald-400/35 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                              Cada burger incluye papas
                            </span>
                          )}
                          {showDistinctDesc && (
                            <p className="mt-1.5 text-xs leading-relaxed text-celeste-soft">
                              {combo.description}
                            </p>
                          )}
                          {comboSummary && (
                            <p className="mt-1.5 text-xs font-semibold text-[#F8FAFC] tabular-nums">
                              <span className="text-celeste">Incluye: </span>
                              {comboSummary}
                            </p>
                          )}
                        </div>

                        <div className="mt-3 flex items-center justify-between gap-2">
                          <div className="flex items-baseline gap-1.5 tabular-nums">
                            <span className="text-lg font-extrabold text-gold">
                              {formatARS(v?.price ?? 0)}
                            </span>
                            {v?.compareAtPrice && v.compareAtPrice > v.price && (
                              <span className="text-xs text-celeste-soft/75 line-through">
                                {formatARS(v.compareAtPrice)}
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            disabled={!combo.is_available || !settings.is_open}
                            onClick={() => setSelectedProduct(combo)}
                            className="inline-flex items-center gap-1 rounded-xl bg-gold px-3.5 py-2 text-xs font-extrabold text-navy-deep transition hover:bg-gold-hover disabled:cursor-not-allowed disabled:bg-navy-elevated disabled:text-celeste-soft"
                          >
                            {!settings.is_open ? (
                              "Cerrado"
                            ) : combo.is_available ? (
                              <>
                                <Plus className="h-3.5 w-3.5" />
                                Pedir Promo
                              </>
                            ) : (
                              "Agotado"
                            )}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </ComboCarousel>
            )}
          </section>
        )}

        {/* Destacado Refuerzo del Mes */}
        {featuredRefuerzo && (
          <section id="refuerzos" className="scroll-mt-24 space-y-3">
            {refuerzos.map((refuerzo, index) => {
              const refuerzoIncludesFries = doesProductIncludeFries(
                refuerzo,
                settings.categories
              );
              return (
                <div
                  key={refuerzo.id}
                  className="overflow-hidden rounded-2xl border border-celeste/35 bg-navy-surface shadow-xl"
                >
                  <div className="grid sm:grid-cols-[240px,1fr]">
                    <div className="relative h-52 w-full bg-[#030914] sm:h-full">
                      <img
                        src={refuerzo.image_url}
                        alt={refuerzo.name}
                        className="h-full w-full object-cover object-center"
                      />
                      <span className="absolute left-3 top-3 rounded-lg bg-gold px-2.5 py-1 text-xs font-extrabold uppercase tracking-wide text-navy-deep">
                        Refuerzo del Mes
                      </span>
                    </div>

                    <div className="flex flex-col justify-between p-4 sm:p-5">
                      <div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          {index === 0 ? (
                            <h1 className="font-display text-4xl font-extrabold uppercase leading-none tracking-tight text-[#F8FAFC]">
                              {refuerzo.name}
                            </h1>
                          ) : (
                            <h2 className="font-display text-3xl font-extrabold uppercase leading-none tracking-tight text-[#F8FAFC]">
                              {refuerzo.name}
                            </h2>
                          )}
                          <div className="flex flex-wrap items-center gap-1.5">
                            {refuerzo.bread && (
                              <span className="rounded-md border border-celeste/35 bg-celeste/10 px-2.5 py-0.5 text-xs font-semibold text-celeste">
                                {refuerzo.bread}
                              </span>
                            )}
                            {refuerzoIncludesFries && (
                              <span className="rounded-md border border-emerald-400/35 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-semibold text-emerald-200">
                                Incluye papas
                              </span>
                            )}
                          </div>
                        </div>
                        <p className="mt-2.5 text-sm leading-relaxed text-celeste-soft">
                          {refuerzo.description}
                        </p>
                      </div>

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-navy-border/80 pt-3">
                        <div className="flex items-baseline gap-2 tabular-nums">
                          <span className="text-2xl font-extrabold text-gold">
                            {formatARS(refuerzo.variants[0]?.price ?? 0)}
                          </span>
                          {refuerzo.variants[0]?.compareAtPrice && (
                            <span className="text-sm text-celeste-soft/75 line-through">
                              {formatARS(refuerzo.variants[0].compareAtPrice)}
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={!refuerzo.is_available || !settings.is_open}
                          onClick={() => setSelectedProduct(refuerzo)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-gold px-4 py-2.5 text-sm font-extrabold text-navy-deep transition hover:bg-gold-hover disabled:cursor-not-allowed disabled:bg-navy-elevated disabled:text-celeste-soft"
                        >
                          {!settings.is_open ? (
                            "Local cerrado"
                          ) : refuerzo.is_available ? (
                            <>
                              <Plus className="h-4 w-4" />
                              Pedir Refuerzo
                            </>
                          ) : (
                            "Agotado hoy"
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </section>
        )}

        {/* Secciones dinámicas del menú */}
        {filterCategories.map((cat) => {
          const items = productsByCategory.get(cat.id) ?? [];
          const isBurgersMode = cat.pricing_mode === "burgers";

          return (
            <section key={cat.id} id={cat.id} className="mt-7 scroll-mt-52">
              <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <h2 className="font-display text-3xl font-extrabold uppercase tracking-tight text-[#F8FAFC]">
                  {getCategoryTitle(cat)}
                </h2>
                {isBurgersMode && (
                  <span className="text-xs font-semibold text-celeste">
                    Simple a Cuádruple · Todas vienen con papas
                  </span>
                )}
              </div>

              {isBurgersMode ? (
                <div className="grid gap-3 md:grid-cols-2">
                  {items.map((burger) => {
                    const lowestPrice = Math.min(...burger.variants.map((v) => v.price));
                    const lowestCompare = burger.variants[0]?.compareAtPrice;
                    const burgerIncludesFries = doesProductIncludeFries(
                      burger,
                      settings.categories
                    );

                    return (
                      <article
                        key={burger.id}
                        className={`flex gap-3.5 rounded-2xl border p-3 transition ${
                          burger.is_available
                            ? "border-navy-border bg-navy-surface hover:border-celeste/45"
                            : "border-navy-border/50 bg-navy-surface/50 opacity-60"
                        }`}
                      >
                        <div className="h-28 w-28 shrink-0 overflow-hidden rounded-xl bg-[#030914] sm:h-32 sm:w-32">
                          <img
                            src={burger.image_url}
                            alt={burger.name}
                            loading="lazy"
                            className="h-full w-full object-cover object-center"
                          />
                        </div>

                        <div className="flex min-w-0 flex-1 flex-col justify-between">
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="font-display text-2xl font-extrabold uppercase leading-none text-[#F8FAFC]">
                                {burger.name}
                              </h3>
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                              {burger.bread && (
                                <span className="text-celeste">{burger.bread}</span>
                              )}
                              {burgerIncludesFries && (
                                <span className="rounded border border-emerald-400/35 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-bold text-emerald-200">
                                  Incluye papas
                                </span>
                              )}
                            </div>
                            <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-celeste-soft">
                              {burger.description}
                            </p>
                          </div>

                          <div className="mt-3 flex items-center justify-between gap-2">
                            <div className="tabular-nums">
                              {burger.variants.length > 1 && (
                                <span className="block text-[10px] font-semibold uppercase tracking-wide text-celeste-soft">
                                  Desde
                                </span>
                              )}
                              <div className="flex items-baseline gap-1.5">
                                <span className="text-base font-extrabold text-gold">
                                  {formatARS(lowestPrice)}
                                </span>
                                {lowestCompare && lowestCompare > lowestPrice && (
                                  <span className="text-xs text-celeste-soft/70 line-through">
                                    {formatARS(lowestCompare)}
                                  </span>
                                )}
                              </div>
                            </div>

                            <button
                              type="button"
                              disabled={!burger.is_available || !settings.is_open}
                              onClick={() => setSelectedProduct(burger)}
                              className="inline-flex items-center gap-1 rounded-xl bg-navy-elevated px-3.5 py-2 text-xs font-extrabold text-[#F8FAFC] ring-1 ring-celeste/35 transition hover:bg-gold hover:text-navy-deep hover:ring-gold disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {!settings.is_open ? (
                                "Cerrado"
                              ) : burger.is_available ? (
                                <>
                                  <Plus className="h-3.5 w-3.5" />
                                  Elegir
                                </>
                              ) : (
                                "Agotado"
                              )}
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="grid gap-3 md:grid-cols-3">
                  {items.map((item) => {
                    const v = item.variants[0];
                    return (
                      <article
                        key={item.id}
                        className={`flex gap-3.5 rounded-2xl border p-3 md:flex-col ${
                          item.is_available
                            ? "border-navy-border bg-navy-surface hover:border-celeste/45"
                            : "border-navy-border/50 bg-navy-surface/50 opacity-60"
                        }`}
                      >
                        <div className="h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-[#030914] md:h-44 md:w-full">
                          <img
                            src={item.image_url}
                            alt={item.name}
                            loading="lazy"
                            className="h-full w-full object-cover object-center"
                          />
                        </div>

                        <div className="flex min-w-0 flex-1 flex-col justify-between">
                          <div>
                            <h3 className="font-display text-2xl font-extrabold uppercase leading-none text-[#F8FAFC]">
                              {item.name}
                            </h3>
                            <p className="mt-1.5 text-xs leading-relaxed text-celeste-soft">
                              {item.description}
                            </p>
                          </div>

                          <div className="mt-3 flex items-center justify-between gap-2">
                            <div className="flex items-baseline gap-1.5 tabular-nums">
                              <span className="text-base font-extrabold text-gold">
                                {formatARS(v?.price ?? 0)}
                              </span>
                              {v?.compareAtPrice && v.compareAtPrice > v.price && (
                                <span className="text-xs text-celeste-soft/70 line-through">
                                  {formatARS(v.compareAtPrice)}
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              disabled={!item.is_available || !settings.is_open}
                              onClick={() => setSelectedProduct(item)}
                              className="inline-flex items-center gap-1 rounded-xl bg-navy-elevated px-3.5 py-2 text-xs font-extrabold text-[#F8FAFC] ring-1 ring-celeste/35 transition hover:bg-gold hover:text-navy-deep hover:ring-gold disabled:cursor-not-allowed disabled:opacity-60"
                            >
                              {!settings.is_open ? (
                                "Cerrado"
                              ) : item.is_available ? (
                                <>
                                  <Plus className="h-3.5 w-3.5" />
                                  Agregar
                                </>
                              ) : (
                                "Agotado"
                              )}
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}

        <footer className="mt-12 border-t border-navy-border pt-6 text-center text-xs text-celeste-soft tabular-nums">
          <p className="font-bold text-[#F8FAFC]">Campeones Burger · Santo Tomé, Santa Fe</p>
          <p className="mt-1">
            {settings.schedule_label} · Envío por zona desde {formatARS(minDeliveryFee)}
          </p>
        </footer>
      </main>

      {/* Barra fija inferior de carrito */}
      {cartCount > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-navy-border bg-navy-deep/95 px-4 py-3 backdrop-blur-md">
          <div className="mx-auto max-w-4xl">
            <button
              type="button"
              disabled={!settings.is_open}
              onClick={() => setCheckoutOpen(true)}
              className="flex w-full items-center justify-between rounded-2xl bg-gold px-4 py-3.5 text-navy-deep shadow-lg transition hover:bg-gold-hover active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-navy-elevated disabled:text-celeste-soft"
            >
              <span className="inline-flex items-center gap-2.5 text-sm font-extrabold">
                <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-navy-deep px-1.5 text-xs font-extrabold text-gold tabular-nums">
                  {cartCount}
                </span>
                <ShoppingBag className="h-4 w-4" />
                {settings.is_open ? "Ver pedido y enviar" : "Local cerrado · No se reciben pedidos"}
              </span>
              <span className="text-base font-extrabold tabular-nums">
                {formatARS(cartSubtotal)}
              </span>
            </button>
          </div>
        </div>
      )}

      <ProductDialog
        product={selectedProduct}
        allProducts={products}
        categories={settings.categories}
        friesProducts={availableFries}
        comboPapasDiscountPct={settings.combo_papas_discount_pct ?? 10}
        onClose={() => setSelectedProduct(null)}
        onAddToCart={handleAddToCart}
      />

      <CheckoutDialog
        open={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        cart={cart}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        settings={settings}
        onOrderCreated={handleOrderCreated}
      />
    </div>
  );
}
