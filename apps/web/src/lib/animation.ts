"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

export const mm = gsap.matchMedia();

export const E = {
  out: "power2.out",
  inOut: "power2.inOut",
  spring: "back.out(1.4)",
} as const;

export function useScrollReveal(ref: React.RefObject<HTMLElement | null>): void {
  const added = useRef(false);
  useEffect(() => {
    if (added.current || !ref.current) return;
    added.current = true;
    const el = ref.current;
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      ScrollTrigger.create({
        trigger: el,
        once: true,
        start: "top 90%",
        onEnter: () =>
          gsap.from(el, { y: 20, autoAlpha: 0, duration: 0.5, ease: E.out }),
      });
      return () => {};
    });
    return () => mm.revert();
  }, [ref]);
}
