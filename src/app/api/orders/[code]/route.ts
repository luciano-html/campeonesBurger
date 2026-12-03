import { NextResponse } from "next/server";
import { checkAdminPin, requireAdminPin } from "@/lib/admin-auth";
import { rateLimit } from "@/lib/rate-limit";
import { verifyTrashPin } from "@/lib/trash-pin";
import { getClientIp, matchesTrackingToken, publicErrorMessage } from "@/lib/security";
import { isTrackingExpired } from "@/lib/site";
import {
  deleteOrder,
  getAppState,
  getOrderByCode,
  updateOrderFields,
  updateOrderFull,
} from "@/lib/repository";
import type { OrderFieldsPatch, UpdateOrderFullInput } from "@/lib/repository";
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
    const isAdmin = (await checkAdminPin(request)) === "ok";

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
      delivery_zone_id?: string | null;
      delivery_fee?: number;
    };
    const valid: OrderStatus[] = [
      "pending_wsp",
      "preparing",
      "ready_pickup",
      "delivering",
      "completed",
      "cancelled",
    ];
    const patch: OrderFieldsPatch = {};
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
    // Envío: lo fija el empleado (zona de la lista o monto manual) ANTES de pedir confirmación.
    const wantsShipping =
      typeof body.delivery_zone_id === "string" || body.delivery_fee !== undefined;
    if (wantsShipping) {
      const current = await getOrderByCode(code);
      if (!current) {
        return NextResponse.json({ error: "Pedido no encontrado" }, { status: 404 });
      }
      if (current.fulfillment_type !== "delivery") {
        return NextResponse.json({ error: "El pedido no es delivery" }, { status: 400 });
      }
      let fee = 0;
      let zoneId: string;
      let zoneName: string | null = null;
      if (body.delivery_zone_id && body.delivery_zone_id !== "manual") {
        const state = await getAppState({ includePrivate: false });
        const zone = state.settings.delivery_zones.find((z) => z.id === body.delivery_zone_id);
        if (!zone) return NextResponse.json({ error: "Zona inválida" }, { status: 400 });
        fee = zone.price;
        zoneId = zone.id;
        zoneName = zone.name;
      } else {
        const manual = Math.round(Number(body.delivery_fee));
        if (!Number.isFinite(manual) || manual < 0 || manual > 100000) {
          return NextResponse.json({ error: "Monto de envío inválido" }, { status: 400 });
        }
        fee = manual;
        zoneId = "manual";
      }
      patch.delivery_fee = fee;
      patch.delivery_zone_id = zoneId;
      patch.delivery_zone_name = zoneName;
      patch.total = current.subtotal + fee;
    }
    if (
      patch.status === undefined &&
      patch.wsp_confirmed === undefined &&
      patch.wsp_requested === undefined &&
      patch.delivery_fee === undefined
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

/**
 * Eliminación DEFINITIVA de una comanda. Solo para comandas ya canceladas (vista «Canceladas») y
 * con el PIN de borrado. El «Eliminar» normal del tablero NO borra: pasa la comanda a cancelada.
 */
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ code: string }> }
) {
  const authErr = await requireAdminPin(request);
  if (authErr) return authErr;

  try {
    const { code } = await params;
    const body = (await request.json().catch(() => ({}))) as { pin?: unknown };

    const key = `trashpin:${getClientIp(request)}`;
    const limit = { limit: 5, windowSeconds: 600 };
    if (!(await rateLimit(key, { ...limit, increment: false }))) {
      return NextResponse.json(
        { error: "Demasiados intentos. Probá de nuevo en unos minutos." },
        { status: 429 }
      );
    }
    if (!verifyTrashPin(body.pin)) {
      await rateLimit(key, limit);
      return NextResponse.json({ error: "PIN incorrecto." }, { status: 403 });
    }

    const current = await getOrderByCode(code);
    if (!current) {
      return NextResponse.json({ error: "Pedido no encontrado" }, { status: 404 });
    }
    if (current.status !== "cancelled") {
      return NextResponse.json(
        { error: "Solo se pueden eliminar definitivamente comandas canceladas." },
        { status: 400 }
      );
    }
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
