"use client";

import { useId } from "react";
import { Clock } from "lucide-react";

/** Horario de entrega/retiro opcional. Vacío = lo antes posible. */
export function ScheduledTimeField({
  value,
  onChange,
  fulfillment,
}: {
  value: string;
  onChange: (next: string) => void;
  fulfillment: "delivery" | "pickup";
}) {
  const id = useId();
  const noun = fulfillment === "delivery" ? "entrega" : "retiro";
  return (
    <div>
      <label htmlFor={id} className="mb-1 flex items-center gap-1.5 text-xs font-bold text-celeste-soft">
        <Clock className="h-3.5 w-3.5" />
        Horario de {noun} (opcional)
      </label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="time"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-36 rounded-xl border border-navy-border bg-navy-deep px-3.5 py-2.5 text-sm text-[#F8FAFC] focus:border-celeste focus:outline-none [color-scheme:dark]"
        />
        {value && (
          <button
            type="button"
            onClick={() => onChange("")}
            className="rounded-lg border border-navy-border px-2.5 py-2 text-[11px] font-bold text-celeste-soft hover:text-[#F8FAFC]"
          >
            Quitar
          </button>
        )}
      </div>
      <p className="mt-1 text-[11px] text-celeste-soft/80">
        {value ? `Lo preparamos para las ${value} hs.` : `Si lo dejás vacío, sale lo antes posible.`}
      </p>
    </div>
  );
}
