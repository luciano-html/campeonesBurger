import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Política de privacidad — Campeones Burger",
  description: "Qué datos personales pedimos, para qué los usamos y por cuánto tiempo los guardamos.",
};

const CONTACT_WHATSAPP = "3424365236";

export default function PrivacidadPage() {
  return (
    <main className="mx-auto min-h-screen max-w-2xl px-5 py-10 text-sm leading-relaxed text-celeste-soft">
      <Link href="/" className="text-xs font-bold text-gold hover:underline">
        ← Volver a la carta
      </Link>
      <h1 className="mt-4 text-2xl font-extrabold text-[#F8FAFC]">Política de privacidad</h1>
      <p className="mt-1 text-xs">Campeones Burger · Santo Tomé, Santa Fe</p>

      <section className="mt-6 space-y-2">
        <h2 className="text-base font-extrabold text-[#F8FAFC]">Qué datos pedimos</h2>
        <p>
          Tu <strong>nombre</strong>, tu <strong>teléfono</strong> y, si pedís con envío, tu{" "}
          <strong>dirección</strong>, además de lo que pedís y cómo pagás. No pedimos datos de tarjetas ni
          creamos cuentas.
        </p>
      </section>

      <section className="mt-6 space-y-2">
        <h2 className="text-base font-extrabold text-[#F8FAFC]">Para qué los usamos</h2>
        <p>
          Solo para preparar y entregar tu pedido y escribirte por WhatsApp para confirmarlo y avisarte cómo
          va. No los vendemos ni los usamos para publicidad.
        </p>
      </section>

      <section className="mt-6 space-y-2">
        <h2 className="text-base font-extrabold text-[#F8FAFC]">Cuánto tiempo los guardamos</h2>
        <p>
          Borramos tu nombre, teléfono y dirección <strong>30 días después de la entrega</strong>. Conservamos
          únicamente lo que nos exige la contabilidad (qué se vendió y por cuánto), sin tus datos
          personales. El link de seguimiento de tu pedido deja de funcionar a las 4 horas de entregado.
        </p>
        <p>
          Si nos avisás de un problema con la página («¿Algo no funciona? Avisanos»), guardamos lo que
          escribiste y datos técnicos del navegador (tipo de dispositivo y errores de la página) para
          poder arreglarlo. Ese reporte se borra a los <strong>90 días de resuelto</strong>.
        </p>
      </section>

      <section className="mt-6 space-y-2">
        <h2 className="text-base font-extrabold text-[#F8FAFC]">Quién puede verlos</h2>
        <p>
          El personal del local y los servicios que usamos para que la app funcione: Supabase (base de datos),
          Vercel (alojamiento) y WhatsApp (mensajes). Están protegidos con acceso restringido.
        </p>
      </section>

      <section className="mt-6 space-y-2">
        <h2 className="text-base font-extrabold text-[#F8FAFC]">Tus derechos</h2>
        <p>
          Podés pedirnos ver, corregir o borrar tus datos cuando quieras (Ley 25.326 de Protección de los
          Datos Personales). Escribinos por WhatsApp al{" "}
          <a href={`https://wa.me/549${CONTACT_WHATSAPP}`} className="font-bold text-gold hover:underline">
            {CONTACT_WHATSAPP}
          </a>
          . La Agencia de Acceso a la Información Pública (AAIP) es el organismo que atiende denuncias por
          incumplimientos de esta ley.
        </p>
      </section>

      <p className="mt-8 text-xs">Última actualización: noviembre de 2026.</p>
    </main>
  );
}
