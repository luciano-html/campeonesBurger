import { MessageCircle } from "lucide-react";
import { DEVELOPER_NAME, DEVELOPER_PHONE, DEVELOPER_WHATSAPP_URL } from "@/lib/developer";

/** Crédito del desarrollador, al pie de la tienda y del panel. */
export function DeveloperCredit({ className = "" }: { className?: string }) {
  return (
    <p className={`text-[11px] text-celeste-soft ${className}`}>
      Sistema desarrollado por {DEVELOPER_NAME}. Contacto:{" "}
      <a
        href={DEVELOPER_WHATSAPP_URL}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`Escribir por WhatsApp a ${DEVELOPER_NAME} al ${DEVELOPER_PHONE}`}
        className="inline-flex items-center gap-1 font-semibold text-celeste underline-offset-2 hover:text-gold hover:underline tabular-nums"
      >
        <MessageCircle className="h-3 w-3" aria-hidden="true" />
        {DEVELOPER_PHONE}
      </a>
    </p>
  );
}
