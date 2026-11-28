import type { ComboComponentItem, Product } from "@/types/domain";

export interface ResolvedComboComponent extends ComboComponentItem {
  description: string;
}

export function resolveComboComponents(
  comboItems?: ComboComponentItem[] | null,
  products?: Product[]
): ResolvedComboComponent[] {
  if (!Array.isArray(comboItems) || comboItems.length === 0) return [];

  const productsMap = products?.length
    ? new Map(products.map((p) => [p.id, p]))
    : null;

  return comboItems.map((sub) => {
    const liveProduct = productsMap?.get(sub.productId) ?? null;
    const liveVariant = liveProduct?.variants.find((v) => v.id === sub.variantId);
    const patties = liveVariant ? liveVariant.patties : sub.patties;

    return {
      productId: sub.productId,
      name: liveProduct?.name || sub.name,
      category: liveProduct?.category || sub.category,
      bread: liveProduct !== null ? liveProduct.bread : sub.bread,
      variantId: sub.variantId,
      variantLabel: liveVariant?.label || sub.variantLabel,
      patties: Math.max(0, Number(patties) || 0),
      quantity: Math.max(1, Math.floor(Number(sub.quantity) || 1)),
      description: liveProduct?.description || "",
    };
  });
}

export function formatComboSummary(
  comboItems?: ComboComponentItem[] | null,
  multiplier = 1,
  products?: Product[]
): string {
  const resolved = resolveComboComponents(comboItems, products);
  if (resolved.length === 0) return "";

  const factor = Math.max(1, Math.floor(Number(multiplier) || 1));
  return resolved
    .map(
      (item) =>
        `${item.quantity * factor}x ${item.name}${item.patties > 0 ? ` (${item.variantLabel})` : ""}`
    )
    .join(" + ");
}

function normalizeDescriptionText(text: string): string {
  return text
    .trim()
    .replace(/^incluye\s*:\s*/i, "")
    .replace(/\.+$/, "")
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export function hasDistinctComboDescription(
  description: string,
  comboItems?: ComboComponentItem[] | null,
  products?: Product[]
): boolean {
  const cleanDesc = description.trim();
  if (!cleanDesc) return false;
  if (!Array.isArray(comboItems) || comboItems.length === 0) return true;

  const normalizedDesc = normalizeDescriptionText(cleanDesc);
  const rawSummary = normalizeDescriptionText(formatComboSummary(comboItems, 1));
  const liveSummary = normalizeDescriptionText(formatComboSummary(comboItems, 1, products));

  return normalizedDesc !== rawSummary && normalizedDesc !== liveSummary;
}
