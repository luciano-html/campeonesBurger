import { NextResponse } from "next/server";
import { requireAdminPin } from "@/lib/admin-auth";
import { rateLimit } from "@/lib/rate-limit";
import { getClientIp, publicErrorMessage } from "@/lib/security";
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
      { error: publicErrorMessage(error, "Error obteniendo pedidos") },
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

    if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 40) {
      return NextResponse.json(
        { error: "El pedido debe tener entre 1 y 40 productos." },
        { status: 400 }
      );
    }

    if (!isPos) {
      // Anti-spam: por IP y por teléfono (varias personas pueden compartir IP en redes móviles)
      const phoneKey = String(body.customer_phone ?? "").replace(/\D/g, "").slice(-10);
      const okIp = await rateLimit(`ord:${getClientIp(request)}`, { limit: 12, windowSeconds: 600 });
      const okPhone = phoneKey
        ? await rateLimit(`ordp:${phoneKey}`, { limit: 4, windowSeconds: 600 })
        : true;
      if (!okIp || !okPhone) {
        return NextResponse.json(
          { error: "Enviaste muchos pedidos seguidos. Esperá unos minutos y probá de nuevo." },
          { status: 429, headers: { "Retry-After": "600" } }
        );
      }
    }

    const order = await createOrder(body);
    return NextResponse.json({ order }, { status: 201 });
  } catch (error) {
    return NextResponse.json(
      { error: publicErrorMessage(error, "No se pudo crear el pedido") },
      { status: 400 }
    );
  }
}
