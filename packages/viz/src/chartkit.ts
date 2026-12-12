// Shared D3 chart helpers.
import * as d3 from "d3";
import { fmt } from "@vhpce/profile-schema";
import { C } from "./palette";

export type Margin = { t: number; r: number; b: number; l: number };
export type HoverRow = { px: number; py: number; lines: string[] };
export const pct = (v: number) => fmt(v * 100, 0) + "%";

// Crosshair + readout that snaps to the nearest data column. Appended last so it sits on top.
export function addHover(svgEl: SVGSVGElement, rows: HoverRow[], W: number, H: number, m: Margin, color: string = C.accent): void {
  if (!rows.length) return;
  const svg = d3.select(svgEl);
  const g = svg.append("g").attr("pointer-events", "none").style("display", "none");
  const vline = g.append("line").attr("y1", m.t).attr("y2", H - m.b).attr("stroke", C.dim).attr("stroke-dasharray", "2 3");
  const dot = g.append("circle").attr("r", 5).attr("fill", "none").attr("stroke", color).attr("stroke-width", 2);
  const tip = g.append("g").attr("class", "hover-tip");
  const box = tip.append("rect").attr("rx", 6).attr("ry", 6);
  const text = tip.append("text");
  const show = (r: HoverRow) => {
    g.style("display", null);
    vline.attr("x1", r.px).attr("x2", r.px);
    dot.attr("cx", r.px).attr("cy", r.py);
    text.selectAll("tspan").data(r.lines).join("tspan").attr("x", 8).attr("dy", (_, i) => (i === 0 ? 14 : 13))
      .attr("font-weight", (_, i) => (i === 0 ? 700 : 400)).text((d) => d);
    const bw = Math.max(...r.lines.map((l) => l.length)) * 6.3 + 16, bh = r.lines.length * 13 + 9;
    box.attr("width", bw).attr("height", bh);
    let tx = r.px + 12, ty = r.py - bh - 8;
    if (tx + bw > W - 4) tx = r.px - bw - 12;
    if (ty < 2) ty = Math.min(r.py + 12, H - m.b - bh);
    tip.attr("transform", `translate(${Math.max(2, tx)},${ty})`);
  };
  svg.append("rect").attr("x", m.l).attr("y", m.t).attr("width", Math.max(0, W - m.l - m.r)).attr("height", Math.max(0, H - m.t - m.b))
    .attr("fill", "transparent").style("cursor", "crosshair").style("touch-action", "pan-y")
    .on("pointermove", (ev: PointerEvent) => {
      const [mx] = d3.pointer(ev);
      let best = rows[0];
      for (const r of rows) if (Math.abs(r.px - mx) < Math.abs(best.px - mx)) best = r;
      show(best);
    })
    .on("pointerleave", () => g.style("display", "none"));
}
