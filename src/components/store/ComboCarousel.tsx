"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

const AUTOPLAY_MS = 5200;
const RESUME_AFTER_TOUCH_MS = 9000;
const PROGRAMMATIC_GUARD_MS = 900;
const PROGRAMMATIC_TAIL_MS = 260;

interface ComboCarouselProps {
  children: React.ReactNode;
}

function slideStep(track: HTMLDivElement): number {
  const first = track.children[0] as HTMLElement | undefined;
  const second = track.children[1] as HTMLElement | undefined;
  if (first && second) {
    return (
      second.getBoundingClientRect().left - first.getBoundingClientRect().left
    );
  }
  return first?.getBoundingClientRect().width ?? track.clientWidth;
}

export function ComboCarousel({ children }: ComboCarouselProps) {
  const slides = useMemo(() => React.Children.toArray(children), [children]);
  const total = slides.length;

  const trackRef = useRef<HTMLDivElement>(null);
  const programmaticUntilRef = useRef(0);
  const touchedUntilRef = useRef(0);

  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduceMotion(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  const goTo = useCallback(
    (target: number) => {
      const track = trackRef.current;
      if (!track || total === 0) return;
      const next = ((target % total) + total) % total;
      const step = slideStep(track);
      programmaticUntilRef.current = Date.now() + PROGRAMMATIC_GUARD_MS;
      track.scrollTo({
        left: next * step,
        behavior: reduceMotion ? "auto" : "smooth",
      });
      setIndex(next);
    },
    [reduceMotion, total]
  );

  const handleScroll = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    if (Date.now() <= programmaticUntilRef.current) {
      // Seguimos dentro del mismo desplazamiento automático: el rebobinado al
      // primer combo es largo y no debe contarse como gesto del cliente.
      programmaticUntilRef.current = Date.now() + PROGRAMMATIC_TAIL_MS;
    } else {
      touchedUntilRef.current = Date.now() + RESUME_AFTER_TOUCH_MS;
    }
    const step = slideStep(track);
    if (step <= 0) return;
    setIndex(Math.min(total - 1, Math.max(0, Math.round(track.scrollLeft / step))));
  }, [total]);

  // Deslizamiento automático: una promo por vez, en bucle.
  useEffect(() => {
    if (total < 2 || paused || reduceMotion) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      if (Date.now() < touchedUntilRef.current) return;
      const track = trackRef.current;
      if (!track) return;
      const step = slideStep(track);
      const current = step > 0 ? Math.round(track.scrollLeft / step) : 0;
      goTo(current + 1);
    }, AUTOPLAY_MS);
    return () => window.clearInterval(timer);
  }, [goTo, paused, reduceMotion, total]);

  const nudge = (delta: number) => {
    touchedUntilRef.current = Date.now() + RESUME_AFTER_TOUCH_MS;
    goTo(index + delta);
  };

  return (
    <div
      role="group"
      aria-roledescription="carrusel"
      aria-label="Combos y promos"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div
        ref={trackRef}
        onScroll={handleScroll}
        onPointerDown={() => {
          touchedUntilRef.current = Date.now() + RESUME_AFTER_TOUCH_MS;
        }}
        className="flex snap-x snap-mandatory items-stretch gap-3 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {slides.map((slide, position) => (
          <div
            key={position}
            role="group"
            aria-roledescription="promo"
            aria-label={`Promo ${position + 1} de ${total}`}
            className="w-full shrink-0 snap-start"
          >
            {slide}
          </div>
        ))}
      </div>

      {total > 1 && (
        <div className="mt-3 flex items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => nudge(-1)}
            aria-label="Promo anterior"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-gold/45 bg-navy-surface text-gold transition hover:border-gold hover:bg-navy-elevated"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <div className="flex items-center gap-0.5">
            {slides.map((_, position) => (
              <button
                key={position}
                type="button"
                onClick={() => nudge(position - index)}
                aria-label={`Ver promo ${position + 1} de ${total}`}
                aria-current={position === index ? "true" : undefined}
                className="grid h-11 w-6 place-items-center"
              >
                <span
                  className={`block h-1.5 rounded-full transition-all duration-300 ${
                    position === index
                      ? "w-5 bg-gold"
                      : "w-1.5 bg-celeste-soft/45"
                  }`}
                />
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => nudge(1)}
            aria-label="Promo siguiente"
            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-gold/45 bg-navy-surface text-gold transition hover:border-gold hover:bg-navy-elevated"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </div>
      )}
    </div>
  );
}
