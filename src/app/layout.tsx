import type { Metadata, Viewport } from "next";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource/barlow-condensed/800.css";
import "@fontsource/manrope/400.css";
import "@fontsource/manrope/500.css";
import "@fontsource/manrope/600.css";
import "@fontsource/manrope/700.css";
import "@fontsource/manrope/800.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/jetbrains-mono/700.css";
import "./globals.css";

export const metadata: Metadata = {
  title: "Campeones Burger — Pedidos Online · Santo Tomé",
  description:
    "Pedí tus burgers smash favoritas de Campeones Burger en Santo Tomé, Santa Fe y enviá tu pedido armado directo por WhatsApp.",
  icons: {
    icon: "/icon-cliente.svg",
    shortcut: "/icon-cliente.svg",
    apple: "/icon-cliente.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "#05101F",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es-AR">
      <body className="min-h-screen bg-navy-deep text-[#F8FAFC] antialiased">
        {children}
      </body>
    </html>
  );
}
