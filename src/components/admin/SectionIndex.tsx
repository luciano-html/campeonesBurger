"use client";

import { useCallback, useEffect, useState } from "react";

export interface SectionIndexItem {
  /** id del elemento de la página al que lleva este punto */
  id: string;
  label: string;
}

function headerBottom(): number {
  const header = document.querySelector("header");
  return header ? header.getBoundingClientRect().bottom : 0;
}

/**
 * Índice lateral con puntos: cada punto lleva a una sección, el de la sección que se está viendo
 * crece más (scroll-spy) y al pasar el mouse el resto crece un poco.
 * Pantallas anchas: todos los nombres visibles. Pantallas angostas: solo puntos, y el nombre
 * aparece en el activo o al pasar el mouse, para no tapar el contenido.
 */
export function SectionIndex({ items, ariaLabel }: { items: SectionIndexItem[]; ariaLabel: string }) {
  const [activeId, setActiveId] = useState<string | null>(items[0]?.id ?? null);
  const idsKey = items.map((i) => i.id).join("|");

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const line = headerBottom() + 40;
      const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
      let current = items[0]?.id ?? null;
      for (const item of items) {
        const el = document.getElementById(item.id);
        if (!el) continue;
        if (el.getBoundingClientRect().top <= line) current = item.id;
      }
      if (atBottom && items.length > 0) {
        // Al llegar al final de la página, las secciones cortas finales nunca cruzan la línea.
        const last = items[items.length - 1];
        if (document.getElementById(last.id)) current = last.id;
      }
      setActiveId(current);
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsKey]);

  const goTo = useCallback((id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY - (headerBottom() + 16);
    window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
    setActiveId(id);
  }, []);

  if (items.length < 2) return null;

  return (
    <nav
      aria-label={ariaLabel}
      className="fixed left-1.5 top-1/2 z-20 max-h-[70vh] -translate-y-1/2 overflow-y-auto overflow-x-hidden py-2 pr-2 [scrollbar-width:none] xl:left-4 [&::-webkit-scrollbar]:hidden"
    >
      <ul className="flex flex-col gap-3.5">
        {items.map((item) => {
          const active = item.id === activeId;
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => goTo(item.id)}
                aria-current={active ? "location" : undefined}
                className={`group flex origin-left items-center gap-2.5 text-left transition-transform duration-200 ease-out ${
                  active ? "scale-[1.3]" : "scale-100 hover:scale-[1.12]"
                }`}
              >
                <span
                  className={`h-2 w-2 shrink-0 rounded-full transition-colors duration-200 ${
                    active
                      ? "bg-celeste shadow-[0_0_0_3px_rgba(56,189,248,0.25)]"
                      : "bg-slate-500 group-hover:bg-celeste-soft"
                  }`}
                />
                <span
                  className={`whitespace-nowrap rounded-md text-[11px] font-bold transition-colors duration-200 ${
                    active
                      ? "bg-[#0A192F]/90 px-1.5 py-0.5 text-[#F8FAFC] xl:bg-transparent xl:px-0 xl:py-0"
                      : "hidden bg-[#0A192F]/90 px-1.5 py-0.5 text-celeste-soft group-hover:inline group-hover:text-[#F8FAFC] xl:inline xl:bg-transparent xl:px-0 xl:py-0"
                  }`}
                >
                  {item.label}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
