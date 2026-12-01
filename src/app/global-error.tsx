"use client";

import "./globals.css";
import { ErrorScreen } from "@/components/ErrorScreen";

/** Último recurso: si se rompe el layout raíz. Tiene que incluir `<html>` y `<body>`. */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const isPanel = typeof window !== "undefined" && window.location.pathname.startsWith("/admin");
  return (
    <html lang="es-AR">
      <body className="min-h-screen bg-navy-deep text-[#F8FAFC] antialiased">
        <ErrorScreen error={error} reset={reset} surface={isPanel ? "panel" : "tienda"} />
      </body>
    </html>
  );
}
