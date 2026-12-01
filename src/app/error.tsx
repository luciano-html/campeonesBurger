"use client";

import { ErrorScreen } from "@/components/ErrorScreen";

export default function StoreError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorScreen error={error} reset={reset} surface="tienda" />;
}
