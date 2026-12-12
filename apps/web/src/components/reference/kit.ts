// Shared Canvas2D drawing helpers for the /reference archetype scenes.
import { C } from "@vhpce/viz/palette";

export type ArchetypeParams = {
  threads?: number; kind?: string; op?: string; mode?: string; clause?: string; level?: string;
  /** Injected by Reference from the entry's tech, so shared scenes can label themselves per API. */
  tech?: string;
};
export type Archetype = (ctx: CanvasRenderingContext2D, w: number, h: number, now: number, p: ArchetypeParams) => void;

export function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  r = Math.max(0, Math.min(r, h / 2, w / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

export function box(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, label?: string, glow = 0) {
  ctx.save();
  if (glow) { ctx.shadowColor = color; ctx.shadowBlur = glow; }
  rr(ctx, x, y, w, h, 7); ctx.fillStyle = C.ink; ctx.fill();
  ctx.shadowBlur = 0; ctx.lineWidth = 1.5; ctx.strokeStyle = color; ctx.stroke();
  if (label) { ctx.fillStyle = color; ctx.font = "600 11px ui-monospace, monospace"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(label, x + w / 2, y + h / 2); }
  ctx.restore();
}

/** A dark rounded panel with a title in its top-left corner. */
export function panel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, title?: string, lit = true) {
  rr(ctx, x, y, w, h, 9); ctx.fillStyle = "#0b1119"; ctx.fill();
  ctx.lineWidth = lit ? 1.5 : 1; ctx.strokeStyle = lit ? color : C.line; ctx.stroke();
  if (title) {
    ctx.fillStyle = lit ? color : C.dim; ctx.font = "600 10px ui-monospace, monospace";
    ctx.textAlign = "left"; ctx.textBaseline = "alphabetic"; ctx.fillText(title, x + 8, y + 14);
  }
}

export function arrow(ctx: CanvasRenderingContext2D, x1: number, y1: number, x2: number, y2: number, color: string, width = 1.5) {
  ctx.strokeStyle = color; ctx.fillStyle = color; ctx.lineWidth = width;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  const a = Math.atan2(y2 - y1, x2 - x1), s = 6;
  ctx.beginPath(); ctx.moveTo(x2, y2);
  ctx.lineTo(x2 - s * Math.cos(a - 0.4), y2 - s * Math.sin(a - 0.4));
  ctx.lineTo(x2 - s * Math.cos(a + 0.4), y2 - s * Math.sin(a + 0.4));
  ctx.closePath(); ctx.fill();
}

export function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, color: string, size = 10, align: CanvasTextAlign = "center", weight = "") {
  ctx.fillStyle = color; ctx.font = `${weight ? weight + " " : ""}${size}px ui-monospace, monospace`;
  ctx.textAlign = align; ctx.textBaseline = "middle"; ctx.fillText(s, x, y);
  ctx.textBaseline = "alphabetic";
}

/** Bottom caption; wraps onto two lines when the canvas is too narrow (phones). */
export function caption(ctx: CanvasRenderingContext2D, w: number, h: number, msg: string, color = C.muted) {
  ctx.fillStyle = color; ctx.font = "600 12px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  if (ctx.measureText(msg).width <= w - 20) { ctx.fillText(msg, w / 2, h - 12); return; }
  const words = msg.split(" ");
  let best = 1, bestDiff = Infinity;
  for (let i = 1; i < words.length; i++) {
    const d = Math.abs(ctx.measureText(words.slice(0, i).join(" ")).width - ctx.measureText(words.slice(i).join(" ")).width);
    if (d < bestDiff) { bestDiff = d; best = i; }
  }
  ctx.font = "600 11px system-ui, sans-serif";
  ctx.fillText(words.slice(0, best).join(" "), w / 2, h - 24);
  ctx.fillText(words.slice(best).join(" "), w / 2, h - 10);
}

export const lanes = (n: number, lo: number, hi: number) =>
  Array.from({ length: n }, (_, i) => (n === 1 ? (lo + hi) / 2 : lo + (i * (hi - lo)) / (n - 1)));

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
/** Smooth 0→1 over [a,b]. */
export const ease = (t: number, a: number, b: number) => { const x = clamp01((t - a) / (b - a)); return x * x * (3 - 2 * x); };
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
