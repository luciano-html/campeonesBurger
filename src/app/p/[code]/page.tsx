import { TrackingPageContent } from "@/components/store/TrackingPageContent";

export const dynamic = "force-dynamic";

/** Link viejo de seguimiento: `/p/CB-XXX?k=<id completo>`. Los nuevos usan `/p/CB-XXX/<llave>`. */
export default async function OrderTrackingPage({
  params,
  searchParams,
}: {
  params: Promise<{ code: string }>;
  searchParams: Promise<{ k?: string | string[] }>;
}) {
  const { code } = await params;
  const { k } = await searchParams;
  const token = (Array.isArray(k) ? k[0] : k) ?? "";
  return <TrackingPageContent code={code} token={token} />;
}
