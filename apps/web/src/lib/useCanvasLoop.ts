"use client";

import { useEffect, useRef, useState, type RefObject } from "react";

export type DrawFn = (ctx: CanvasRenderingContext2D, w: number, h: number, t: number) => void;
export type LoopSnapshot = { playing: boolean; speed: number; tick: number };

export type CanvasLoop = {
  play(): void;
  pause(): void;
  toggle(): void;
  step(dir?: 1 | -1): void;
  setSpeed(s: number): void;
  redraw(): void;
  subscribe(cb: () => void): () => void;
  snapshot(): LoopSnapshot;
};

type Internals = CanvasLoop & {
  attach(cv: HTMLCanvasElement, draw: DrawFn): () => void;
};

function createLoop(stepMs: number, timeScale: number): Internals {
  const listeners = new Set<() => void>();
  let drawFn: DrawFn = () => {};
  let snap: LoopSnapshot = { playing: true, speed: 1, tick: 0 };
  let t = 0, last = 0, raf = 0, visible = true;
  let ctx: CanvasRenderingContext2D | null = null, w = 0, h = 0;

  const emit = (next: Partial<LoopSnapshot>) => {
    const merged = { ...snap, ...next };
    if (merged.playing === snap.playing && merged.speed === snap.speed && merged.tick === snap.tick) return;
    snap = merged;
    listeners.forEach((l) => l());
  };
  const paint = () => {
    if (!ctx || w === 0) return;
    ctx.clearRect(0, 0, w, h);
    drawFn(ctx, w, h, t * timeScale);
    emit({ tick: Math.floor(t / stepMs) });
  };
  const frame = (now: number) => {
    const dt = last ? Math.min(now - last, 100) : 0;
    last = now;
    t += dt * snap.speed;
    paint();
    raf = requestAnimationFrame(frame);
  };
  const start = () => { if (!raf && snap.playing && visible && ctx) { last = 0; raf = requestAnimationFrame(frame); } };
  const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; };

  return {
    play() { emit({ playing: true }); start(); },
    pause() { emit({ playing: false }); stop(); paint(); },
    toggle() { if (snap.playing) this.pause(); else this.play(); },
    step(dir = 1) { this.pause(); t = Math.max(0, t + dir * stepMs); paint(); },
    setSpeed(s) { emit({ speed: s }); },
    redraw() { if (!raf) paint(); },
    subscribe(cb) { listeners.add(cb); return () => { listeners.delete(cb); }; },
    snapshot: () => snap,
    attach(cv, draw) {
      drawFn = draw;
      ctx = cv.getContext("2d");
      let dprSeen = 0;
      const resize = () => {
        const rect = cv.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        // Reassigning width/height wipes the canvas and can nudge layout; only do it on a real change.
        if (Math.abs(rect.width - w) < 0.5 && Math.abs(rect.height - h) < 0.5 && dpr === dprSeen) return;
        dprSeen = dpr;
        cv.width = Math.max(1, Math.round(rect.width * dpr));
        cv.height = Math.max(1, Math.round(rect.height * dpr));
        ctx?.setTransform(dpr, 0, 0, dpr, 0, 0);
        w = rect.width; h = rect.height;
        paint();
      };
      const ro = new ResizeObserver(resize);
      ro.observe(cv);
      const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible) start(); else stop(); });
      io.observe(cv);
      resize();
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) emit({ playing: false });
      start();
      return () => { stop(); ro.disconnect(); io.disconnect(); ctx = null; };
    },
  };
}

/** rAF-driven canvas animation with a virtual clock (pause/step/speed), container-aware sizing,
 *  and no work while the canvas is off screen. `draw` always sees the latest closure. */
export function useCanvasLoop(
  canvasRef: RefObject<HTMLCanvasElement | null>,
  draw: DrawFn,
  { stepMs = 250, timeScale = 1 }: { stepMs?: number; timeScale?: number } = {},
): CanvasLoop {
  const [loop] = useState(() => createLoop(stepMs, timeScale));
  const drawLatest = useRef(draw);
  useEffect(() => { drawLatest.current = draw; });
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    return loop.attach(cv, (ctx, w, h, t) => drawLatest.current(ctx, w, h, t));
  }, [loop, canvasRef]);
  return loop;
}
