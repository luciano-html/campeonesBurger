"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clock, MapPin, Plus, ShieldCheck, ShoppingBag } from "lucide-react";
import { CampeonesEmblem } from "@/components/CampeonesEmblem";
import { CheckoutDialog, type CartItem } from "@/components/store/CheckoutDialog";
import { ProductDialog } from "@/components/store/ProductDialog";
import { useAppState } from "@/hooks/useAppState";
import { formatARS } from "@/lib/format";
import { buildWhatsappUrl } from "@/lib/whatsapp";
import type { AppStateSnapshot, Order, Product, ProductVariant } from "@/types/domain";

interface StorefrontClientProps {
  initialState: AppStateSnapshot;
}

export function StorefrontClient({ initialState }: StorefrontClientProps) {
  const router = useRouter();
  const { state } = useAppState(initialState);
  const { settings, products } = state;

  const [cart, setCart] = useState<CartItem[]>([]);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const refuerzos = useMemo(
    () => products.filter((p) => p.category === "refuerzos"),
    [products]
  );
  const titulares = useMemo(
    () => products.filter((p) => p.category === "titulares"),
    [products]
  );
  const papas = useMemo(
    () => products.filter((p) => p.category === "papas"),
    [products]
  );

  const cartCount = cart.reduce((acc, item) => acc + item.quantity, 0);
  const cartSubtotal = cart.reduce((acc, item) => acc + item.variant.price * item.quantity, 0);

  const handleAddToCart = ({
    product,
    variant,
    quantity,
    comment,
  }: {
    product: Product;
    variant: ProductVariant;
    quantity: number;
    comment: string;
  }) => {
    const key = `${product.id}__${variant.id}__${comment}`;
    setCart((prev) => {
      const existing = prev.find((i) => i.key === key);
      if (existing) {
        return prev.map((i) => (i.key === key ? { ...i, quantity: i.quantity + quantity } : i));
      }
      return [...prev, { key, product, variant, quantity, comment }];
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
    const waUrl = buildWhatsappUrl(settings.whatsapp_number, order.whatsapp_message);
    window.open(waUrl, "_blank", "noopener,noreferrer");
    router.push(`/p/${order.code}`);
  };

  const featuredRefuerzo = refuerzos[0] ?? null;

  return (
    <div className="min-h-screen bg-navy-deep pb-28 text-[#F8FAFC]">
      {/* Filete cuadrillé celeste y blanco del packaging */}
      <div className="cb-cuadrille h-1.5 w-full" aria-hidden="true" />

      {/* Cabecera compacta */}
      <header className="sticky top-0 z-30 border-b border-navy-border bg-navy-deep/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-4xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex min-w-0 items-center gap-3">
            <CampeonesEmblem className="h-10 w-10 shrink-0" />
            <div className="min-w-0">
              <p className="font-display text-2xl font-extrabold uppercase leading-none tracking-tight text-[#F8FAFC]">
                Campeones Burger
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-celeste-soft">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-celeste" />
                  Santo Tomé
                </span>
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <span
                    className={`h-2 w-2 rounded-full ${
                      settings.is_open ? "bg-emerald-400" : "bg-red-400"
                    }`}
                  />
                  {settings.is_open ? `Abierto · ${settings.estimated_time}` : "Cerrado ahora"}
                </span>
              </div>
            </div>
          </div>

          <Link
            href="/admin"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-navy-border bg-navy-surface px-3 py-2 text-xs font-bold text-celeste-soft transition hover:border-celeste hover:text-[#F8FAFC]"
          >
            <ShieldCheck className="h-4 w-4 text-celeste" />
            <span>Gestión</span>
          </Link>
        </div>
      </header>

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

        {/* Primer Viewport: Destacado Refuerzo del Mes sin relleno ni hero genérico */}
        {featuredRefuerzo && (
          <section id="refuerzos" className="scroll-mt-24">
            <div className="overflow-hidden rounded-2xl border border-celeste/35 bg-navy-surface shadow-xl">
              <div className="grid sm:grid-cols-[240px,1fr]">
                <div className="relative h-52 w-full bg-[#030914] sm:h-full">
                  <img
                    src={featuredRefuerzo.image_url}
                    alt={featuredRefuerzo.name}
                    className="h-full w-full object-cover object-center"
                  />
                  <span className="absolute left-3 top-3 rounded-lg bg-gold px-2.5 py-1 text-xs font-extrabold uppercase tracking-wide text-navy-deep">
                    Refuerzo del Mes
                  </span>
                </div>

                <div className="flex flex-col justify-between p-4 sm:p-5">
                  <div>
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h1 className="font-display text-4xl font-extrabold uppercase leading-none tracking-tight text-[#F8FAFC]">
                        {featuredRefuerzo.name}
                      </h1>
                      {featuredRefuerzo.bread && (
                        <span className="rounded-md border border-celeste/35 bg-celeste/10 px-2.5 py-0.5 text-xs font-semibold text-celeste">
                          {featuredRefuerzo.bread}
                        </span>
                      )}
                    </div>
                    <p className="mt-2.5 text-sm leading-relaxed text-celeste-soft">
                      {featuredRefuerzo.description}
                    </p>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-navy-border/80 pt-3">
                    <div className="flex items-baseline gap-2 tabular-nums">
                      <span className="text-2xl font-extrabold text-gold">
                        {formatARS(featuredRefuerzo.variants[0]?.price ?? 0)}
                      </span>
                      {featuredRefuerzo.variants[0]?.compareAtPrice && (
                        <span className="text-sm text-celeste-soft/75 line-through">
                          {formatARS(featuredRefuerzo.variants[0].compareAtPrice)}
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={!featuredRefuerzo.is_available || !settings.is_open}
                      onClick={() => setSelectedProduct(featuredRefuerzo)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-gold px-4 py-2.5 text-sm font-extrabold text-navy-deep transition hover:bg-gold-hover disabled:cursor-not-allowed disabled:bg-navy-elevated disabled:text-celeste-soft"
                    >
                      {!settings.is_open ? (
                        "Local cerrado"
                      ) : featuredRefuerzo.is_available ? (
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
          </section>
        )}

        {/* Navegación rápida por categoría */}
        <nav
          aria-label="Categorías del menú"
          className="mt-4 border-y border-navy-border bg-navy-deep py-2.5"
        >
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="#refuerzos"
              className="shrink-0 rounded-full border border-navy-border bg-navy-surface px-3 py-1.5 text-xs font-bold text-[#F8FAFC] transition hover:border-celeste"
            >
              Refuerzos ({refuerzos.length})
            </a>
            <a
              href="#titulares"
              className="shrink-0 rounded-full border border-celeste/45 bg-celeste/15 px-3 py-1.5 text-xs font-bold text-[#F8FAFC] transition hover:bg-celeste/25"
            >
              Titulares ({titulares.length})
            </a>
            <a
              href="#papas"
              className="shrink-0 rounded-full border border-navy-border bg-navy-surface px-3 py-1.5 text-xs font-bold text-[#F8FAFC] transition hover:border-celeste"
            >
              Papas ({papas.length})
            </a>
            <span className="ml-auto hidden shrink-0 text-xs font-medium text-celeste-soft sm:inline tabular-nums">
              Delivery Santo Tomé {formatARS(settings.delivery_fee)} · Retiro gratis
            </span>
          </div>
        </nav>

        {/* Las 10 Titulares */}
        <section id="titulares" className="mt-7 scroll-mt-32">
          <div className="mb-4 flex items-baseline justify-between gap-2">
            <h2 className="font-display text-3xl font-extrabold uppercase tracking-tight text-[#F8FAFC]">
              Las 10 Titulares
            </h2>
            <span className="text-xs font-semibold text-celeste">Simple · Doble · Triple · Cuádruple</span>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {titulares.map((burger) => {
              const lowestPrice = Math.min(...burger.variants.map((v) => v.price));
              const lowestCompare = burger.variants[0]?.compareAtPrice;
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
                      {burger.bread && (
                        <p className="mt-1 text-[11px] font-semibold text-celeste">{burger.bread}</p>
                      )}
                      <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-celeste-soft">
                        {burger.description}
                      </p>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <div className="tabular-nums">
                        <span className="block text-[10px] font-semibold uppercase tracking-wide text-celeste-soft">
                          Desde
                        </span>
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
        </section>

        {/* Bandejas de Papas */}
        <section id="papas" className="mt-9 scroll-mt-32">
          <div className="mb-4 flex items-baseline justify-between gap-2">
            <h2 className="font-display text-3xl font-extrabold uppercase tracking-tight text-[#F8FAFC]">
              Bandejas de Papas
            </h2>
            <span className="text-xs font-semibold text-celeste">Para acompañar</span>
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            {papas.map((item) => {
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
        </section>

        <footer className="mt-12 border-t border-navy-border pt-6 text-center text-xs text-celeste-soft">
          <p className="font-bold text-[#F8FAFC]">Campeones Burger · Santo Tomé, Santa Fe</p>
          <p className="mt-1">
            {settings.schedule_label} · Envío fijo Santo Tomé {formatARS(settings.delivery_fee)}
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
