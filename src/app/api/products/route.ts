import { NextResponse } from "next/server";
import { createProduct } from "@/lib/repository";
import type { ProductCategory, ProductVariant } from "@/types/domain";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      name?: string;
      category?: ProductCategory;
      bread?: string | null;
      description?: string;
      imageDataUrl?: string | null;
      variants?: ProductVariant[];
    };

    if (!body.name?.trim()) {
      return NextResponse.json({ error: "Ingresá el nombre del plato." }, { status: 400 });
    }
    if (!body.category || !["refuerzos", "titulares", "papas"].includes(body.category)) {
      return NextResponse.json({ error: "Categoría inválida." }, { status: 400 });
    }
    if (!body.description?.trim()) {
      return NextResponse.json(
        { error: "Ingresá los ingredientes o descripción del plato." },
        { status: 400 }
      );
    }

    const product = await createProduct({
      name: body.name.trim(),
      category: body.category,
      bread: body.bread?.trim() || null,
      description: body.description.trim(),
      imageDataUrl: body.imageDataUrl || null,
      variants: Array.isArray(body.variants) ? body.variants : [],
    });

    return NextResponse.json({ product }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error creando el plato" },
      { status: 400 }
    );
  }
}
