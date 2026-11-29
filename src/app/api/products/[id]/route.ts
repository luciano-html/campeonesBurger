import { NextResponse } from "next/server";
import { publicErrorMessage } from "@/lib/security";
import { requireAdminPin } from "@/lib/admin-auth";
import { deleteProduct, updateProduct } from "@/lib/repository";
import type { UpdateProductInput } from "@/lib/repository";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const authErr = await requireAdminPin(request);
  if (authErr) return authErr;

  try {
    const { id } = await params;
    const body = (await request.json()) as UpdateProductInput;
    const product = await updateProduct(id, body);
    if (!product) {
      return NextResponse.json({ error: "Producto no encontrado" }, { status: 404 });
    }
    return NextResponse.json({ product });
  } catch (error) {
    return NextResponse.json(
      { error: publicErrorMessage(error, "Error actualizando producto") },
      { status: 400 }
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
      { error: publicErrorMessage(error, "Error eliminando producto") },
      { status: 500 }
    );
  }
}
