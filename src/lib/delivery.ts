import type { StoreSettings } from "@/types/domain";

/** Precio "desde" del envío: se muestra al cliente; el costo final se confirma por WhatsApp. */
export function getDeliveryFromPrice(
  settings: Pick<StoreSettings, "delivery_zones" | "delivery_fee">
): number {
  if (settings.delivery_zones?.length) {
    return Math.min(...settings.delivery_zones.map((z) => z.price));
  }
  return settings.delivery_fee;
}
