import type {
  CategoryConfig,
  DeliveryZone,
  Product,
  ProductIngredientModule,
} from "@/types/domain";

export const DEFAULT_DELIVERY_ZONES: DeliveryZone[] = [
  { id: "centro", name: "Centro", price: 1500 },
  { id: "despues-sarmiento", name: "Después de Sarmiento", price: 2000 },
  { id: "despues-adelina", name: "Después de Adelina", price: 2000 },
  { id: "sauce-zona-mate", name: "Sauce (zona Mate)", price: 6000 },
  { id: "country", name: "Country", price: 7500 },
];

export const PRESET_INGREDIENT_MODULES: ProductIngredientModule[] = [
  {
    id: "cheddar",
    name: "Fetas de cheddar",
    quantity: 2,
    scaleWithPatties: true,
    isCheddarSlices: true,
    removableByCustomer: true,
  },
  {
    id: "bacon",
    name: "Bacon crocante",
    quantity: 1,
    scaleWithPatties: false,
    removableByCustomer: true,
  },
  {
    id: "lechuga",
    name: "Lechuga",
    quantity: 1,
    scaleWithPatties: false,
    removableByCustomer: true,
  },
  {
    id: "tomate",
    name: "Tomate",
    quantity: 1,
    scaleWithPatties: false,
    removableByCustomer: true,
  },
  {
    id: "cebolla",
    name: "Cebolla",
    quantity: 1,
    scaleWithPatties: false,
    removableByCustomer: true,
  },
  {
    id: "cebolla-picada",
    name: "Cebolla picada",
    quantity: 1,
    scaleWithPatties: false,
    removableByCustomer: true,
  },
  {
    id: "cebolla-caramelizada",
    name: "Cebolla caramelizada",
    quantity: 1,
    scaleWithPatties: false,
    removableByCustomer: true,
  },
  {
    id: "cebolla-crispy",
    name: "Cebolla crispy",
    quantity: 1,
    scaleWithPatties: false,
    removableByCustomer: true,
  },
  {
    id: "pepinillos",
    name: "Pepinillos",
    quantity: 1,
    scaleWithPatties: false,
    removableByCustomer: true,
  },
  {
    id: "salsa-tasty",
    name: "Salsa Tasty",
    quantity: 1,
    scaleWithPatties: false,
    removableByCustomer: true,
  },
  {
    id: "salsa-big-campeones",
    name: "Salsa Big Campeones",
    quantity: 1,
    scaleWithPatties: false,
    removableByCustomer: true,
  },
  {
    id: "barbacoa",
    name: "Barbacoa",
    quantity: 1,
    scaleWithPatties: false,
    removableByCustomer: true,
  },
  {
    id: "barbacoa-ahumada",
    name: "Barbacoa ahumada",
    quantity: 1,
    scaleWithPatties: false,
    removableByCustomer: true,
  },
  {
    id: "ketchup",
    name: "Ketchup",
    quantity: 1,
    scaleWithPatties: false,
    removableByCustomer: true,
  },
  {
    id: "mostaza",
    name: "Mostaza",
    quantity: 1,
    scaleWithPatties: false,
    removableByCustomer: true,
  },
  {
    id: "salsa-casa",
    name: "Salsa especial de la casa",
    quantity: 1,
    scaleWithPatties: false,
    removableByCustomer: true,
  },
];

function cheddar(slicesPerPatty: number): ProductIngredientModule {
  return {
    id: "cheddar",
    name: "Fetas de cheddar",
    quantity: slicesPerPatty,
    scaleWithPatties: true,
    isCheddarSlices: true,
    removableByCustomer: true,
  };
}

function mod(id: string, name: string): ProductIngredientModule {
  return {
    id,
    name,
    quantity: 1,
    scaleWithPatties: false,
    isCheddarSlices: false,
    removableByCustomer: true,
  };
}

export const KNOWN_BURGER_MODULES: Record<string, ProductIngredientModule[]> = {
  "nico-paz": [cheddar(1), mod("salsa-casa", "Salsa especial de la casa")],
  leyenda: [
    cheddar(1),
    mod("bacon", "Bacon crocante"),
    mod("lechuga", "Lechuga"),
    mod("tomate", "Tomate"),
    mod("cebolla", "Cebolla"),
    mod("salsa-tasty", "Salsa Tasty"),
  ],
  "julian-alvarez": [
    cheddar(2),
    mod("cebolla-picada", "Cebolla picada"),
    mod("ketchup", "Ketchup"),
    mod("mostaza", "Mostaza"),
  ],
  "toro-martinez": [cheddar(2), mod("bacon", "Bacon crocante")],
  "rodrigo-dp": [cheddar(2), mod("bacon", "Bacon crocante")],
  "leandro-paredes": [
    cheddar(2),
    mod("bacon", "Bacon crocante"),
    mod("cebolla-caramelizada", "Cebolla caramelizada"),
  ],
  "dibu-martinez": [
    cheddar(1),
    mod("bacon", "Bacon crocante"),
    mod("cebolla-crispy", "Cebolla crispy"),
    mod("barbacoa", "Barbacoa"),
  ],
  "fideo-di-maria": [
    cheddar(1),
    mod("lechuga", "Lechuga"),
    mod("tomate", "Tomate"),
    mod("cebolla-caramelizada", "Cebolla caramelizada"),
    mod("barbacoa", "Barbacoa"),
  ],
  diegote: [
    cheddar(1),
    mod("pepinillos", "Pepinillos"),
    mod("lechuga", "Lechuga"),
    mod("tomate", "Tomate"),
    mod("salsa-big-campeones", "Salsa Big Campeones"),
  ],
  "enzo-fernandez": [cheddar(2)],
  "angelito-2-0": [
    cheddar(1),
    mod("bacon", "Bacon crocante"),
    mod("cebolla-caramelizada", "Cebolla caramelizada"),
    mod("barbacoa-ahumada", "Barbacoa ahumada"),
  ],
};

export function inferModulesFromDescription(
  description: string,
  isBurger = true
): ProductIngredientModule[] {
  if (!isBurger) return [];
  const lower = (description || "").toLowerCase();
  const result: ProductIngredientModule[] = [];

  if (/doble\s+(feta\s+de\s+|capa\s+de\s+)?cheddar/.test(lower)) {
    result.push(cheddar(2));
  } else if (/cheddar/.test(lower)) {
    result.push(cheddar(1));
  }

  if (/bacon|panceta/.test(lower)) result.push(mod("bacon", "Bacon crocante"));
  if (/lechuga/.test(lower)) result.push(mod("lechuga", "Lechuga"));
  if (/tomate/.test(lower)) result.push(mod("tomate", "Tomate"));

  if (/cebolla\s+caramelizada/.test(lower)) {
    result.push(mod("cebolla-caramelizada", "Cebolla caramelizada"));
  } else if (/cebolla\s+crispy/.test(lower)) {
    result.push(mod("cebolla-crispy", "Cebolla crispy"));
  } else if (/cebolla\s+picada/.test(lower)) {
    result.push(mod("cebolla-picada", "Cebolla picada"));
  } else if (/cebolla/.test(lower)) {
    result.push(mod("cebolla", "Cebolla"));
  }

  if (/pepinillo/.test(lower)) result.push(mod("pepinillos", "Pepinillos"));
  if (/tasty/.test(lower)) result.push(mod("salsa-tasty", "Salsa Tasty"));
  if (/big\s*campeones/.test(lower)) {
    result.push(mod("salsa-big-campeones", "Salsa Big Campeones"));
  }
  if (/barbacoa\s+ahumada/.test(lower)) {
    result.push(mod("barbacoa-ahumada", "Barbacoa ahumada"));
  } else if (/barbacoa/.test(lower)) {
    result.push(mod("barbacoa", "Barbacoa"));
  }
  if (/ketchup/.test(lower)) result.push(mod("ketchup", "Ketchup"));
  if (/mostaza/.test(lower)) result.push(mod("mostaza", "Mostaza"));
  if (/salsa\s+especial/.test(lower)) {
    result.push(mod("salsa-casa", "Salsa especial de la casa"));
  }

  return result;
}

export function doesProductIncludeFries(
  product?: Pick<Product, "category" | "includes_fries" | "variants"> | null,
  categories?: CategoryConfig[]
): boolean {
  if (!product) return false;
  if (typeof product.includes_fries === "boolean") {
    return product.includes_fries;
  }
  if (product.category === "papas" || product.category === "combos") {
    return false;
  }
  if (categories?.length) {
    const found = categories.find((c) => c.id === product.category);
    if (found) return found.pricing_mode === "burgers";
  }
  return product.variants.some((v) => v.patties > 0);
}

export function getEffectiveProductModules(
  product?: Pick<
    Product,
    "id" | "category" | "description" | "ingredients" | "includes_fries" | "variants"
  > | null,
  categories?: CategoryConfig[]
): ProductIngredientModule[] {
  if (!product) return [];
  if (Array.isArray(product.ingredients)) {
    return product.ingredients.map((m) => ({ ...m }));
  }
  if (product.category === "papas" || product.category === "combos") {
    return [];
  }
  const known = KNOWN_BURGER_MODULES[product.id];
  if (known) {
    return known.map((m) => ({ ...m }));
  }
  const isBurger =
    product.variants.some((v) => v.patties > 0) ||
    doesProductIncludeFries(product, categories);
  return inferModulesFromDescription(product.description, isBurger);
}

export function getCustomerChipLabel(moduleItem: ProductIngredientModule): string {
  if (moduleItem.isCheddarSlices || /^fetas?\s+de\s+cheddar$/i.test(moduleItem.name)) {
    return "Cheddar";
  }
  return moduleItem.name;
}

export function formatRemovedIngredientsLabel(removedNames?: string[] | null): string {
  if (!Array.isArray(removedNames) || removedNames.length === 0) return "";
  return removedNames
    .map((raw) => raw.trim())
    .filter(Boolean)
    .map((name) => {
      const clean = /^fetas?\s+de\s+cheddar$/i.test(name) ? "cheddar" : name.toLowerCase();
      return clean.startsWith("sin ") ? `Sin ${clean.slice(4)}` : `Sin ${clean}`;
    })
    .join(", ");
}

export function mergeRemovedIntoComment(
  removedNames: string[] | null | undefined,
  manualComment: string
): string {
  const removedPart = formatRemovedIngredientsLabel(removedNames);
  const manual = manualComment.trim();
  if (!removedPart) return manual;
  if (!manual) return removedPart;
  if (manual.toLowerCase().includes(removedPart.toLowerCase())) return manual;
  return `${removedPart} · ${manual}`;
}

export function buildDescriptionFromModules(
  bread: string | null,
  modules: ProductIngredientModule[],
  includesFries: boolean
): string {
  const parts: string[] = [];
  if (bread?.trim()) {
    parts.push(bread.trim());
  }
  parts.push("blend de carne smash");

  for (const m of modules) {
    if (m.isCheddarSlices || /^fetas?\s+de\s+cheddar$/i.test(m.name)) {
      parts.push(m.quantity >= 2 ? "doble cheddar fundido" : "cheddar fundido");
    } else if (m.name.trim()) {
      parts.push(m.name.trim().toLowerCase());
    }
  }

  let sentence = "";
  if (parts.length === 1) {
    sentence = parts[0];
  } else if (parts.length > 1) {
    sentence = `${parts.slice(0, -1).join(", ")} y ${parts[parts.length - 1]}`;
  }
  if (sentence) {
    sentence = sentence.charAt(0).toUpperCase() + sentence.slice(1) + ".";
  }
  if (includesFries) {
    sentence = `${sentence} Incluye porción de papas.`.trim();
  }
  return sentence;
}
