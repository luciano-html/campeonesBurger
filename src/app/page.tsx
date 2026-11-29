import { getAppState } from "@/lib/repository";
import { StorefrontClient } from "@/components/store/StorefrontClient";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const initialState = await getAppState({ includePrivate: false });
  return <StorefrontClient initialState={initialState} />;
}
