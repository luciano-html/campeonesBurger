"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface ComboCarouselProps {
  count: number;
  children: React.ReactNode;
}

export function ComboCarousel({ count, children }: ComboCarouselProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);

  const update = useCallback(() => {
    const el = trackRef.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    setCanPrev(el.scrollLeft > 4);
    setCanNext(el.scrollLeft < max - 4);

    const first = el.children[0] as HTMLElement | undefined;
    const second = el.children[1] as HTMLElement | undefined;
    const step =
      first && second
        ? second.getBoundingClientRect().left -
          first.getBoundingClientRect().left
        : (first?.offsetWidth ?? 0);
    if (step > 0) {
      setIndex(
        Math.min(count - 1, Math.max(0, Math.round(el.scrollLeft / step))),
      );
    }
  }, [count]);

  useEffect(() => {
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [update]);

  const move = (direction: 1 | -1) => {
    const el = trackRef.current;
    if (!el) return;
    const first = el.children[0] as HTMLElement | undefined;
    const second = el.children[1] as HTMLElement | undefined;
    const step =
      first && second
        ? second.getBoundingClientRect().left -
          first.getBoundingClientRect().left
        : (first?.offsetWidth ?? el.clientWidth);
    el.scrollBy({ left: direction * step, behavior: "smooth" });
  };

  return (
    <div>
      <div
        ref={trackRef}
        onScroll={update}
        className="flex snap-x snap-mandatory gap-3 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {children}
      </div>

      {count > 1 && (
        <div className="mt-3 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => move(-1)}
            disabled={!canPrev}
            aria-label="Combo anterior"
            className="inline-flex items-center gap-1 rounded-xl border border-gold/45 bg-navy-surface px-3 py-2 text-xs font-bold text-gold transition hover:bg-navy-elevated disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" />
            Anterior
          </button>
          <span className="text-xs font-semibold tabular-nums text-celeste-soft">
            {index + 1} / {count}
          </span>
          <button
            type="button"
            onClick={() => move(1)}
            disabled={!canNext}
            aria-label="Combo siguiente"
            className="inline-flex items-center gap-1 rounded-xl border border-gold/45 bg-navy-surface px-3 py-2 text-xs font-bold text-gold transition hover:bg-navy-elevated disabled:cursor-not-allowed disabled:opacity-40"
          >
            Siguiente
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
