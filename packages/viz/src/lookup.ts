// Interactive lookup charts for /reference: memory hierarchy, roofline with a draggable intensity,
// and MPI collective cost vs ranks. Numbers are typical orders of magnitude, not a benchmark.
import * as d3 from "d3";
import { C } from "./palette";
import { addHover, type Margin } from "./chartkit";

const MONO = "ui-monospace, monospace";

export function fmtTime(s: number): string {
  if (s < 1e-6) return `${+(s * 1e9).toPrecision(2)} ns`;
  if (s < 1e-3) return `${+(s * 1e6).toPrecision(3)} µs`;
  if (s < 1) return `${+(s * 1e3).toPrecision(3)} ms`;
  return `${+s.toPrecision(3)} s`;
}
export function fmtBytes(b: number): string {
  const u = ["B", "KB", "MB", "GB"];
  let i = 0; while (b >= 1024 && i < u.length - 1) { b /= 1024; i++; }
  return `${+b.toPrecision(3)} ${u[i]}`;
}
const fmtBW = (g: number) => (g >= 1000 ? `${+(g / 1000).toPrecision(3)} TB/s` : `${+g.toPrecision(3)} GB/s`);
const fmtGF = (g: number) => (g >= 1000 ? `${+(g / 1000).toPrecision(3)} TF/s` : `${+g.toPrecision(3)} GF/s`);

const isDecade = (d: number) => Math.abs(Math.log10(d) - Math.round(Math.log10(d))) < 1e-9;

function frame(svgEl: SVGSVGElement, m: Margin) {
  const svg = d3.select(svgEl);
  svg.selectAll("*").remove();
  const W = svgEl.clientWidth || 560, H = svgEl.clientHeight || 260;
  return { svg, W, H, m };
}

/* ============================ memory hierarchy ============================ */

export type MemTarget = "cpu" | "gpu";
export type MemMetric = "latency" | "bandwidth";
export type MemLevel = { name: string; latNs: number; bwGB?: number; short?: string };

export const MEM_LEVELS: Record<MemTarget, MemLevel[]> = {
  cpu: [
    { name: "register", latNs: 0.3 },
    { name: "L1 cache", latNs: 1.3, bwGB: 200 },
    { name: "L2 cache", latNs: 4, bwGB: 100 },
    { name: "L3 cache", latNs: 15, bwGB: 40 },
    { name: "DRAM (local)", short: "DRAM local", latNs: 90, bwGB: 15 },
    { name: "DRAM (remote NUMA)", short: "DRAM remote", latNs: 140, bwGB: 10 },
    { name: "network (MPI)", short: "network", latNs: 1500, bwGB: 25 },
    { name: "NVMe SSD", latNs: 80000, bwGB: 7 },
  ],
  gpu: [
    { name: "register", latNs: 0.7 },
    { name: "shared mem / L1", latNs: 20, bwGB: 19000 },
    { name: "L2 cache", latNs: 150, bwGB: 5000 },
    { name: "HBM (global)", latNs: 450, bwGB: 1555 },
    { name: "NVLink (GPU↔GPU)", short: "NVLink", latNs: 2000, bwGB: 300 },
    { name: "PCIe (host↔GPU)", short: "PCIe", latNs: 10000, bwGB: 25 },
  ],
};

/** Human scale: if the fastest cache access took one second, how long would this take? */
function humanScale(ns: number, ref: number): string {
  const s = ns / ref;
  if (s < 90) return `${+s.toPrecision(2)} s`;
  if (s < 5400) return `${+(s / 60).toPrecision(2)} min`;
  if (s < 172800) return `${+(s / 3600).toPrecision(2)} h`;
  return `${+(s / 86400).toPrecision(2)} days`;
}

export function drawMemoryHierarchy(svgEl: SVGSVGElement, target: MemTarget, metric: MemMetric): void {
  const levels = MEM_LEVELS[target].filter((l) => metric === "latency" || l.bwGB != null);
  const narrow = (svgEl.clientWidth || 560) < 460;
  const { svg, W, H, m } = frame(svgEl, { t: 10, r: narrow ? 64 : 150, b: 30, l: narrow ? 92 : 132 });
  const val = (l: MemLevel) => (metric === "latency" ? l.latNs : l.bwGB!);
  const dom = metric === "latency" ? [0.1, 2e5] : [5, 4e4];
  const x = d3.scaleLog().domain(dom).range([m.l, W - m.r]).clamp(true);
  const y = d3.scaleBand().domain(levels.map((l) => l.name)).range([m.t, H - m.b]).padding(0.22);
  svg.append("g").selectAll("line").data(x.ticks(6)).join("line").attr("class", "grid-line")
    .attr("x1", (d) => x(d)).attr("x2", (d) => x(d)).attr("y1", m.t).attr("y2", H - m.b);
  const ref = levels.find((l) => l.name.startsWith(target === "cpu" ? "L1" : "shared"))!;
  const col = (i: number) => d3.interpolateRgb(metric === "latency" ? C.good : C.accent2, metric === "latency" ? C.bad : C.accent)(i / Math.max(1, levels.length - 1));
  const g = svg.append("g").selectAll("g").data(levels).join("g");
  g.append("rect").attr("x", m.l).attr("y", (d) => y(d.name)!).attr("height", y.bandwidth()).attr("rx", 3)
    .attr("fill", (_, i) => col(i)).attr("opacity", 0.75)
    .attr("width", 0).transition().duration(500).delay((_, i) => i * 40).attr("width", (d) => Math.max(2, x(val(d)) - m.l));
  g.append("title").text((d) => `${d.name}: ${metric === "latency" ? fmtTime(d.latNs * 1e-9) : fmtBW(d.bwGB!)}`);
  g.append("text").attr("x", m.l - 8).attr("y", (d) => y(d.name)! + y.bandwidth() / 2).attr("dy", "0.35em")
    .attr("text-anchor", "end").attr("fill", C.text).attr("font-size", narrow ? 10 : 11).text((d) => (narrow ? d.short ?? d.name : d.name));
  g.append("text").attr("x", (d) => x(val(d)) + 6).attr("y", (d) => y(d.name)! + y.bandwidth() / 2).attr("dy", "0.35em")
    .attr("fill", C.text).attr("font-size", 10).attr("font-family", MONO)
    .text((d) => (metric === "latency" ? fmtTime(d.latNs * 1e-9) : fmtBW(d.bwGB!)));
  if (!narrow && metric === "latency") {
    g.append("text").attr("x", (d) => x(val(d)) + 66).attr("y", (d) => y(d.name)! + y.bandwidth() / 2).attr("dy", "0.35em")
      .attr("fill", C.dim).attr("font-size", 10).text((d) => (d === ref ? "← 1 s" : humanScale(d.latNs, ref.latNs)));
  }
  const si = d3.format("~s");
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${H - m.b})`).call(d3.axisBottom(x).tickValues(x.ticks().filter(isDecade)).tickFormat((d) => (+d < 1 ? String(+d) : si(+d))) as any);
  svg.append("text").attr("x", (m.l + W - m.r) / 2).attr("y", H - 2).attr("fill", C.dim).attr("font-size", 10).attr("text-anchor", "middle")
    .text(metric === "latency" ? "latency (ns, log scale)" : "bandwidth (GB/s, log scale)");
}

/* ============================ roofline ============================ */

export type RoofMachine = { name: string; peakGF: number; bwGB: number };
export const ROOF_MACHINES: Record<"cpu" | "gpu", RoofMachine> = {
  cpu: { name: "CPU node (2 sockets, FP64)", peakGF: 3000, bwGB: 400 },
  gpu: { name: "A100-class GPU (FP64)", peakGF: 9700, bwGB: 1555 },
};
export const ROOF_KERNELS: { name: string; ai: number }[] = [
  { name: "STREAM triad", ai: 0.083 },
  { name: "SpMV", ai: 0.17 },
  { name: "7-pt stencil", ai: 0.5 },
  { name: "FFT", ai: 1.6 },
  { name: "DGEMM", ai: 32 },
];
export const ROOF_AI_RANGE: [number, number] = [0.02, 200];

export function roofPoint(mc: RoofMachine, ai: number) {
  const gf = Math.min(mc.peakGF, ai * mc.bwGB), ridge = mc.peakGF / mc.bwGB;
  return { gf, ridge, bound: ai < ridge ? "memory-bound" : "compute-bound", ofPeak: gf / mc.peakGF };
}

/** Draws the roofline; returns an updater that moves the intensity marker without a full redraw. */
export function drawRooflineLookup(svgEl: SVGSVGElement, mc: RoofMachine, ai: number, onAi?: (ai: number) => void): (ai: number) => void {
  const { svg, W, H, m } = frame(svgEl, { t: 16, r: 16, b: 34, l: 52 });
  const x = d3.scaleLog().domain(ROOF_AI_RANGE).range([m.l, W - m.r]).clamp(true);
  const y = d3.scaleLog().domain([1, mc.peakGF * 1.6]).range([H - m.b, m.t]).clamp(true);
  svg.append("g").selectAll("line").data(x.ticks(6)).join("line").attr("class", "grid-line")
    .attr("x1", (d) => x(d)).attr("x2", (d) => x(d)).attr("y1", m.t).attr("y2", H - m.b);
  const ridge = mc.peakGF / mc.bwGB;
  const ln = d3.line<[number, number]>().x((d) => x(d[0])).y((d) => y(d[1]));
  svg.append("path").datum([[ROOF_AI_RANGE[0], ROOF_AI_RANGE[0] * mc.bwGB], [ridge, mc.peakGF]] as [number, number][])
    .attr("fill", "none").attr("stroke", C.bad).attr("stroke-width", 2.5).attr("d", ln);
  svg.append("path").datum([[ridge, mc.peakGF], [ROOF_AI_RANGE[1], mc.peakGF]] as [number, number][])
    .attr("fill", "none").attr("stroke", C.warn).attr("stroke-width", 2.5).attr("d", ln);
  svg.append("text").attr("x", x(ridge)).attr("y", y(mc.peakGF) - 6).attr("fill", C.dim).attr("font-size", 10).attr("text-anchor", "middle").text(`ridge ${+ridge.toPrecision(2)}`);
  svg.append("text").attr("x", W - m.r - 4).attr("y", y(mc.peakGF) - 6).attr("fill", C.warn).attr("font-size", 10).attr("text-anchor", "end").text(`peak ${fmtGF(mc.peakGF)}`);
  // common kernels, sitting on the roof
  ROOF_KERNELS.forEach((k, i) => {
    const p = roofPoint(mc, k.ai);
    svg.append("circle").attr("cx", x(k.ai)).attr("cy", y(p.gf)).attr("r", 3.5).attr("fill", C.muted);
    svg.append("text").attr("x", x(k.ai)).attr("y", y(p.gf) + (i % 2 ? -9 : 15)).attr("fill", C.muted).attr("font-size", 9).attr("text-anchor", "middle").text(k.name);
  });
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(5, "~g") as any);
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(4, "~s") as any);
  svg.append("text").attr("x", (m.l + W - m.r) / 2).attr("y", H - 4).attr("fill", C.dim).attr("font-size", 10).attr("text-anchor", "middle").text("arithmetic intensity (FLOP/byte) — drag");
  svg.append("text").attr("transform", "rotate(-90)").attr("x", -(H / 2)).attr("y", 12).attr("fill", C.dim).attr("font-size", 10).attr("text-anchor", "middle").text("GFLOP/s");

  // the draggable marker
  const mk = svg.append("g").attr("pointer-events", "none");
  const vline = mk.append("line").attr("stroke", C.accent).attr("stroke-dasharray", "3 3");
  const dot = mk.append("circle").attr("r", 7).attr("fill", C.accent).attr("stroke", "#04121a").attr("stroke-width", 2);
  const tip = mk.append("g").attr("class", "hover-tip");
  const tbox = tip.append("rect").attr("rx", 6);
  const ttxt = tip.append("text");
  const update = (a: number) => {
    const p = roofPoint(mc, a), px = x(a), py = y(Math.max(1, p.gf));
    vline.attr("x1", px).attr("x2", px).attr("y1", py).attr("y2", H - m.b);
    dot.attr("cx", px).attr("cy", py).attr("fill", p.bound === "memory-bound" ? C.bad : C.warn);
    const lines = [`AI ${+a.toPrecision(2)} FLOP/B`, `${fmtGF(p.gf)} (${Math.round(p.ofPeak * 100)}% of peak)`, p.bound];
    ttxt.selectAll("tspan").data(lines).join("tspan").attr("x", 8).attr("dy", (_, i) => (i ? 13 : 14)).attr("font-weight", (_, i) => (i ? 400 : 700)).text((d) => d);
    const bw = Math.max(...lines.map((l) => l.length)) * 6.3 + 16, bh = lines.length * 13 + 9;
    tbox.attr("width", bw).attr("height", bh);
    let tx = px + 12; if (tx + bw > W - 4) tx = px - bw - 12;
    const ty = Math.min(Math.max(m.t, py + 12), H - m.b - bh - 2);
    tip.attr("transform", `translate(${tx},${ty})`);
  };
  update(ai);
  let dragging = false;
  const pick = (ev: PointerEvent) => {
    const a = Math.min(ROOF_AI_RANGE[1], Math.max(ROOF_AI_RANGE[0], x.invert(d3.pointer(ev)[0])));
    update(a); onAi?.(a);
  };
  svg.append("rect").attr("x", m.l).attr("y", m.t).attr("width", Math.max(0, W - m.l - m.r)).attr("height", Math.max(0, H - m.t - m.b))
    .attr("fill", "transparent").style("cursor", "ew-resize").style("touch-action", "pan-y")
    .on("pointerdown", function (this: SVGRectElement, ev: PointerEvent) { dragging = true; this.setPointerCapture(ev.pointerId); pick(ev); })
    .on("pointermove", (ev: PointerEvent) => { if (dragging) pick(ev); })
    .on("pointerup pointercancel", () => { dragging = false; });
  return update;
}

/* ============================ MPI collective cost ============================ */

export type CollOp = "bcast" | "allreduce";
export type CollAlg = "linear" | "tree" | "ring";
export const COLL_ALGS: { id: CollAlg; label: string; color: string }[] = [
  { id: "linear", label: "linear (root loops)", color: C.bad },
  { id: "tree", label: "binomial tree", color: C.accent },
  { id: "ring", label: "ring / pipelined", color: C.good },
];
/** Hockney model: each message costs α + bytes·β. α ≈ 1.5 µs, β ≈ 1 / 12.5 GB/s (InfiniBand-class). */
export const ALPHA = 1.5e-6, BETA = 1 / 12.5e9;

export function collectiveCost(op: CollOp, alg: CollAlg, P: number, bytes: number): number {
  const msg = ALPHA + bytes * BETA, lg = Math.ceil(Math.log2(P)), frac = (P - 1) / P;
  const one =
    alg === "linear" ? (P - 1) * msg
    : alg === "tree" ? lg * msg
    : (lg + P - 1) * ALPHA + 2 * frac * bytes * BETA; // scatter + ring allgather
  if (op === "bcast") return one;
  return alg === "ring" ? 2 * (P - 1) * ALPHA + 2 * frac * bytes * BETA : 2 * one; // reduce + broadcast
}

export function drawCollectiveCost(svgEl: SVGSVGElement, op: CollOp, bytes: number): void {
  const narrow = (svgEl.clientWidth || 560) < 460;
  const { svg, W, H, m } = frame(svgEl, { t: narrow ? 30 : 14, r: 16, b: 34, l: 58 });
  const Ps = Array.from(new Set(d3.range(0, 41).map((i) => Math.round(2 * Math.pow(512, i / 40)))));
  const series = COLL_ALGS.map((a) => ({ ...a, pts: Ps.map((P) => [P, collectiveCost(op, a.id, P, bytes)] as [number, number]) }));
  const all = series.flatMap((s) => s.pts.map((p) => p[1]));
  const x = d3.scaleLog().base(2).domain([2, 1024]).range([m.l, W - m.r]);
  const y = d3.scaleLog().domain([d3.min(all)! * 0.7, d3.max(all)! * 1.4]).range([H - m.b, m.t]);
  const decades = y.ticks().filter(isDecade);
  svg.append("g").selectAll("line").data(decades).join("line").attr("class", "grid-line")
    .attr("x1", m.l).attr("x2", W - m.r).attr("y1", (d) => y(d)).attr("y2", (d) => y(d));
  const ln = d3.line<[number, number]>().x((d) => x(d[0])).y((d) => y(d[1]));
  for (const s of series) svg.append("path").datum(s.pts).attr("fill", "none").attr("stroke", s.color).attr("stroke-width", 2.2).attr("d", ln);
  // legend
  series.forEach((s, i) => {
    const lx = narrow ? m.l + i * ((W - m.l - m.r) / 3) : m.l + 10, ly = narrow ? 12 : m.t + 8 + i * 15;
    svg.append("line").attr("x1", lx).attr("x2", lx + 14).attr("y1", ly).attr("y2", ly).attr("stroke", s.color).attr("stroke-width", 2.5);
    svg.append("text").attr("x", lx + 18).attr("y", ly).attr("dy", "0.35em").attr("fill", C.text).attr("font-size", 10).text(narrow ? s.id : s.label);
  });
  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${H - m.b})`)
    .call(d3.axisBottom(x).tickValues([2, 8, 32, 128, 512]).tickFormat(d3.format("d")) as any);
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).tickValues(decades).tickFormat((d) => fmtTime(+d)) as any);
  svg.append("text").attr("x", (m.l + W - m.r) / 2).attr("y", H - 2).attr("fill", C.dim).attr("font-size", 10).attr("text-anchor", "middle").text("ranks (log scale)");
  addHover(svgEl, Ps.map((P, i) => {
    const costs = series.map((s) => s.pts[i][1]);
    const best = costs.indexOf(Math.min(...costs));
    return { px: x(P), py: y(costs[best]), lines: [`${P} ranks`, ...series.map((s, k) => `${s.id.padEnd(6)} ${fmtTime(costs[k])}`), `fastest: ${series[best].id}`] };
  }), W, H, m, C.good);
}
