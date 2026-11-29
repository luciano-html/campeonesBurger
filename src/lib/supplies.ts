import { getEffectiveProductModules, KNOWN_BURGER_MODULES } from "@/lib/burger-modules";
import type {
  CashClosureItemSummary,
  CashClosureSuppliesSummary,
  Order,
  OrderItem,
  Product,
  ProductIngredientModule,
} from "@/types/domain";

export function getOrderTotalPatties(order: Pick<Order, "items">): number {
  return order.items.reduce((sum, item) => {
    const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
    if (item.combo_items?.length) {
      const comboPatties = item.combo_items.reduce(
        (acc, sub) =>
          acc +
          Math.max(0, Number(sub.patties) || 0) *
            Math.max(1, Math.floor(Number(sub.quantity) || 1)),
        0
      );
      return sum + comboPatties * qty;
    }
    return sum + Math.max(0, Number(item.patties) || 0) * qty;
  }, 0);
}

export const STANDARD_BREAD_OPTIONS = [
  "Pan Brioche",
  "Pan Artesano Bimbo",
  "Pan Brioche Lactal",
] as const;

export function normalizeBreadName(raw?: string | null): string | null {
  if (!raw || typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (lower === "sin pan" || lower === "ninguno") return null;
  if (/brioche\s*lactal/.test(lower)) return "Pan Brioche Lactal";
  if (/brioche/.test(lower)) return "Pan Brioche";
  if (/bimbo|artesano|artesanal/.test(lower)) return "Pan Artesano Bimbo";
  return trimmed;
}

export function getEffectiveTraysPerUnit(
  product?: Product | null,
  fallbackCategory?: string
): number {
  if (
    product &&
    typeof product.trays_per_unit === "number" &&
    Number.isFinite(product.trays_per_unit)
  ) {
    return Math.max(0, Math.floor(product.trays_per_unit));
  }
  const cat = product?.category ?? fallbackCategory ?? "";
  return cat === "papas" ? 1 : 0;
}

function addMapCount(map: Map<string, number>, key: string, delta: number) {
  if (delta <= 0 || !key.trim()) return;
  map.set(key, (map.get(key) ?? 0) + delta);
}

function isCheddarRemoved(item: Pick<OrderItem, "removed_ingredients" | "comment">): boolean {
  if (
    Array.isArray(item.removed_ingredients) &&
    item.removed_ingredients.some((r) => /cheddar|queso/i.test(r))
  ) {
    return true;
  }
  return /\bsin\s+(queso|cheddar)\b/i.test(item.comment || "");
}

function countCheddarSlicesForModules(
  modules: ProductIngredientModule[],
  pattiesPerUnit: number,
  unitsCount: number
): number {
  let slices = 0;
  for (const m of modules) {
    if (m.isCheddarSlices || /cheddar/i.test(m.name)) {
      const perUnit = m.scaleWithPatties
        ? Math.max(0, m.quantity) * Math.max(0, pattiesPerUnit)
        : Math.max(0, m.quantity);
      slices += perUnit * unitsCount;
    }
  }
  return slices;
}

export function buildItemsSummaryFromOrders(
  orders: Array<{ items: OrderItem[] }>
): CashClosureItemSummary[] {
  const itemMap = new Map<string, CashClosureItemSummary>();
  for (const order of orders) {
    for (const item of order.items) {
      const key = `${item.name}__${item.variantLabel}`;
      const existing = itemMap.get(key);
      const revenue = item.unitPrice * item.quantity;
      if (existing) {
        existing.quantity += item.quantity;
        existing.revenue += revenue;
      } else {
        itemMap.set(key, {
          name: item.name,
          variantLabel: item.variantLabel,
          quantity: item.quantity,
          revenue,
        });
      }
    }
  }
  return Array.from(itemMap.values()).sort((a, b) => b.quantity - a.quantity);
}

export function calculateSuppliesSummary(
  orders: Array<{ items: OrderItem[] }>,
  products: Product[]
): CashClosureSuppliesSummary {
  const productsMap = new Map(products.map((p) => [p.id, p]));
  let totalPatties = 0;
  let totalCheddarSlices = 0;
  let totalTrays = 0;
  const breadsMap = new Map<string, number>();
  const extrasMap = new Map<string, number>();

  for (const order of orders) {
    for (const item of order.items) {
      const qty = Math.max(1, Math.floor(Number(item.quantity) || 1));
      const liveProd = productsMap.get(item.productId) ?? null;
      const cheddarRemovedOnLine = isCheddarRemoved(item);

      const comboComponents = liveProd?.combo_items?.length
        ? liveProd.combo_items
        : item.combo_items?.length
          ? item.combo_items
          : null;

      if (comboComponents) {
        totalTrays += getEffectiveTraysPerUnit(liveProd, item.category) * qty;
        if (liveProd?.extra_supplies?.length) {
          for (const extra of liveProd.extra_supplies) {
            addMapCount(extrasMap, extra.name.trim(), extra.quantity * qty);
          }
        }

        for (const sub of comboComponents) {
          const subTotalQty = Math.max(1, Math.floor(sub.quantity || 1)) * qty;
          const subProd = productsMap.get(sub.productId) ?? null;
          const subVariant = subProd?.variants.find((v) => v.id === sub.variantId);

          const pattiesPerUnit = Math.max(0, subVariant ? subVariant.patties : sub.patties);
          totalPatties += pattiesPerUnit * subTotalQty;

          const breadName = normalizeBreadName(
            subProd !== null ? subProd.bread : sub.bread
          );
          if (breadName) {
            addMapCount(breadsMap, breadName, subTotalQty);
          }

          if (!cheddarRemovedOnLine) {
            const subModules = subProd
              ? getEffectiveProductModules(subProd)
              : KNOWN_BURGER_MODULES[sub.productId] ??
                (pattiesPerUnit > 0
                  ? [
                      {
                        id: "cheddar",
                        name: "Fetas de cheddar",
                        quantity: 1,
                        scaleWithPatties: true,
                        isCheddarSlices: true,
                      },
                    ]
                  : []);
            totalCheddarSlices += countCheddarSlicesForModules(
              subModules,
              pattiesPerUnit,
              subTotalQty
            );
          }

          totalTrays += getEffectiveTraysPerUnit(subProd, sub.category) * subTotalQty;
          if (subProd?.extra_supplies?.length) {
            for (const extra of subProd.extra_supplies) {
              addMapCount(extrasMap, extra.name.trim(), extra.quantity * subTotalQty);
            }
          }
        }
        continue;
      }

      const liveVariant = liveProd?.variants.find((v) => v.id === item.variantId);
      const isOneClickFries = item.variantId === "combo-papas";

      const pattiesPerUnit = isOneClickFries
        ? 0
        : Math.max(0, liveVariant ? liveVariant.patties : item.patties);
      totalPatties += pattiesPerUnit * qty;

      if (!isOneClickFries) {
        const breadName = normalizeBreadName(
          liveProd !== null ? liveProd.bread : item.bread
        );
        if (breadName) {
          addMapCount(breadsMap, breadName, qty);
        }

        if (!cheddarRemovedOnLine) {
          const modules = liveProd
            ? getEffectiveProductModules(liveProd)
            : KNOWN_BURGER_MODULES[item.productId] ??
              (pattiesPerUnit > 0
                ? [
                    {
                      id: "cheddar",
                      name: "Fetas de cheddar",
                      quantity: 1,
                      scaleWithPatties: true,
                      isCheddarSlices: true,
                    },
                  ]
                : []);
          totalCheddarSlices += countCheddarSlicesForModules(modules, pattiesPerUnit, qty);
        }
      }

      totalTrays += getEffectiveTraysPerUnit(liveProd, item.category) * qty;

      if (liveProd?.extra_supplies?.length) {
        for (const extra of liveProd.extra_supplies) {
          addMapCount(extrasMap, extra.name.trim(), extra.quantity * qty);
        }
      }
    }
  }

  return {
    total_patties: totalPatties,
    breads: Array.from(breadsMap.entries())
      .map(([name, quantity]) => ({ name, quantity }))
      .sort((a, b) => b.quantity - a.quantity),
    total_cheddar_slices: totalCheddarSlices,
    total_trays: totalTrays,
    extras: Array.from(extrasMap.entries())
      .map(([name, quantity]) => ({ name, quantity }))
      .sort((a, b) => b.quantity - a.quantity),
  };
}

export function mergeSuppliesSummaries(
  summaries: CashClosureSuppliesSummary[]
): CashClosureSuppliesSummary {
  let totalPatties = 0;
  let totalCheddarSlices = 0;
  let totalTrays = 0;
  const breadsMap = new Map<string, number>();
  const extrasMap = new Map<string, number>();

  for (const s of summaries) {
    totalPatties += s.total_patties || 0;
    totalCheddarSlices += s.total_cheddar_slices || 0;
    totalTrays += s.total_trays || 0;
    for (const b of s.breads || []) {
      addMapCount(breadsMap, b.name, b.quantity);
    }
    for (const e of s.extras || []) {
      addMapCount(extrasMap, e.name, e.quantity);
    }
  }

  return {
    total_patties: totalPatties,
    breads: Array.from(breadsMap.entries())
      .map(([name, quantity]) => ({ name, quantity }))
      .sort((a, b) => b.quantity - a.quantity),
    total_cheddar_slices: totalCheddarSlices,
    total_trays: totalTrays,
    extras: Array.from(extrasMap.entries())
      .map(([name, quantity]) => ({ name, quantity }))
      .sort((a, b) => b.quantity - a.quantity),
  };
}
