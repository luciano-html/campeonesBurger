import Link from "next/link";
import { getAppState, getOrderByCode } from "@/lib/repository";
import { OrderTrackingClient } from "@/components/store/OrderTrackingClient";

export const dynamic = "force-dynamic";

export default async function OrderTrackingPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const [order, state] = await Promise.all([getOrderByCode(code), getAppState()]);

  if (!order) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-navy-deep px-4 text-center text-[#F8FAFC]">
        <h1 className="font-display text-3xl font-extrabold uppercase">Pedido no encontrado</h1>
        <p className="mt-2 text-sm text-celeste-soft">
          No encontramos ningún pedido con el código #{code}.
        </p>
        <Link
          href="/"
          className="mt-5 rounded-xl bg-gold px-5 py-2.5 text-sm font-extrabold text-navy-deep"
        >
          Volver a la carta
        </Link>
      </main>
    );
  }

  return (
    <OrderTrackingClient
      initialOrder={order}
      whatsappNumber={state.settings.whatsapp_number}
      transferAlias={state.settings.transfer_alias}
      pickupAddress={state.settings.pickup_address}
    />
  );
}
