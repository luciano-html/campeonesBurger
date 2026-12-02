"use client";

import { useEffectiveSettings } from "@/lib/use-store-open";
import { DeveloperCredit } from "@/components/DeveloperCredit";
import { ReportProblemDialog } from "@/components/ReportProblemDialog";
import Link from "next/link";
import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Clock, PackageSearch, Plus, ShoppingBag, Sparkles } from "lucide-react";
import { CampeonesEmblem } from "@/components/CampeonesEmblem";
import { CheckoutDialog, type CartItem } from "@/components/store/CheckoutDialog";
import { ComboCarousel } from "@/components/store/ComboCarousel";
import { ComboPromoCard } from "@/components/store/ComboPromoCard";
import { OrderLookupDialog } from "@/components/store/OrderLookupDialog";
import { ProductDialog } from "@/components/store/ProductDialog";
import { ScrollTopButton } from "@/components/store/ScrollTopButton";
import { useAppState } from "@/hooks/useAppState";
import { doesProductIncludeFries } from "@/lib/burger-modules";
import { getDeliveryFromPrice } from "@/lib/delivery";
import { formatARS } from "@/lib/format";
import { rememberRecentOrder } from "@/lib/recent-orders";
import { buildTrackingPath } from "@/lib/site";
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

export function StorefrontClient({ initialState }: StorefrontClientProps) {
  const router = useRouter();
  const [reportOpen, setReportOpen] = useState(false);
  const { state } = useAppState(initialState);
  const { products } = state;
  const settings = useEffectiveSettings(state.settings);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [lookupOpen, setLookupOpen] = useState(false);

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

  // WhatsApp del local sin el prefijo de país (549 / 54) para mostrarlo en el encabezado
  const displayPhone = settings.whatsapp_number.replace(/\D/g, "").replace(/^549?/, "");
  const minDeliveryFee = useMemo(() => getDeliveryFromPrice(settings), [settings]);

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
      prev
        .map((item) => (item.key === key ? { ...item, quantity: item.quantity + delta } : item))
        .filter((item) => item.quantity > 0)
    );
  };

  const handleRemoveItem = (key: string) => {
    setCart((prev) => prev.filter((item) => item.key !== key));
  };

  const handleOrderCreated = (order: Order) => {
    setCart([]);
    setCheckoutOpen(false);
    rememberRecentOrder({ code: order.code, k: order.id, created_at: order.created_at });
    const waUrl = buildWhatsappUrl(settings.whatsapp_number, order.whatsapp_message);
    window.open(waUrl, "_blank", "noopener,noreferrer");
    router.push(buildTrackingPath(order.code, order.id));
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
                <div className="mt-1 flex items-center text-xs text-celeste-soft">
                  <span className="inline-flex shrink-0 items-center gap-1.5 font-semibold">
                    <span
                      className={`h-2 w-2 rounded-full ${
                        settings.is_open ? "bg-emerald-400" : "bg-red-400"
                      }`}
                    />
                    {settings.is_open ? "Abierto" : "Cerrado ahora"}
                    {displayPhone ? `: ${displayPhone}` : ""}
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLookupOpen(true)}
              aria-haspopup="dialog"
              className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-celeste/45 bg-navy-elevated px-3 text-xs font-bold text-[#F8FAFC] transition hover:border-celeste hover:bg-navy-border"
            >
              <PackageSearch className="h-4 w-4 text-celeste" />
              Mi pedido
            </button>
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
            Envío desde {formatARS(minDeliveryFee)} · Retiro gratis
          </span>
        </div>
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

            <ComboCarousel>
              {combos.map((combo, position) => (
                <ComboPromoCard
                  key={combo.id}
                  combo={combo}
                  products={products}
                  isStoreOpen={settings.is_open}
                  onSelect={setSelectedProduct}
                  priority={position === 0}
                />
              ))}
            </ComboCarousel>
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
                  {items.map((burger, index) => {
                    const lowestPrice = Math.min(...burger.variants.map((v) => v.price));
                    const lowestCompare = burger.variants[0]?.compareAtPrice;
                    const burgerIncludesFries = doesProductIncludeFries(
                      burger,
                      settings.categories
                    );

                    return (
                      <article
                        key={burger.id}
                        style={{ "--cb-i": index } as React.CSSProperties}
                        className={`cb-reveal flex gap-3.5 rounded-2xl border p-3 transition ${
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
                  {items.map((item, index) => {
                    const v = item.variants[0];
                    return (
                      <article
                        key={item.id}
                        style={{ "--cb-i": index } as React.CSSProperties}
                        className={`cb-reveal flex gap-3.5 rounded-2xl border p-3 md:flex-col ${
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
            {settings.schedule_label} · Envío desde {formatARS(minDeliveryFee)}
          </p>
          <p className="mt-2">
            <Link href="/privacidad" className="underline hover:text-gold">
              Política de privacidad
            </Link>
            {" · "}
            <button
              type="button"
              onClick={() => setReportOpen(true)}
              className="underline hover:text-gold"
            >
              ¿Algo no funciona? Avisanos
            </button>
          </p>
          <DeveloperCredit className="mt-3" />
        </footer>

        <ReportProblemDialog
          open={reportOpen}
          onClose={() => setReportOpen(false)}
          surface="tienda"
          section="Tienda"
          storeWhatsapp={settings.whatsapp_number}
        />
      </main>

      {/* Barra fija inferior de carrito */}
      {cartCount > 0 && (
        <div className="cb-cart-bar fixed inset-x-0 bottom-0 z-30 border-t border-navy-border bg-navy-deep/95 px-4 py-3 backdrop-blur-md">
          <div className="mx-auto max-w-4xl">
            <button
              type="button"
              disabled={!settings.is_open}
              onClick={() => setCheckoutOpen(true)}
              className="flex w-full items-center justify-between rounded-2xl bg-gold px-4 py-3.5 text-navy-deep shadow-lg transition hover:bg-gold-hover active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-navy-elevated disabled:text-celeste-soft"
            >
              <span className="inline-flex items-center gap-2.5 text-sm font-extrabold">
                <span
                  key={cartCount}
                  className="cb-pop flex h-6 min-w-6 items-center justify-center rounded-full bg-navy-deep px-1.5 text-xs font-extrabold text-gold tabular-nums"
                >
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

      <ScrollTopButton raised={cartCount > 0} />

      <OrderLookupDialog open={lookupOpen} onClose={() => setLookupOpen(false)} />

      <ProductDialog
        product={selectedProduct}
        allProducts={products}
        categories={settings.categories}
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
