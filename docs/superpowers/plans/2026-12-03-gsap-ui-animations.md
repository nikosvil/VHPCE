# GSAP UI Animations Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add GSAP-powered animation to six areas of the VHPCE UI — stagger entrances, result reveals, step transitions, a sliding nav indicator, and scroll-triggered reveals — while guaranteeing zero animation for `prefers-reduced-motion` users.

**Architecture:** A shared `animation.ts` lib wraps GSAP's matchMedia instance and registers ScrollTrigger; every animation is gated inside `mm.add("(prefers-reduced-motion: no-preference)", ...)`. Components import helpers from that lib; none import GSAP directly except `animation.ts`. An `AnimatedCard` wrapper handles scroll reveals so individual page components stay clean.

**Tech Stack:** GSAP 3 (`gsap` npm package, includes ScrollTrigger), React 19, Next.js 16 App Router, TypeScript.

**Spec:** `docs/superpowers/specs/2026-12-03-gsap-manim-visualizations-design.md`

## Global Constraints

- GSAP installed in `apps/web` only (not a workspace package) — `pnpm add gsap` from `apps/web/`
- Every GSAP tween/timeline/ScrollTrigger lives inside `mm.add("(prefers-reduced-motion: no-preference)", ...)` — zero animation fires when reduced-motion is set
- Use CSS custom properties for colors: `var(--accent)`, `var(--accent2)`, `var(--good)`, `var(--warn)`, `var(--bad)` — no hardcoded hex in GSAP calls
- All animated components are `"use client"` and already are; never add GSAP to a server component
- `useEffect` cleanup: every tween/timeline returned from mm must be killed; return `() => mm.revert()` from effects
- `drawScaling()` in `packages/viz` is NOT modified; chart draw-in runs in the caller's `useEffect` after the D3 call
- Lint must pass: `pnpm --filter web lint`; TypeScript must compile: `pnpm --filter web typecheck`

## Review Focus

1. **GSAP tween not killed on unmount** — `useEffect` returns `() => tween.kill()` or `() => mm.revert()`; a missing cleanup leaks callbacks and can call `setState` after unmount.
2. **`drawScaling` called before ref is attached** — `svgRef.current` can be null on first render; check before calling `getTotalLength()`.
3. **Step transition during in-flight animation** — if the user clicks Next before the slide-in completes, two tweens fight; use `overwrite: true` on the incoming tween.
4. **ScrollTrigger fires before DOM layout** — register ScrollTrigger inside the `mm.add` callback, not at module level; use `once: true` so it fires at most once per element.
5. **Nav indicator on initial render** — the sliding indicator must position itself immediately on mount without a visible slide-from-zero; set initial position with `gsap.set`, not `gsap.to`.

---

### Task 1: GSAP install + `animation.ts` lib + `AnimatedCard` component

**Files:**
- Modify: `apps/web/package.json` (add `gsap` dependency)
- Create: `apps/web/src/lib/animation.ts`
- Create: `apps/web/src/components/AnimatedCard.tsx`

**Interfaces:**
- Produces:
  - `mm: gsap.MatchMedia` — singleton exported from `animation.ts`; all tasks import this
  - `useScrollReveal(ref: React.RefObject<HTMLElement | null>): void` — hook exported from `animation.ts`
  - `<AnimatedCard className? style?>` — React component that wraps children in a `<div>` and calls `useScrollReveal` on itself

- [ ] **Step 1: Install GSAP**

```powershell
cd apps/web; pnpm add gsap
```

- [ ] **Step 2: Verify install**

```powershell
pnpm --filter web typecheck
```
Expected: passes (or same errors as before — GSAP types are bundled)

- [ ] **Step 3: Write `apps/web/src/lib/animation.ts`**

```ts
// Singleton matchMedia — import `mm` and use mm.add(...) for every tween.
// ScrollTrigger registered here so no component imports gsap/ScrollTrigger directly.
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

if (typeof window !== "undefined") gsap.registerPlugin(ScrollTrigger);

export const mm = gsap.matchMedia();

export const E = {
  out: "power2.out",
  inOut: "power2.inOut",
  spring: "back.out(1.4)",
} as const;

export function useScrollReveal(ref: React.RefObject<HTMLElement | null>): void {
  // Signature only — import React.useEffect inside function body.
  // On mount, inside mm.add("(prefers-reduced-motion: no-preference)", ...):
  //   ScrollTrigger.create({ trigger: ref.current, once: true,
  //     onEnter: () => gsap.from(ref.current, { y: 20, autoAlpha: 0, duration: 0.5, ease: E.out }) })
  // Return () => mm.revert() from the useEffect.
}
```

- [ ] **Step 4: Write `apps/web/src/components/AnimatedCard.tsx`**

Thin wrapper: `<div ref={divRef} className={className} style={style}>{children}</div>`, calls `useScrollReveal(divRef)`. Props: `children`, optional `className`, optional `style`.

- [ ] **Step 5: Typecheck**

```powershell
pnpm --filter web typecheck
```
Expected: PASS

- [ ] **Step 6: Lint**

```powershell
pnpm --filter web lint
```
Expected: PASS

- [ ] **Step 7: Commit**

```
git add apps/web/package.json apps/web/src/lib/animation.ts apps/web/src/components/AnimatedCard.tsx
git commit -m "feat: add GSAP, animation lib, AnimatedCard scroll-reveal wrapper"
```

---

### Task 2: Flagship result reveal (count-up + chart draw-in + eb slide-in)

**Files:**
- Modify: `apps/web/src/components/Flagship.tsx`

**Interfaces:**
- Consumes: `mm`, `E` from `apps/web/src/lib/animation.ts`
- Flagship already has `svgRef` pointing at the `<svg>` where `drawScaling` renders; the `.hero .big` number display; and `.eb` explanation boxes.

- [ ] **Step 1: Locate the result-render `useEffect` in `Flagship.tsx`**

Find the `useEffect` that calls `drawScaling(svgRef.current, ...)`. Note its line number. The count-up and chart draw-in both live here.

- [ ] **Step 2: Add count-up animation**

After the existing `drawScaling` call, inside `mm.add("(prefers-reduced-motion: no-preference)", () => { ... return () => mm.revert(); })`:

```ts
// count-up: animate a plain object; update displaySp state on each tick
const obj = { val: 0 };
const tween = gsap.to(obj, {
  val: result.current.speedup,
  duration: 0.8,
  ease: E.out,
  onUpdate() { setDisplaySp(parseFloat(obj.val.toFixed(2))); },
});
return () => tween.kill();
```

Add `displaySp` state (`useState<number | null>(null)`); use `displaySp` in the `.big` span instead of the raw value. Reset to `null` when a new run starts.

- [ ] **Step 3: Add chart draw-in animation**

Immediately after `drawScaling`, still inside the `mm.add` callback:

```ts
// The main speedup path is the last <path> child of the SVG with stroke-width 2.5
const svg = svgRef.current;
if (!svg) return;
const paths = svg.querySelectorAll<SVGPathElement>("path");
const speedupPath = paths[paths.length - 1]; // accent, stroke-width 2.5
const len = speedupPath.getTotalLength();
gsap.set(speedupPath, { strokeDasharray: len, strokeDashoffset: len });
gsap.to(speedupPath, { strokeDashoffset: 0, duration: 0.6, ease: E.out, delay: 0.1 });
```

- [ ] **Step 4: Add `.eb` explanation box slide-in**

After result lands, select all `.eb` elements inside the result section and stagger them in:

```ts
gsap.from(".eb", { y: 10, autoAlpha: 0, duration: 0.4, stagger: 0.08, delay: 0.5, ease: E.out });
```

- [ ] **Step 5: Run the dev server and verify visually**

```powershell
pnpm --filter web dev
```

Navigate to `/`, run any experiment. Confirm: speedup number counts up, chart line draws in left-to-right, explanation boxes fade in. Confirm no animation when `prefers-reduced-motion: reduce` is set in the OS.

- [ ] **Step 6: Typecheck + lint**

```powershell
pnpm --filter web typecheck; pnpm --filter web lint
```
Expected: both PASS

- [ ] **Step 7: Commit**

```
git add apps/web/src/components/Flagship.tsx
git commit -m "feat: GSAP result reveal — count-up, chart draw-in, explanation slide-in"
```

---

### Task 3: Intro stagger entrance

**Files:**
- Modify: `apps/web/src/components/Intro.tsx`

**Interfaces:**
- Consumes: `mm`, `E` from `animation.ts`

- [ ] **Step 1: Add refs and entrance animation**

Add `headerRef` on the `<header>` and `gridRef` on `.intro-grid`. On mount, inside `mm.add(...)`:

```ts
gsap.from(headerRef.current, { y: 16, autoAlpha: 0, duration: 0.5, ease: E.out });
gsap.from(gridRef.current!.children, {
  y: 24, autoAlpha: 0, duration: 0.45, stagger: 0.08, ease: E.spring, delay: 0.15,
});
return () => mm.revert();
```

Initial `autoAlpha: 0` on elements before animation fires: set `visibility: hidden` via inline style on `gridRef` items, removed by GSAP on play. Or use GSAP `from` which sets the start state immediately.

- [ ] **Step 2: Verify visually**

Navigate to `/intro`. Cards fan in from below on page load. No layout shift.

- [ ] **Step 3: Typecheck + lint**

```powershell
pnpm --filter web typecheck; pnpm --filter web lint
```

- [ ] **Step 4: Commit**

```
git add apps/web/src/components/Intro.tsx
git commit -m "feat: GSAP stagger entrance on Intro section cards"
```

---

### Task 4: FirstRun step slide transition

**Files:**
- Modify: `apps/web/src/components/FirstRun.tsx`

**Interfaces:**
- Consumes: `mm`, `E` from `animation.ts`
- FirstRun has `step` state (0–2) and a `.fr-grid` container that holds both columns.

- [ ] **Step 1: Add `gridRef` and slide logic**

Add `gridRef` on the `.fr-grid` div. Add a `prevStep` ref (`useRef(step)`).

In a `useEffect` on `[step]`:

```ts
mm.add("(prefers-reduced-motion: no-preference)", () => {
  const dir = step > prevStep.current ? -1 : 1; // -1 = forward (slide left out)
  const tl = gsap.timeline();
  tl.to(gridRef.current, { x: dir * 40, autoAlpha: 0, duration: 0.18, ease: E.inOut })
    .set(gridRef.current, { x: -dir * 40 })
    .to(gridRef.current, { x: 0, autoAlpha: 1, duration: 0.22, ease: E.out, overwrite: true });
  prevStep.current = step;
  return () => tl.kill();
});
```

- [ ] **Step 2: Verify visually**

Navigate to `/start`. Click Next and Back; content slides smoothly. Clicking rapidly does not stack animations.

- [ ] **Step 3: Typecheck + lint**

```powershell
pnpm --filter web typecheck; pnpm --filter web lint
```

- [ ] **Step 4: Commit**

```
git add apps/web/src/components/FirstRun.tsx
git commit -m "feat: GSAP slide transition between FirstRun steps"
```

---

### Task 5: Nav sliding active indicator

**Files:**
- Modify: `apps/web/src/components/Nav.tsx`

**Interfaces:**
- Consumes: `mm`, `E` from `animation.ts`
- Nav already has `usePathname()` to track the active route.

- [ ] **Step 1: Add indicator element and refs**

Add `navRef` on the `<nav>` element. Add `indicatorRef` on a new `<span className="topnav-indicator" ref={indicatorRef} aria-hidden="true" />` appended inside the nav (after the last link).

Add CSS to `globals.css`:

```css
.topnav { position: relative; }
.topnav-indicator {
  position: absolute;
  bottom: 0;
  height: 2px;
  background: var(--accent);
  pointer-events: none;
  will-change: transform, width;
}
```

- [ ] **Step 2: Animate indicator on route change**

In a `useEffect` on `[pathname]`:

```ts
mm.add("(prefers-reduced-motion: no-preference)", () => {
  const nav = navRef.current;
  const indicator = indicatorRef.current;
  if (!nav || !indicator) return;
  const active = nav.querySelector<HTMLElement>("a.active");
  if (!active) return;
  const { offsetLeft, offsetWidth } = active;
  gsap.to(indicator, { left: offsetLeft, width: offsetWidth, duration: 0.25, ease: E.inOut });
  return () => mm.revert();
});
// Also set initial position on mount (no animation):
// useEffect(() => { gsap.set(indicator, { left: ..., width: ... }); }, [])
```

Initial mount uses `gsap.set` (no tween) so there's no slide-from-zero flash.

- [ ] **Step 3: Verify visually**

Click between nav links. Indicator slides smoothly under the new active link.

- [ ] **Step 4: Typecheck + lint**

```powershell
pnpm --filter web typecheck; pnpm --filter web lint
```

- [ ] **Step 5: Commit**

```
git add apps/web/src/components/Nav.tsx apps/web/src/app/globals.css
git commit -m "feat: GSAP sliding active indicator in nav"
```

---

### Task 6: Global scroll reveals

**Files:**
- Modify: `apps/web/src/components/Intro.tsx`, `apps/web/src/components/Learn.tsx`, `apps/web/src/components/Reference.tsx`
- (AnimatedCard already created in Task 1)

**Interfaces:**
- Consumes: `<AnimatedCard>` from `AnimatedCard.tsx`
- Wraps existing `.card` sections — no change to their className or style

- [ ] **Step 1: Wrap `.card` sections in Intro with `AnimatedCard`**

In `Intro.tsx`, replace the two `<section className="card" ...>` wrappers with `<AnimatedCard className="card" ...>`. The inner content stays identical.

- [ ] **Step 2: Wrap `.card` sections in Learn.tsx**

Same pattern — wrap each top-level `<section className="card">` with `<AnimatedCard className="card">`. Read `Learn.tsx` first to identify how many sections exist.

- [ ] **Step 3: Wrap `.card` sections in Reference.tsx**

Read `Reference.tsx`; wrap the main card-level containers.

- [ ] **Step 4: Verify visually**

Scroll down each page slowly. Cards fade+rise in as they enter the viewport. Cards already in view on load animate immediately (ScrollTrigger `start: "top 90%"` default).

- [ ] **Step 5: Typecheck + lint**

```powershell
pnpm --filter web typecheck; pnpm --filter web lint
```

- [ ] **Step 6: Commit**

```
git add apps/web/src/components/Intro.tsx apps/web/src/components/Learn.tsx apps/web/src/components/Reference.tsx
git commit -m "feat: scroll-reveal on card sections via AnimatedCard + ScrollTrigger"
```
