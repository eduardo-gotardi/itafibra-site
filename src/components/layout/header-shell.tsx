"use client";

import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

/** Envolve o header e adiciona sombra/borda mais marcadas após rolar a página. */
export function HeaderShell({ children }: { children: React.ReactNode }) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      data-scrolled={scrolled || undefined}
      className={cn(
        "sticky top-0 z-40 border-b bg-white/95 backdrop-blur-md transition-[box-shadow,border-color] duration-300 supports-[backdrop-filter]:bg-white/90",
        scrolled ? "border-border shadow-[0_1px_12px_-4px_rgb(10_28_58/0.12)]" : "border-transparent",
      )}
    >
      {children}
    </header>
  );
}
