import { NextResponse } from "next/server";
import { requireAdminPin } from "@/lib/admin-auth";
import {
  deleteOrder,
  getAppState,
  getOrderByCode,
  updateOrderFields,
  updateOrderFull,
} from "@/lib/repository";
import type { UpdateOrderFullInput } from "@/lib/repository";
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
  const authErr = await requireAdminPin(request);
  if (authErr) return authErr;

  try {
    const { code } = await params;
    const body = (await request.json()) as {
      status?: OrderStatus;
      wsp_confirmed?: boolean;
    };
    const valid: OrderStatus[] = [
      "pending_wsp",
      "preparing",
      "ready_pickup",
      "delivering",
      "completed",
      "cancelled",
    ];
    const patch: { status?: OrderStatus; wsp_confirmed?: boolean } = {};
    if (body.status !== undefined) {
      if (!valid.includes(body.status)) {
        return NextResponse.json({ error: "Estado inválido" }, { status: 400 });
      }
      patch.status = body.status;
    }
    if (typeof body.wsp_confirmed === "boolean") {
      patch.wsp_confirmed = body.wsp_confirmed;
    }
    if (patch.status === undefined && patch.wsp_confirmed === undefined) {
      return NextResponse.json({ error: "Sin cambios válidos" }, { status: 400 });
    }

    const order = await updateOrderFields(code, patch);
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

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ code: string }> }
) {
  const authErr = await requireAdminPin(request);
  if (authErr) return authErr;

  try {
    const { code } = await params;
    const body = (await request.json()) as UpdateOrderFullInput;
    const order = await updateOrderFull(code, body);
    if (!order) {
      return NextResponse.json({ error: "Pedido no encontrado" }, { status: 404 });
    }
    return NextResponse.json({ order });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "No se pudo guardar la edición" },
      { status: 400 }
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ code: string }> }
) {
  const authErr = await requireAdminPin(request);
  if (authErr) return authErr;

  try {
    const { code } = await params;
    const deleted = await deleteOrder(code);
    if (!deleted) {
      return NextResponse.json({ error: "Pedido no encontrado" }, { status: 404 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error eliminando pedido" },
      { status: 400 }
    );
  }
}
