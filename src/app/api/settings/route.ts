import { NextResponse } from "next/server";
import { updateStoreSettings } from "@/lib/repository";
import type { StoreSettings } from "@/types/domain";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request) {
  try {
    const body = (await request.json()) as Partial<StoreSettings>;
    const patch: Partial<Omit<StoreSettings, "id" | "updated_at">> = {};
    if (typeof body.is_open === "boolean") patch.is_open = body.is_open;
    if (typeof body.delivery_fee === "number" && body.delivery_fee >= 0) {
      patch.delivery_fee = Math.round(body.delivery_fee);
    }
    if (typeof body.whatsapp_number === "string" && body.whatsapp_number.trim()) {
      patch.whatsapp_number = body.whatsapp_number.replace(/\D/g, "");
    }
    if (typeof body.transfer_alias === "string" && body.transfer_alias.trim()) {
      patch.transfer_alias = body.transfer_alias.trim();
    }
    if (typeof body.pickup_address === "string" && body.pickup_address.trim()) {
      patch.pickup_address = body.pickup_address.trim();
    }
    if (typeof body.estimated_time === "string" && body.estimated_time.trim()) {
      patch.estimated_time = body.estimated_time.trim();
    }
    if (typeof body.schedule_label === "string" && body.schedule_label.trim()) {
      patch.schedule_label = body.schedule_label.trim();
    }
    if (typeof body.closed_message === "string") {
      patch.closed_message = body.closed_message.trim() || "Ahora estamos cerrados.";
    }
    if (typeof body.admin_pin === "string" && body.admin_pin.trim().length >= 4) {
      patch.admin_pin = body.admin_pin.trim();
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
