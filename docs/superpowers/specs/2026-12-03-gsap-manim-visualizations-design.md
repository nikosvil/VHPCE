# Design: GSAP UI Animation + Manim Explainer Videos
**Date:** 2026-12-03  
**Status:** Awaiting approval

---

## Intent and Why

VHPCE's interactive layer is strong but visually inert — the UI has no animation. Sections appear instantly, results land without ceremony, and there is no visual "teaching moment" before an experiment begins. Two tools fix this at different layers:

- **GSAP** makes the UI feel alive: entrances, result reveals, transitions, scroll-triggered fades.
- **Manim** (3Blue1Brown's Python animation engine) produces 15–30 s pre-rendered MP4 clips that explain a concept visually before the user touches the interactive canvas.

Together they raise the platform from "functional" to "high-end" without replacing any existing canvas simulations or D3 charts.

---

## Goals

- UI layer feels polished: smooth entrances, guided result reveals, no jarring instant-swap transitions
- Each major concept covered by a Manim clip has a visual "aha" moment before the interactive view
- `prefers-reduced-motion` respected throughout — zero animation when the user opts out
- No regression to existing canvas simulations, D3 charts, or interactive features
- GSAP tree-shakeable install; no measurable impact on initial page load

## Non-Goals

- Replacing canvas physics simulations with GSAP/SVG
- Interactive (browser-rendered) Manim — all clips are pre-rendered MP4s
- Animating every element on every page
- Server-side Manim rendering (runs locally / in CI)

## Anti-Goals

- Animations that distract from learning (no autoplay loops on idle)
- Motion that obscures data (chart draw-in must complete before the user reads it)
- Over-engineering: no animation "framework" on top of GSAP

---

## Constraints

- **Next.js App Router** — GSAP must run client-side only (`"use client"` components or dynamic imports)
- **React 19 / Next.js 16** — `useRef` + `useEffect` for GSAP targets; no server components animated
- **Existing CSS custom-properties palette** — GSAP animations use `var(--accent)`, `var(--accent2)`, etc.
- **D3 chart SVG** — `drawScaling()` renders paths imperatively; GSAP stroke-dashoffset animation runs after D3 finishes
- **Manim Python 3.10+** — runs locally; output goes to `apps/web/public/animations/`; committed to repo (small MP4s, ~1–3 MB each)
- **No new external services**

---

## Approach

**Chosen: A — GSAP for all reactive UI + Manim pre-rendered explainers.**

Considered and rejected:
- **B (GSAP SVG diagrams only):** harder to reach Manim's mathematical precision; interactive SVG diagrams are more work per visualization than pre-rendered clips for the "teaching moment" use case.
- **C (Manim-only "Watch" mode on a separate route):** buries the content; most users go directly to the interactive tab and would never discover it.

A is chosen because the two tools serve genuinely different jobs: Manim for the moment *before* interaction (explanation, one-time watch), GSAP for everything *during* interaction (transitions, result reveals, scroll reveals).

---

## GSAP Scope — Five Areas

### 1. Intro page — staggered card entrance
File: `apps/web/src/components/Intro.tsx`

The 7 section cards in the `.intro-grid` currently appear all at once. On mount, `gsap.from()` with stagger fans them in from `y: 24, autoAlpha: 0`. The header `h1` and sub-blurb lead by ~0.1 s.

```
header → sub-blurb → cards (stagger 0.08s each)
```

### 2. Flagship result reveal — count-up + chart draw-in
File: `apps/web/src/components/Flagship.tsx`

When a result lands (the `.hero .big` speedup number appears):
- **Count-up:** GSAP animates a numeric value from `0` to the target speedup over 0.8 s with `ease: "power2.out"`. The DOM text is updated via an `onUpdate` callback.
- **Chart draw-in:** After `drawScaling()` renders the SVG paths, grab the main speedup `<path>` and animate `stroke-dashoffset` from its total length to 0 over 0.6 s. D3 sets the path; GSAP animates the reveal.
- **Explanation box slide-in:** `.eb` elements (explanation, integrity warning) `gsap.from({ y: 10, autoAlpha: 0 }, { delay: 0.5 })`.

### 3. FirstRun step transitions
File: `apps/web/src/components/FirstRun.tsx`

When the step index changes (Back / Next buttons), the `.fr-grid` content slides out left/right and the new step slides in from the opposite direction. Uses `gsap.timeline()`: outgoing slides to `x: -40, autoAlpha: 0` over 0.2 s, then incoming from `x: 40, autoAlpha: 0` to defaults over 0.25 s.

### 4. Global scroll reveals — `.card` sections
All pages (Intro, Learn, Reference, Modules, Flagship)

A shared `useScrollReveal(ref)` hook wraps a ScrollTrigger that fires `gsap.from(ref, { y: 20, autoAlpha: 0, duration: 0.5 })` once per `.card` as it enters the viewport. Applied as a wrapper or via a small `AnimatedCard` component that the existing `.card` elements opt into. Only runs when `matchMedia` confirms no `prefers-reduced-motion`.

### 5. Nav active-link indicator
File: `apps/web/src/components/Nav.tsx`

A thin `2px` underline indicator (absolutely positioned) slides between nav links as the active route changes, rather than instant class swap. GSAP `to()` animates `left` and `width` to match the new active link's bounding rect.

---

## Manim Scope — Four Clips

All clips: dark background (`#04121a`), accent palette matching the platform (`#4cc9f0`, `#b388ff`, `#3ddc97`), 1920×1080, `-qm` (medium quality, ~1–3 MB each).

### 1. `false-sharing.mp4` (~20 s)
**Concept:** Two threads updating adjacent variables that share a cache line.  
**Visual:** Two CPU cores, each with an L1 cache. A 64-byte cache line holds both variables side by side. Thread A writes → line turns orange → bounces to Thread B's cache (invalidating A's copy). Thread B writes → bounces back. Counter shows how many times the line travels. Final frame: variables padded to separate lines → no bouncing.  
**Placement:** Flagship → false-sharing experiment (above the canvas, behind a "Watch explainer ▶" button).

### 2. `fft-butterfly.mp4` (~25 s)
**Concept:** Cooley-Tukey radix-2 FFT butterfly diagram.  
**Visual:** 8 input samples on the left. Lines fan through 3 stages of butterfly pairs. Twiddle factors appear as unit-circle rotations (3B1B style). Output: 8 frequency bins on the right. Parallel stages highlight in sync.  
**Placement:** FFTLab (top of the interactive canvas).

### 3. `reduction-tree.mp4` (~20 s)
**Concept:** Binary tree reduction vs atomic counter.  
**Visual:** Left half: 8 threads each holding a partial sum; they all try to add to one counter at once — queue forms, red "wait" flashes. Right half: same threads but tree structure; pairs combine in log₂(8) = 3 steps, all parallel. Wall-time bars compare the two.  
**Placement:** FirstRun step 3 intro + Flagship → reduction experiment.

### 4. `warp-divergence.mp4` (~20 s)
**Concept:** GPU warp divergence serializing SIMD threads.  
**Visual:** 32 thread slots in a warp, all in lockstep. An `if/else` appears. 16 slots go left (green), 16 stall (grey). Then the 16 that went left stall while the other 16 execute. Time bar shows the two passes taking 2× the ideal time. Final frame: branch-free equivalent runs in 1 pass.  
**Placement:** Flagship → divergence experiment.

---

## New Files and Changes

```
apps/web/
  src/
    lib/
      animation.ts           ← GSAP helpers: matchMedia wrapper, ease constants, useScrollReveal hook
    components/
      AnimatedCard.tsx        ← thin wrapper: scroll-reveal + reduced-motion opt-out
      ExplainerVideo.tsx      ← <video> player: poster, play/pause, skip, reduced-motion static frame
    components/modules/
      FFTLab.tsx              ← add ExplainerVideo at top
  public/
    animations/
      false-sharing.mp4
      fft-butterfly.mp4
      reduction-tree.mp4
      warp-divergence.mp4
      *.png                   ← poster frames (first frame exported from each clip)

tools/
  manim/
    false_sharing.py
    fft_butterfly.py
    reduction_tree.py
    warp_divergence.py
    Makefile                  ← `make all` renders all 4 clips to public/animations/

package.json (apps/web)       ← add "gsap": "^3"
```

**Modified components (no new files):**
- `Intro.tsx` — add stagger entrance
- `Flagship.tsx` — count-up, chart draw-in, eb slide-in, add ExplainerVideo for false-sharing + divergence
- `FirstRun.tsx` — step slide transition, add ExplainerVideo for reduction-tree
- `Nav.tsx` — sliding active indicator
- `globals.css` — `.explainer-video` styles, reduced-motion overrides

---

## Implementation Order

1. Install GSAP (`pnpm add gsap` in `apps/web`)
2. `animation.ts` — lib with `mm` matchMedia instance, `easings`, `useScrollReveal`
3. Flagship count-up + chart draw-in (highest visible impact, no structural change)
4. Intro stagger entrance
5. FirstRun step slide transition
6. Nav sliding indicator
7. Global scroll reveals via `AnimatedCard`
8. `ExplainerVideo` component
9. Manim Python setup (`tools/manim/`, `Makefile`)
10. Manim clip 1: false sharing
11. Manim clip 2: FFT butterfly
12. Manim clip 3: reduction tree
13. Manim clip 4: warp divergence
14. Wire all 4 clips into their placement components

---

## Builder Calls (decisions not requiring user input)

- GSAP installed as a direct dep of `apps/web` (not a workspace package) — animation is UI-only
- Chart draw-in uses `stroke-dashoffset` trick post-D3-render; `drawScaling` is not modified (GSAP runs after in the calling component's `useEffect`)
- Manim clips committed to the repo at medium quality (`-qm`); high quality (`-qh`) optional later
- `ExplainerVideo` defaults to hidden; shown via a "Watch explainer ▶" button — not autoplay
- ScrollTrigger used only for scroll reveals (not for Flagship which has no scroll)
- `prefers-reduced-motion`: entire GSAP block wrapped in `mm.add("(prefers-reduced-motion: no-preference)", ...)` so zero animation fires when the user opts out
