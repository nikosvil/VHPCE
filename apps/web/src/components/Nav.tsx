"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import BadgeToast from "./BadgeToast";
import gsap from "gsap";
import { mm, E } from "../lib/animation";

export default function Nav() {
  const p = usePathname();
  const navRef = useRef<HTMLElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const nav = navRef.current;
    const indicator = indicatorRef.current;
    if (!nav || !indicator) return;
    const active = nav.querySelector<HTMLElement>("a.active");
    if (!active) return;
    gsap.set(indicator, { left: active.offsetLeft, width: active.offsetWidth });
  }, []);

  useEffect(() => {
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const nav = navRef.current;
      const indicator = indicatorRef.current;
      if (!nav || !indicator) return;
      const active = nav.querySelector<HTMLElement>("a.active");
      if (!active) return;
      gsap.to(indicator, { left: active.offsetLeft, width: active.offsetWidth, duration: 0.25, ease: E.inOut });
      return () => mm.revert();
    });
    return () => mm.revert();
  }, [p]);

  return (
    <>
      <nav className="topnav" ref={navRef}>
        <span className="topnav-brand">VHPCE</span>
        <span className="topnav-indicator" ref={indicatorRef} aria-hidden="true" />
        <Link href="/intro" className={p === "/intro" ? "active" : ""}>Intro</Link>
        <Link href="/start" className={p === "/start" ? "active" : ""}>Start</Link>
        <Link href="/learn" className={p === "/learn" ? "active" : ""}>Learn</Link>
        <Link href="/reference" className={p === "/reference" ? "active" : ""}>Reference</Link>
        <Link href="/modules" className={p.startsWith("/modules") || p === "/lab" ? "active" : ""}>Labs</Link>
        <Link href="/" className={p === "/" ? "active" : ""}>Flagship</Link>
        <Link href="/compare" className={p === "/compare" ? "active" : ""}>Compare</Link>
        <Link href="/playground" className={p === "/playground" ? "active" : ""}>Playground</Link>
        <Link href="/play" className={p === "/play" ? "active" : ""}>Play</Link>
      </nav>
      <BadgeToast />
    </>
  );
}
