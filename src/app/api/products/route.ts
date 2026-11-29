import { NextResponse } from "next/server";
import { requireAdminPin } from "@/lib/admin-auth";
import { createProduct } from "@/lib/repository";
import { sanitizeText, publicErrorMessage } from "@/lib/security";
import type {
  ComboComponentItem,
  ProductCategory,
  ProductSupplyItem,
  ProductVariant,
} from "@/types/domain";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const authErr = await requireAdminPin(request);
  if (authErr) return authErr;

  try {
    const body = (await request.json()) as {
      name?: string;
      category?: ProductCategory;
      bread?: string | null;
      description?: string;
      imageDataUrl?: string | null;
      variants?: ProductVariant[];
      combo_items?: ComboComponentItem[] | null;
      trays_per_unit?: number | null;
      extra_supplies?: ProductSupplyItem[] | null;
    };

    const name = sanitizeText(body.name, 80);
    const category = sanitizeText(body.category, 60);
    const description = sanitizeText(body.description, 400);

    if (!name) {
      return NextResponse.json({ error: "Ingresá el nombre del plato o combo." }, { status: 400 });
    }
    if (!category) {
      return NextResponse.json({ error: "Categoría inválida." }, { status: 400 });
    }
    if (!description) {
      return NextResponse.json(
        { error: "Ingresá los ingredientes o descripción." },
        { status: 400 }
      );
    }

    const rawVariants = Array.isArray(body.variants) ? body.variants : [];
    const variants: ProductVariant[] = rawVariants
      .filter((v) => Number.isFinite(v.price) && v.price >= 0)
      .map((v) => ({
        id: sanitizeText(v.id, 30) || "unico",
        label: sanitizeText(v.label, 30) || "Precio",
        patties: Math.max(0, Math.min(20, Math.floor(Number(v.patties) || 0))),
        price: Math.round(v.price),
        compareAtPrice: v.compareAtPrice ?? null,
      }));

    const product = await createProduct({
      name,
      category,
      bread: body.bread === null ? null : body.bread ? sanitizeText(body.bread, 60) : null,
      description,
      imageDataUrl: body.imageDataUrl || null,
      variants,
      combo_items: Array.isArray(body.combo_items) ? body.combo_items : null,
      trays_per_unit:
        typeof body.trays_per_unit === "number" ? body.trays_per_unit : null,
      extra_supplies: Array.isArray(body.extra_supplies) ? body.extra_supplies : null,
    });

    return NextResponse.json({ product }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: publicErrorMessage(error, "Error creando el plato") },
      { status: 400 }
    );
  }
}
