import type { Metadata } from "next";
import { getAppState } from "@/lib/repository";
import { AdminClient } from "@/components/admin/AdminClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Gestión · Campeones Burger",
  description: "Consola operativa de pedidos, mostrador, carta y caja de Campeones Burger.",
  icons: {
    icon: "/icon-gestor.svg",
    shortcut: "/icon-gestor.svg",
    apple: "/icon-gestor.svg",
  },
};

export default async function AdminPage() {
  const initialState = await getAppState();
  return <AdminClient initialState={initialState} />;
}
