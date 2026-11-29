"use client";

import React, { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";

const SHOW_AFTER_PX = 560;

interface ScrollTopButtonProps {
  /** Hay barra de carrito fija abajo: el botón se ubica por encima. */
  raised: boolean;
}

export function ScrollTopButton({ raised }: ScrollTopButtonProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let frame = 0;
    const sync = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setVisible(window.scrollY > SHOW_AFTER_PX));
    };
    sync();
    window.addEventListener("scroll", sync, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", sync);
    };
  }, []);

  const scrollToTop = () => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <button
      type="button"
      onClick={scrollToTop}
      aria-label="Volver arriba"
      title="Volver arriba"
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      style={{
        bottom: raised
          ? "calc(6.25rem + env(safe-area-inset-bottom))"
          : "calc(1.25rem + env(safe-area-inset-bottom))",
      }}
      className={`fixed right-4 z-40 grid h-12 w-12 place-items-center rounded-full border border-celeste/50 bg-navy-elevated/95 text-[#F8FAFC] shadow-[0_8px_24px_rgba(3,9,20,0.55)] backdrop-blur-md transition-[opacity,transform,bottom,border-color,background-color] duration-300 ease-out hover:border-celeste hover:bg-navy-border motion-reduce:transition-none sm:right-6 ${
        visible
          ? "translate-y-0 scale-100 opacity-100"
          : "pointer-events-none translate-y-3 scale-90 opacity-0"
      }`}
    >
      <ArrowUp className="h-5 w-5" strokeWidth={2.5} />
    </button>
  );
}
