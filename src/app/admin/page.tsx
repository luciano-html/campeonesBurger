import { getAppState } from "@/lib/repository";
import { AdminClient } from "@/components/admin/AdminClient";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const initialState = await getAppState();
  return <AdminClient initialState={initialState} />;
}
