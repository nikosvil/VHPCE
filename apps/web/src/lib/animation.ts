"use client";

import { useEffect } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

if (typeof window !== "undefined") {
  gsap.registerPlugin(ScrollTrigger);
}

export const E = {
  out: "power2.out",
  inOut: "power2.inOut",
  spring: "back.out(1.4)",
} as const;

export function prefersMotion(): boolean {
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function useScrollReveal(ref: React.RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const el = ref.current;
    if (!el || !prefersMotion()) return;
    gsap.set(el, { autoAlpha: 0, y: 20 });
    const st = ScrollTrigger.create({
      trigger: el,
      once: true,
      start: "top 90%",
      onEnter: () => gsap.to(el, { autoAlpha: 1, y: 0, duration: 0.5, ease: E.out }),
    });
    return () => {
      st.kill();
      gsap.killTweensOf(el);
      gsap.set(el, { y: 0, autoAlpha: 1 });
    };
  }, [ref]);
}
