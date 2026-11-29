import { NextResponse } from "next/server";
import { requireAdminPin } from "@/lib/admin-auth";
import { restoreOrder } from "@/lib/repository";
import type { Order } from "@/types/domain";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const authErr = await requireAdminPin(request);
  if (authErr) return authErr;

  try {
    const body = (await request.json()) as { order?: Order };
    if (!body.order || !body.order.code) {
      return NextResponse.json({ error: "Datos de comanda inválidos" }, { status: 400 });
    }
    const restored = await restoreOrder(body.order);
    return NextResponse.json({ order: restored });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "No se pudo restaurar la comanda" },
      { status: 400 }
    );
  }
}
