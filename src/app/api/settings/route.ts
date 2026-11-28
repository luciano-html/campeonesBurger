import { NextResponse } from "next/server";
import { requireAdminPin } from "@/lib/admin-auth";
import { updateStoreSettings } from "@/lib/repository";
import { sanitizeText } from "@/lib/security";
import type { StoreSettings } from "@/types/domain";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  const authErr = await requireAdminPin(request);
  if (authErr) return authErr;

  try {
    const body = (await request.json()) as Partial<StoreSettings>;
    const patch: Partial<Omit<StoreSettings, "id" | "updated_at">> = {};

    if (typeof body.is_open === "boolean") patch.is_open = body.is_open;
    if (
      typeof body.delivery_fee === "number" &&
      Number.isFinite(body.delivery_fee) &&
      body.delivery_fee >= 0
    ) {
      patch.delivery_fee = Math.round(body.delivery_fee);
    }
    if (
      typeof body.combo_papas_discount_pct === "number" &&
      Number.isFinite(body.combo_papas_discount_pct)
    ) {
      patch.combo_papas_discount_pct = Math.max(
        0,
        Math.min(90, Math.round(body.combo_papas_discount_pct))
      );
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
      const cleanPin = sanitizeText(body.admin_pin, 32);
      if (cleanPin.length < 4) {
        return NextResponse.json(
          { error: "El PIN debe tener al menos 4 dígitos." },
          { status: 400 }
        );
      }
      patch.admin_pin = cleanPin;
    }

    const settings = await updateStoreSettings(patch);
    return NextResponse.json({ settings });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Error guardando configuración" },
      { status: 500 }
    );
  }
}
