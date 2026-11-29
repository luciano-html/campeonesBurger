import { NextResponse } from "next/server";
import { requireAdminPin } from "@/lib/admin-auth";
import { createOrder, getAppState } from "@/lib/repository";
import type { CreateOrderInput } from "@/lib/repository";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const authErr = await requireAdminPin(request);
  if (authErr) return authErr;

  try {
    const state = await getAppState();
    return NextResponse.json({ orders: state.orders });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error obteniendo pedidos" },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as CreateOrderInput;
    const isPos = body.source === "pos";

    if (isPos) {
      const authErr = await requireAdminPin(request);
      if (authErr) return authErr;
      if (!body.customer_name?.trim()) {
        return NextResponse.json(
          { error: "Ingresá el nombre del cliente para cargar la venta." },
          { status: 400 }
        );
      }
    } else if (!body.customer_name?.trim() || !body.customer_phone?.trim()) {
      return NextResponse.json(
        { error: "Ingresá tu nombre y teléfono para armar el pedido." },
        { status: 400 }
      );
    }

    if (body.fulfillment_type === "delivery" && !body.address?.trim()) {
      return NextResponse.json(
        { error: "Ingresá la dirección de entrega." },
        { status: 400 }
      );
    }

    const order = await createOrder(body);
    return NextResponse.json({ order }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "No se pudo crear el pedido" },
      { status: 400 }
    );
  }
}
