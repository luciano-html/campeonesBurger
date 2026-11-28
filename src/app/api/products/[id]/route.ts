import { NextResponse } from "next/server";
import { updateProduct } from "@/lib/repository";
import type { ProductVariant } from "@/types/domain";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = (await request.json()) as {
      is_available?: boolean;
      variants?: ProductVariant[];
    };
    const product = await updateProduct(id, body);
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
