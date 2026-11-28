import { NextResponse } from "next/server";
import { getAppState, getOrderByCode, updateOrderStatus } from "@/lib/repository";
import type { OrderStatus } from "@/types/domain";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await params;
    const [order, state] = await Promise.all([getOrderByCode(code), getAppState()]);
    if (!order) {
      return NextResponse.json({ error: "Pedido no encontrado" }, { status: 404 });
    }
    return NextResponse.json({
      order,
      settings: {
        whatsapp_number: state.settings.whatsapp_number,
        transfer_alias: state.settings.transfer_alias,
        pickup_address: state.settings.pickup_address,
        estimated_time: state.settings.estimated_time,
      },
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error cargando pedido" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await params;
    const body = (await request.json()) as { status?: OrderStatus };
    const valid: OrderStatus[] = [
      "pending_wsp",
      "preparing",
      "delivering",
      "completed",
      "cancelled",
    ];
    if (!body.status || !valid.includes(body.status)) {
      return NextResponse.json({ error: "Estado inválido" }, { status: 400 });
    }
    const order = await updateOrderStatus(code, body.status);
    if (!order) {
      return NextResponse.json({ error: "Pedido no encontrado" }, { status: 404 });
    }
    return NextResponse.json({ order });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error actualizando pedido" },
      { status: 500 }
    );
  }
}
