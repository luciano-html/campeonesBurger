import { NextResponse } from "next/server";
import { requireAdminPin } from "@/lib/admin-auth";
import { deleteProduct, updateProduct } from "@/lib/repository";
import { sanitizeText } from "@/lib/security";
import type { ProductCategory, ProductVariant } from "@/types/domain";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authErr = await requireAdminPin(request);
  if (authErr) return authErr;

  try {
    const { id } = await params;
    const body = (await request.json()) as {
      is_available?: boolean;
      variants?: ProductVariant[];
      category?: ProductCategory;
    };

    const patch: {
      is_available?: boolean;
      variants?: ProductVariant[];
      category?: ProductCategory;
    } = {};

    if (typeof body.is_available === "boolean") {
      patch.is_available = body.is_available;
    }
    if (typeof body.category === "string" && body.category.trim()) {
      patch.category = sanitizeText(body.category, 60);
    }
    if (Array.isArray(body.variants)) {
      patch.variants = body.variants
        .filter((v) => Number.isFinite(v.price) && v.price >= 0)
        .map((v) => ({
          id: sanitizeText(v.id, 30) || "unico",
          label: sanitizeText(v.label, 30) || "Precio",
          patties: Math.max(0, Math.min(20, Math.floor(Number(v.patties) || 0))),
          price: Math.round(v.price),
          compareAtPrice: v.compareAtPrice ?? null,
        }));
    }

    const product = await updateProduct(id, patch);
    if (!product) {
      return NextResponse.json({ error: "Producto no encontrado" }, { status: 404 });
    }
    return NextResponse.json({ product });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error actualizando producto" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authErr = await requireAdminPin(request);
  if (authErr) return authErr;

  try {
    const { id } = await params;
    const deleted = await deleteProduct(id);
    if (!deleted) {
      return NextResponse.json({ error: "Producto no encontrado" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error eliminando producto" },
      { status: 500 }
    );
  }
}
