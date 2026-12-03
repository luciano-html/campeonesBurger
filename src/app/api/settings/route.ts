import { NextResponse } from "next/server";
import {
  applySessionCookie,
  invalidateAdminPinCache,
  pinVersionOf,
  requireAdminPin,
} from "@/lib/admin-auth";
import { requireTrashPin } from "@/lib/trash-pin";
import { updateStoreSettings } from "@/lib/repository";
import { hashPin, MIN_PIN_LENGTH, sanitizeText, publicErrorMessage } from "@/lib/security";
import { normalizeWeeklySchedule, validateWeeklySchedule } from "@/lib/store-schedule";
import type { DeliveryZone, StoreSettings } from "@/types/domain";

function slugifyZone(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || "zona"
  );
}

export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  const authErr = await requireAdminPin(request);
  if (authErr) return authErr;

  try {
    const body = (await request.json()) as Partial<StoreSettings>;
    const patch: Partial<Omit<StoreSettings, "id" | "updated_at">> = {};

    if (typeof body.is_open === "boolean") patch.is_open = body.is_open;
    if (typeof body.auto_schedule === "boolean") patch.auto_schedule = body.auto_schedule;
    if (body.weekly_schedule !== undefined) {
      const scheduleError = validateWeeklySchedule(body.weekly_schedule);
      if (scheduleError) return NextResponse.json({ error: scheduleError }, { status: 400 });
      patch.weekly_schedule = normalizeWeeklySchedule(body.weekly_schedule);
    }
    if (
      typeof body.delivery_fee === "number" &&
      Number.isFinite(body.delivery_fee) &&
      body.delivery_fee >= 0
    ) {
      patch.delivery_fee = Math.round(body.delivery_fee);
    }
    if (Array.isArray(body.delivery_zones)) {
      const zones: DeliveryZone[] = body.delivery_zones
        .slice(0, 30)
        .map((z) => {
          const name = sanitizeText(z?.name, 60);
          const price = Number(z?.price);
          return {
            id: sanitizeText(z?.id, 60) || slugifyZone(name),
            name,
            price: Number.isFinite(price) ? Math.max(0, Math.min(1_000_000, Math.round(price))) : 0,
          };
        })
        .filter((z) => z.name.length > 0);
      if (zones.length === 0) {
        return NextResponse.json(
          { error: "Dejá al menos una zona de envío activa." },
          { status: 400 }
        );
      }
      patch.delivery_zones = zones;
    }
    if (typeof body.whatsapp_number === "string") {
      const digits = body.whatsapp_number.replace(/\D/g, "").slice(0, 20);
      if (digits) patch.whatsapp_number = digits;
    }
    if (typeof body.transfer_alias === "string") {
      const clean = sanitizeText(body.transfer_alias, 80);
      if (clean) patch.transfer_alias = clean;
    }
    if (typeof body.pickup_address === "string") {
      const clean = sanitizeText(body.pickup_address, 140);
      if (clean) patch.pickup_address = clean;
    }
    if (typeof body.burgers_section_title === "string") {
      const clean = sanitizeText(body.burgers_section_title, 60);
      if (clean) patch.burgers_section_title = clean;
    }
    if (typeof body.schedule_label === "string") {
      const clean = sanitizeText(body.schedule_label, 120);
      if (clean) patch.schedule_label = clean;
    }
    if (typeof body.closed_message === "string") {
      patch.closed_message = sanitizeText(body.closed_message, 220) || "Ahora estamos cerrados.";
    }
    if (typeof body.admin_pin === "string" && body.admin_pin.trim().length > 0) {
      // Cambiar el PIN de acceso exige el PIN de seguridad del dueño (un empleado no puede).
      const pinErr = await requireTrashPin(
        request,
        (body as { security_pin?: unknown }).security_pin
      );
      if (pinErr) return pinErr;
      const cleanPin = sanitizeText(body.admin_pin, 32);
      if (cleanPin.length < MIN_PIN_LENGTH) {
        return NextResponse.json(
          { error: `El PIN debe tener al menos ${MIN_PIN_LENGTH} caracteres.` },
          { status: 400 }
        );
      }
      // El PIN se guarda hasheado (scrypt), nunca en texto plano
      patch.admin_pin = await hashPin(cleanPin);
    }

    const settings = await updateStoreSettings(patch);
    if (patch.admin_pin) {
      invalidateAdminPinCache();
      // Al cambiar el PIN se cierran las demás sesiones; esta se renueva con la nueva huella.
      return applySessionCookie(NextResponse.json({ settings }), pinVersionOf(patch.admin_pin));
    }
    return NextResponse.json({ settings });
  } catch (error) {
    return NextResponse.json(
      { error: publicErrorMessage(error, "Error guardando configuración") },
      { status: 500 }
    );
  }
}
