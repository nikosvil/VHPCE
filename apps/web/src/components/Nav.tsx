"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import BadgeToast from "./BadgeToast";
import gsap from "gsap";
import { prefersMotion, E } from "../lib/animation";
import { applyTheme, type Theme } from "../lib/theme";
import { useTheme } from "../lib/useTheme";

const LINKS: { href: string; label: string; match: (p: string) => boolean }[] = [
  { href: "/intro", label: "Intro", match: (p) => p === "/intro" },
  { href: "/start", label: "Start", match: (p) => p === "/start" },
  { href: "/learn", label: "Learn", match: (p) => p === "/learn" },
  { href: "/reference", label: "Reference", match: (p) => p === "/reference" },
  { href: "/modules", label: "Labs", match: (p) => p.startsWith("/modules") || p === "/lab" },
  { href: "/", label: "Flagship", match: (p) => p === "/" },
  { href: "/compare", label: "Compare", match: (p) => p === "/compare" },
  { href: "/playground", label: "Playground", match: (p) => p === "/playground" },
  { href: "/play", label: "Play", match: (p) => p === "/play" },
];

function ThemeToggle() {
  const theme = useTheme();
  const next: Theme = theme === "light" ? "dark" : "light";
  return (
    <button className="theme-toggle" onClick={() => applyTheme(next)} aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`}>
      {theme === "light" ? (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>
      ) : (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
      )}
    </button>
  );
}

export default function Nav() {
  const p = usePathname();
  const linksRef = useRef<HTMLDivElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const box = linksRef.current;
    const indicator = indicatorRef.current;
    if (!box || !indicator) return;
    const active = box.querySelector<HTMLElement>("a.active");
    if (!active) { gsap.set(indicator, { width: 0 }); return; }
    // keep the active link visible when the link row scrolls on narrow screens
    const target = active.offsetLeft - (box.clientWidth - active.offsetWidth) / 2;
    box.scrollTo({ left: Math.max(0, target), behavior: prefersMotion() ? "smooth" : "auto" });
    if (!prefersMotion()) { gsap.set(indicator, { left: active.offsetLeft, width: active.offsetWidth }); return; }
    const tween = gsap.to(indicator, { left: active.offsetLeft, width: active.offsetWidth, duration: 0.25, ease: E.inOut });
    return () => { tween.kill(); };
  }, [p]);

  return (
    <>
      <nav className="topnav">
        <span className="topnav-brand"><Image className="topnav-logo" src="/logo-mark.png" alt="" width={28} height={28} loading="eager" />VHPCE</span>
        <div className="topnav-links" ref={linksRef}>
          <span className="topnav-indicator" ref={indicatorRef} aria-hidden="true" />
          {LINKS.map((l) => (
            <Link key={l.href} href={l.href} className={l.match(p) ? "active" : ""} aria-current={l.match(p) ? "page" : undefined}>{l.label}</Link>
          ))}
        </div>
        <ThemeToggle />
      </nav>
      <BadgeToast />
    </>
  );
}
