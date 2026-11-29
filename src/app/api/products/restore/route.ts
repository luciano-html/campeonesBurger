import { NextResponse } from "next/server";
import { publicErrorMessage } from "@/lib/security";
import { requireAdminPin } from "@/lib/admin-auth";
import { restoreProduct } from "@/lib/repository";
import type { Product } from "@/types/domain";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const authErr = await requireAdminPin(request);
  if (authErr) return authErr;

  try {
    const body = (await request.json()) as { product?: Product };
    if (!body.product || !body.product.id) {
      return NextResponse.json({ error: "Datos de producto inválidos" }, { status: 400 });
    }
    const restored = await restoreProduct(body.product);
    return NextResponse.json({ product: restored });
  } catch (error) {
    return NextResponse.json(
      { error: publicErrorMessage(error, "No se pudo restaurar el producto") },
      { status: 400 }
    );
  }
}
