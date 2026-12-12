// The Intro's "one big idea" chart: ideal scaling vs Amdahl's law vs Amdahl plus a coordination
// (contention) cost that grows with every extra core. Shared by the 3D hero readouts so both agree.
import * as d3 from "d3";
import { fmt } from "@vhpce/profile-schema";
import { C } from "./palette";
import { addHover } from "./chartkit";

export const BIG_MAXP = 24;
export type BigIdeaParams = { serial: number; contention: number };
export const BIG_DEFAULTS: BigIdeaParams = { serial: 0.04, contention: 0.005 };

/** Amdahl: the serial fraction never speeds up. */
export const amdahl = (p: number, s: number) => 1 / (s + (1 - s) / p);
/** Amdahl plus a cost per extra core (cores waiting on memory, locks, each other). */
export const withContention = (p: number, s: number, c: number) => 1 / (s + (1 - s) / p + c * (p - 1));

export function bigIdeaPeak({ serial, contention }: BigIdeaParams, maxP = BIG_MAXP) {
  let best = { p: 1, sp: 1 };
  for (let p = 1; p <= maxP; p++) {
    const sp = withContention(p, serial, contention);
    if (sp > best.sp + 1e-9) best = { p, sp };
  }
  return best;
}

export function drawBigIdea(svgEl: SVGSVGElement, cores: number, prm: BigIdeaParams): void {
  const svg = d3.select(svgEl);
  svg.selectAll("*").remove();
  const W = svgEl.clientWidth || 560, H = svgEl.clientHeight || 280, m = { t: 28, r: 16, b: 34, l: 38 };
  const narrow = W < 420;
  const x = d3.scaleLinear().domain([1, BIG_MAXP]).range([m.l, W - m.r]);
  const y = d3.scaleLinear().domain([0, BIG_MAXP]).range([H - m.b, m.t]);
  const ps = d3.range(1, BIG_MAXP + 1);
  const { serial: s, contention: c } = prm;

  svg.append("g").selectAll("line").data(y.ticks(6)).join("line")
    .attr("class", "grid-line").attr("x1", m.l).attr("x2", W - m.r).attr("y1", (d) => y(d)).attr("y2", (d) => y(d));

  // the gap between what you hoped for and what you get
  const area = d3.area<number>().x((p) => x(p)).y0((p) => y(withContention(p, s, c))).y1((p) => y(p));
  svg.append("path").datum(ps).attr("fill", C.bad).attr("opacity", 0.07).attr("d", area as never);

  const line = (f: (p: number) => number) => d3.line<number>().x((p) => x(p)).y((p) => y(f(p))).curve(d3.curveMonotoneX);
  svg.append("path").datum(ps).attr("fill", "none").attr("stroke", "#5b6b85").attr("stroke-width", 2).attr("stroke-dasharray", "5 5").attr("d", line((p) => p) as never);
  svg.append("path").datum(ps).attr("fill", "none").attr("stroke", C.accent2).attr("stroke-width", 2).attr("d", line((p) => amdahl(p, s)) as never);
  svg.append("path").datum(ps).attr("fill", "none").attr("stroke", C.accent).attr("stroke-width", 3).attr("d", line((p) => withContention(p, s, c)) as never);

  // peak of the realistic curve
  const peak = bigIdeaPeak(prm);
  if (peak.p < BIG_MAXP) {
    svg.append("circle").attr("cx", x(peak.p)).attr("cy", y(peak.sp)).attr("r", 4).attr("fill", C.warn);
    svg.append("text").attr("x", x(peak.p)).attr("y", y(peak.sp) - 9).attr("fill", C.warn).attr("font-size", 10).attr("text-anchor", "middle")
      .text(`best ${fmt(peak.sp, 1)}× at ${peak.p}`);
  }

  // the cores the learner picked
  const cur = withContention(cores, s, c);
  svg.append("line").attr("x1", x(cores)).attr("x2", x(cores)).attr("y1", m.t).attr("y2", H - m.b).attr("stroke", C.dim).attr("stroke-dasharray", "3 3");
  svg.append("circle").attr("cx", x(cores)).attr("cy", y(cores)).attr("r", 4).attr("fill", "none").attr("stroke", "#5b6b85").attr("stroke-width", 2);
  svg.append("circle").attr("cx", x(cores)).attr("cy", y(cur)).attr("r", 6).attr("fill", C.accent).attr("stroke", "#04121a").attr("stroke-width", 2);

  // legend above the plot
  const lg = svg.append("g").attr("transform", `translate(${m.l},11)`).attr("font-size", 10);
  let lx = 0;
  const item = (color: string, dash: string | null, label: string) => {
    lg.append("line").attr("x1", lx).attr("x2", lx + 16).attr("y1", 0).attr("y2", 0).attr("stroke", color).attr("stroke-width", 2.5).attr("stroke-dasharray", dash);
    lg.append("text").attr("x", lx + 20).attr("y", 3.5).attr("fill", C.muted).text(label);
    lx += 28 + label.length * 5.8;
  };
  item("#5b6b85", "5 5", narrow ? "hoped" : "what you hope (ideal)");
  item(C.accent2, null, narrow ? "Amdahl" : "Amdahl's law");
  item(C.accent, null, narrow ? "+ contention" : "+ contention (what you get)");

  svg.append("g").attr("class", "axis").attr("transform", `translate(0,${H - m.b})`).call(d3.axisBottom(x).ticks(6).tickFormat(d3.format("d")) as never);
  svg.append("g").attr("class", "axis").attr("transform", `translate(${m.l},0)`).call(d3.axisLeft(y).ticks(5).tickFormat((d) => `${d}×`) as never);
  svg.append("text").attr("x", (m.l + W - m.r) / 2).attr("y", H - 2).attr("fill", C.dim).attr("font-size", 10).attr("text-anchor", "middle").text("cores");

  addHover(svgEl, ps.map((p) => ({
    px: x(p), py: y(withContention(p, s, c)),
    lines: [`${p} cores`, `hope ${p}×`, `Amdahl ${fmt(amdahl(p, s), 1)}×`, `you get ${fmt(withContention(p, s, c), 1)}×`],
  })), W, H, m);
}
