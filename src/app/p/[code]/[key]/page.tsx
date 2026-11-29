import { TrackingPageContent } from "@/components/store/TrackingPageContent";

export const dynamic = "force-dynamic";

/** Link corto de seguimiento: `/p/CB-XXX/<llave de 12 caracteres>`. */
export default async function OrderTrackingShortPage({
  params,
}: {
  params: Promise<{ code: string; key: string }>;
}) {
  const { code, key } = await params;
  return <TrackingPageContent code={code} token={key} />;
}
