import { NextResponse } from "next/server";
import { checkAdminPin, requireAdminPin } from "@/lib/admin-auth";
import { rateLimit } from "@/lib/rate-limit";
import { getClientIp, matchesTrackingToken, publicErrorMessage } from "@/lib/security";
import { isTrackingExpired } from "@/lib/site";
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

/**
 * Detalle de un pedido. Solo accede quien tiene el token de seguimiento (`?k=`: el `id` aleatorio
 * del pedido o su llave corta de 12 caracteres) o el gestor con PIN válido. Sin PIN, el link vence
 * 4 horas después de entregado (`410`). Los códigos `CB-XXX`
 * son secuenciales, por eso NUNCA alcanzan por sí solos.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await params;
    const token = (new URL(request.url).searchParams.get("k") ?? "").slice(0, 80);
    const isAdmin = request.headers.get("x-admin-pin")
      ? (await checkAdminPin(request)) === "ok"
      : false;

    const [order, state] = await Promise.all([
      getOrderByCode(code),
      getAppState({ includePrivate: false }),
    ]);

    if (!order || (!isAdmin && !matchesTrackingToken(token, order.id))) {
      const allowed = await rateLimit(`trk:${getClientIp(request)}`, {
        limit: 30,
        windowSeconds: 600,
      });
      return allowed
        ? NextResponse.json({ error: "Pedido no encontrado" }, { status: 404 })
        : NextResponse.json({ error: "Demasiados intentos. Probá más tarde." }, { status: 429 });
    }
    // Link vencido: 4 horas después de entregado ya no muestra datos del cliente
    if (!isAdmin && isTrackingExpired(order)) {
      return NextResponse.json(
        { error: "El seguimiento de este pedido ya venció.", expired: true },
        { status: 410 }
      );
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
      { error: publicErrorMessage(error, "Error cargando pedido") },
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
      wsp_requested?: boolean;
    };
    const valid: OrderStatus[] = [
      "pending_wsp",
      "preparing",
      "ready_pickup",
      "delivering",
      "completed",
      "cancelled",
    ];
    const patch: { status?: OrderStatus; wsp_confirmed?: boolean; wsp_requested?: boolean } = {};
    if (body.status !== undefined) {
      if (!valid.includes(body.status)) {
        return NextResponse.json({ error: "Estado inválido" }, { status: 400 });
      }
      patch.status = body.status;
    }
    if (typeof body.wsp_confirmed === "boolean") {
      patch.wsp_confirmed = body.wsp_confirmed;
    }
    if (typeof body.wsp_requested === "boolean") {
      patch.wsp_requested = body.wsp_requested;
    }
    if (
      patch.status === undefined &&
      patch.wsp_confirmed === undefined &&
      patch.wsp_requested === undefined
    ) {
      return NextResponse.json({ error: "Sin cambios válidos" }, { status: 400 });
    }

    const order = await updateOrderFields(code, patch);
    if (!order) {
      return NextResponse.json({ error: "Pedido no encontrado" }, { status: 404 });
    }
    return NextResponse.json({ order });
  } catch (error) {
    return NextResponse.json(
      { error: publicErrorMessage(error, "Error actualizando pedido") },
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
      { error: publicErrorMessage(error, "No se pudo guardar la edición") },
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
      { error: publicErrorMessage(error, "Error eliminando pedido") },
      { status: 400 }
    );
  }
}
