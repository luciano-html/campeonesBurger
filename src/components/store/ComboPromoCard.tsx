"use client";

import React from "react";
import { Plus } from "lucide-react";
import { formatComboSummary, hasDistinctComboDescription } from "@/lib/combos";
import { formatARS } from "@/lib/format";
import type { Product } from "@/types/domain";

interface ComboPromoCardProps {
  combo: Product;
  products: Product[];
  isStoreOpen: boolean;
  onSelect: (combo: Product) => void;
  priority?: boolean;
}

export function ComboPromoCard({
  combo,
  products,
  isStoreOpen,
  onSelect,
  priority = false,
}: ComboPromoCardProps) {
  const variant = combo.variants[0];
  const comboSummary = formatComboSummary(combo.combo_items, 1, products);
  const comboHasBurgers = Boolean(combo.combo_items?.some((sub) => sub.patties > 0));
  const showDistinctDesc = hasDistinctComboDescription(
    combo.description,
    combo.combo_items,
    products
  );

  return (
    <article
      className={`h-full overflow-hidden rounded-2xl border shadow-xl transition ${
        combo.is_available
          ? "border-gold/45 bg-navy-surface hover:border-gold"
          : "border-navy-border/50 bg-navy-surface/50 opacity-60"
      }`}
    >
      <div className="grid h-full sm:grid-cols-[240px,1fr]">
        <div className="relative h-52 w-full bg-[#030914] sm:h-full">
          <img
            src={combo.image_url}
            alt={combo.name}
            loading={priority ? "eager" : "lazy"}
            decoding="async"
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
              <div className="mt-2.5 rounded-xl border border-celeste/35 bg-navy-deep/75 px-3 py-2 text-xs tabular-nums text-[#F8FAFC]">
                <span className="font-bold text-celeste">Incluye: </span>
                <span>{comboSummary}</span>
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-navy-border/80 pt-3">
            <div className="flex items-baseline gap-2 tabular-nums">
              <span className="text-2xl font-extrabold text-gold">
                {formatARS(variant?.price ?? 0)}
              </span>
              {variant?.compareAtPrice && variant.compareAtPrice > variant.price && (
                <span className="text-sm text-celeste-soft/75 line-through">
                  {formatARS(variant.compareAtPrice)}
                </span>
              )}
            </div>

            <button
              type="button"
              disabled={!combo.is_available || !isStoreOpen}
              onClick={() => onSelect(combo)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gold px-4 py-2.5 text-sm font-extrabold text-navy-deep transition hover:bg-gold-hover disabled:cursor-not-allowed disabled:bg-navy-elevated disabled:text-celeste-soft"
            >
              {!isStoreOpen ? (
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
}
