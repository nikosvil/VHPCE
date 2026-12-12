"use client";

// Quick-lookup charts under the command reference: memory hierarchy, roofline, collective cost.
// Loaded lazily from Reference so d3 stays out of the page's first bundle.
import { useCallback, useEffect, useRef, useState } from "react";
import {
  drawMemoryHierarchy, drawRooflineLookup, drawCollectiveCost, roofPoint, collectiveCost, fmtTime, fmtBytes,
  ROOF_MACHINES, ROOF_KERNELS, ROOF_AI_RANGE, COLL_ALGS, MEM_LEVELS,
  type MemTarget, type MemMetric, type CollOp,
} from "@vhpce/viz";
import { useResizeRedraw } from "../../lib/useResizeRedraw";

type Tab = "memory" | "roofline" | "collectives";
const TABS: { id: Tab; label: string }[] = [
  { id: "memory", label: "Memory hierarchy" },
  { id: "roofline", label: "Roofline" },
  { id: "collectives", label: "MPI collective cost" },
];

function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return (
    <span className="view-toggle" role="group" aria-label={label}>
      {options.map(([v, l]) => (
        <button key={v} className={value === v ? "on" : ""} aria-pressed={value === v} onClick={() => onChange(v)}>{l}</button>
      ))}
    </span>
  );
}

// log-mapped slider helpers for arithmetic intensity
const [AI_LO, AI_HI] = ROOF_AI_RANGE;
const aiToSlider = (ai: number) => Math.round((Math.log(ai / AI_LO) / Math.log(AI_HI / AI_LO)) * 1000);
const sliderToAi = (v: number) => AI_LO * Math.pow(AI_HI / AI_LO, v / 1000);

export default function LookupCharts({ initialTab = "memory" }: { initialTab?: Tab }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [memTarget, setMemTarget] = useState<MemTarget>("cpu");
  const [memMetric, setMemMetric] = useState<MemMetric>("latency");
  const [machine, setMachine] = useState<"cpu" | "gpu">("cpu");
  const [ai, setAi] = useState(0.5);
  const [op, setOp] = useState<CollOp>("allreduce");
  const [bytesExp, setBytesExp] = useState(3); // 2^3 = 8 bytes: one double

  const svgRef = useRef<SVGSVGElement>(null);
  const aiRef = useRef(ai);
  useEffect(() => { aiRef.current = ai; });
  const moveMarker = useRef<((ai: number) => void) | null>(null);

  const redraw = useCallback(() => {
    const el = svgRef.current;
    if (!el) return;
    moveMarker.current = null;
    if (tab === "memory") drawMemoryHierarchy(el, memTarget, memMetric);
    else if (tab === "roofline") moveMarker.current = drawRooflineLookup(el, ROOF_MACHINES[machine], aiRef.current, setAi);
    else drawCollectiveCost(el, op, 2 ** bytesExp);
  }, [tab, memTarget, memMetric, machine, op, bytesExp]);

  useEffect(() => { redraw(); }, [redraw]);
  useEffect(() => { moveMarker.current?.(ai); }, [ai]); // slider → marker, without a full redraw
  useResizeRedraw(svgRef, redraw);

  const mc = ROOF_MACHINES[machine], rp = roofPoint(mc, ai);
  const bytes = 2 ** bytesExp;
  const costs = COLL_ALGS.map((a) => ({ a, t: collectiveCost(op, a.id, 256, bytes) }));
  const best = costs.reduce((b, c) => (c.t < b.t ? c : b));
  const levels = MEM_LEVELS[memTarget];
  const slowest = levels[levels.length - 1], l1 = levels[1];

  return (
    <section className="card lookup" aria-labelledby="lookup-h">
      <div className="lookup-head">
        <h2 id="lookup-h">Quick-lookup charts</h2>
        <div className="tabs lookup-tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t.id} role="tab" aria-selected={tab === t.id} className={"tab" + (tab === t.id ? " active" : "")} onClick={() => setTab(t.id)}>{t.label}</button>
          ))}
        </div>
      </div>

      <div className="lookup-controls">
        {tab === "memory" && (<>
          <Seg label="Hardware" value={memTarget} onChange={setMemTarget} options={[["cpu", "CPU"], ["gpu", "GPU"]]} />
          <Seg label="Metric" value={memMetric} onChange={setMemMetric} options={[["latency", "Latency"], ["bandwidth", "Bandwidth"]]} />
        </>)}
        {tab === "roofline" && (<>
          <Seg label="Machine" value={machine} onChange={setMachine} options={[["cpu", "CPU node"], ["gpu", "GPU"]]} />
          <label className="lookup-slider">
            <span>intensity</span>
            <input type="range" min={0} max={1000} value={aiToSlider(ai)} onChange={(e) => setAi(sliderToAi(+e.target.value))} aria-label="Arithmetic intensity, FLOP per byte" aria-valuetext={`${ai.toPrecision(2)} FLOP per byte`} />
          </label>
          <span className="lookup-chips">
            {ROOF_KERNELS.map((k) => <button key={k.name} className="ref-chip" onClick={() => setAi(k.ai)}>{k.name}</button>)}
          </span>
        </>)}
        {tab === "collectives" && (<>
          <Seg label="Operation" value={op} onChange={setOp} options={[["bcast", "MPI_Bcast"], ["allreduce", "MPI_Allreduce"]]} />
          <label className="lookup-slider">
            <span>message {fmtBytes(bytes)}</span>
            <input type="range" min={3} max={26} value={bytesExp} onChange={(e) => setBytesExp(+e.target.value)} aria-label="Message size" aria-valuetext={fmtBytes(bytes)} />
          </label>
        </>)}
      </div>

      <div className="chart"><svg ref={svgRef} role="img" aria-label={TABS.find((t) => t.id === tab)!.label + " chart"} /></div>

      <p className="lookup-read" aria-live="polite">
        {tab === "memory" && (memMetric === "latency"
          ? <>On a {memTarget.toUpperCase()}, {slowest.name} is about <b>{Math.round(slowest.latNs / l1.latNs).toLocaleString()}×</b> slower than {l1.name}. Keep hot data close: that gap is why cache blocking, shared memory and avoiding transfers matter.</>
          : <>Bandwidth falls off at every level away from the cores{memTarget === "gpu" ? " — PCIe is ~60× slower than the GPU's own HBM, so copy data over once and keep it there" : " — and one core can't use a whole socket's DRAM bandwidth, so memory-bound loops scale only until DRAM saturates"}.</>)}
        {tab === "roofline" && <>At <b>{ai.toPrecision(2)} FLOP/byte</b> the {mc.name} can reach at most <b>{Math.round(rp.gf).toLocaleString()} GF/s</b> ({Math.round(rp.ofPeak * 100)}% of peak): <b>{rp.bound}</b>. {rp.bound === "memory-bound" ? "Faster arithmetic won't help — reuse data (blocking, fusion) to raise intensity." : "Now vectorization and FMA throughput are what count."}</>}
        {tab === "collectives" && <>With {fmtBytes(bytes)} messages on 256 ranks, the <b>{best.a.label}</b> algorithm wins ({fmtTime(best.t)}). Small messages are latency-bound (fewest steps wins → tree); large ones are bandwidth-bound (each byte sent once → ring). MPI libraries switch algorithms by size for this reason.</>}
      </p>
      <p className="lookup-note">Typical orders of magnitude for current hardware, not measurements of a specific machine. Collective cost uses the α + n·β model (α = 1.5 µs, 12.5 GB/s links).</p>
    </section>
  );
}
