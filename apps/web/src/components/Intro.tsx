"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import gsap from "gsap";
import { drawBigIdea, withContention, amdahl, bigIdeaPeak, BIG_DEFAULTS } from "@vhpce/viz";
import { fmt } from "@vhpce/profile-schema";
import { prefersMotion, E } from "../lib/animation";
import { useResizeRedraw } from "../lib/useResizeRedraw";
import AnimatedCard from "./AnimatedCard";

// A friendly, explanatory front door: what VHPCE is, the one big idea, a guided map of every
// section, and what the real-hardware gateway adds. No code, no jargon walls — just orientation.

// Three.js is only fetched on this page, after first paint.
const ClusterHero = dynamic(() => import("./intro/ClusterHero"), {
  ssr: false,
  loading: () => <div className="hero3d" aria-hidden="true" />,
});

/** `step` marks the suggested order for newcomers; the rest are "any time" tools. */
type Card = { href: string; tag: string; title: string; body: string; step?: number };

const SECTIONS: Card[] = [
  { href: "/start", step: 1, tag: "5 min", title: "Start Here", body: "Brand new to parallel computing? Three live runs on real cores tell the whole story — parallel works, the obvious way is slow, and the one-line fix." },
  { href: "/learn", step: 2, tag: "no code", title: "Learn the Basics", body: "How OpenMP threads and MPI ranks actually divide up work — animated, step by step, nothing to install." },
  { href: "/playground", step: 3, tag: "runs your code", title: "Code Playground", body: "Write OpenMP C (or load an example), run it on 24 real cores, and watch it scale — or not. It explains the result in plain English." },
  { href: "/", step: 4, tag: "16 experiments", title: "Flagship", body: "The heart of it: sixteen experiments isolating exactly why parallel code gets slower — false sharing, contention, bandwidth, NUMA, caches, SIMD, MPI, GPU occupancy, coalescing, divergence, atomics. Flip the fix, watch the hardware react." },
  { href: "/compare", step: 5, tag: "model vs real", title: "Compare", body: "The same kernel through the textbook model and the real silicon, on one chart — so you can see where the napkin math and the hardware disagree, and why." },
  { href: "/reference", tag: "260 entries", title: "Command Reference", body: "OpenMP, MPI, OpenACC, CUDA, Slurm & pthreads — each command with an animated visual and a C/Fortran toggle. Filter to the ★ Essentials when it's a lot." },
  { href: "/lab", tag: "mini-lab", title: "Heat Lab", body: "A 2-D heat-equation playground: watch a stencil converge, and see the OpenMP / MPI / GPU code that drives each cell." },
];

export default function Intro() {
  const headerRef = useRef<HTMLElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [cores, setCores] = useState(12);
  const [serial, setSerial] = useState(BIG_DEFAULTS.serial);
  const [contention, setContention] = useState(BIG_DEFAULTS.contention);

  const sp = withContention(cores, serial, contention);
  const eff = sp / cores;
  const am = amdahl(cores, serial);
  const peak = bigIdeaPeak({ serial, contention });

  useEffect(() => {
    if (!prefersMotion()) return;
    const header = headerRef.current, grid = gridRef.current;
    if (header) gsap.set(header, { y: 16, autoAlpha: 0 });
    if (grid) gsap.set(grid.children, { y: 24, autoAlpha: 0 });
    const headerTween = header ? gsap.to(header, { y: 0, autoAlpha: 1, duration: 0.5, ease: E.out }) : null;
    const gridTween = grid
      ? gsap.to(grid.children, { y: 0, autoAlpha: 1, duration: 0.45, stagger: 0.08, ease: E.spring, delay: 0.15 })
      : null;
    return () => {
      headerTween?.kill();
      gridTween?.kill();
      if (header) gsap.set(header, { y: 0, autoAlpha: 1 });
      if (grid) gsap.set(grid.children, { y: 0, autoAlpha: 1 });
    };
  }, []);

  const redraw = useCallback(() => {
    if (svgRef.current) drawBigIdea(svgRef.current, cores, { serial, contention });
  }, [cores, serial, contention]);
  useEffect(() => { redraw(); }, [redraw]);
  useResizeRedraw(svgRef, redraw);

  const pctS = Math.round(serial * 100);
  const pctC = (contention * 100).toFixed(1);

  return (
    <main className="app">
      <header className="top" ref={headerRef}>
        <div className="brand">
          <h1><span className="why">Welcome to</span> VHPCE</h1>
          <div className="sub">Visual HPC for Engineers — learn why parallel code gets slower (and faster) by running real experiments on real hardware and watching the physics.</div>
        </div>
      </header>

      <section className="screen intro-hero" aria-labelledby="hero-title">
        <div className="intro-hero-text">
          <div className="fr-kicker">See it in ten seconds</div>
          <h2 id="hero-title" className="intro-hero-title">More cores ≠ more speed</h2>
          <p className="intro-hero-blurb">
            This is a 24-core machine. Drag the slider to put cores to work. <b className="c-work">Bright</b> cores are doing useful
            work; <b className="c-wait">orange</b> ones are stuck waiting on shared memory and on each other, and the more you add, the more they wait.
          </p>
          <label className="intro-cores">
            <span>cores</span>
            <input type="range" min={1} max={24} value={cores} onChange={(e) => setCores(+e.target.value)}
              aria-label="Number of cores working" aria-valuetext={`${cores} cores`} />
            <b>{cores}</b>
          </label>
          <div className="intro-readouts" aria-live="polite">
            <div><span className="v">{cores}×</span><span className="k">you hope</span></div>
            <div><span className="v c-get">{fmt(sp, 1)}×</span><span className="k">you get</span></div>
            <div><span className="v">{Math.round(eff * 100)}%</span><span className="k">time busy</span></div>
          </div>
          <div className="intro-cta">
            <Link className="pg-run" href="/start">▶ Start Here</Link>
            <a className="learn-link" href="#big-idea">Why does this happen? ↓</a>
          </div>
        </div>
        <ClusterHero cores={cores} eff={eff} />
      </section>

      <AnimatedCard className="card" style={{ marginBottom: 14 }}>
        <h2 id="big-idea"><span>The one big idea</span></h2>
        <p className="learn-blurb">
          Throwing more cores at a program rarely makes it that many times faster — and sometimes makes it <i>slower</i>.
          Performance isn&apos;t magic: it&apos;s decided by how your code touches <b>memory</b>, how threads <b>coordinate</b>,
          and what the <b>hardware</b> can actually sustain. VHPCE makes those forces visible.
        </p>
        <p className="learn-blurb">
          Everything here is shown two ways: a <b style={{ color: "var(--accent2)" }}>model</b> — the textbook prediction — and a
          <b style={{ color: "var(--accent)" }}> measured</b>{" "}run on this very machine. When they agree, the theory holds; when they
          diverge, the gap teaches you something the textbook left out. That&apos;s the whole philosophy.
        </p>
        <div className="lookup-controls">
          <label className="lookup-slider">
            <span>cores {cores}</span>
            <input type="range" min={1} max={24} value={cores} onChange={(e) => setCores(+e.target.value)} aria-label="Cores" aria-valuetext={`${cores} cores`} />
          </label>
          <label className="lookup-slider">
            <span>serial part {pctS}%</span>
            <input type="range" min={0} max={20} value={pctS} onChange={(e) => setSerial(+e.target.value / 100)} aria-label="Serial part of the program, percent" aria-valuetext={`${pctS} percent`} />
          </label>
          <label className="lookup-slider">
            <span>contention {pctC}%/core</span>
            <input type="range" min={0} max={15} value={Math.round(contention * 1000)} onChange={(e) => setContention(+e.target.value / 1000)} aria-label="Contention cost per extra core, percent" aria-valuetext={`${pctC} percent per core`} />
          </label>
          <button className="ref-chip" onClick={() => { setSerial(BIG_DEFAULTS.serial); setContention(BIG_DEFAULTS.contention); }}>Reset</button>
        </div>
        <div className="chart"><svg ref={svgRef} className="bigidea-svg" role="img" aria-label="Speedup versus cores: ideal, Amdahl's law, and Amdahl with contention" /></div>
        <p className="lookup-read" aria-live="polite">
          With <b>{cores}</b> cores you&apos;d hope for <b>{cores}×</b>. The {pctS}% of the work that can&apos;t run in parallel caps it at{" "}
          <b style={{ color: "var(--accent2)" }}>{fmt(am, 1)}×</b>{" "}(Amdahl&apos;s law). Add the time cores spend waiting on shared memory and on each
          other, and you get <b style={{ color: "var(--accent)" }}>{fmt(sp, 1)}×</b>.{" "}
          {peak.p < 24
            ? <>The best you can do is <b style={{ color: "var(--warn)" }}>{fmt(peak.sp, 1)}× at {peak.p} cores</b>; past that, adding cores makes it slower.</>
            : <>It is still climbing at 24 cores.</>}
        </p>
        <p className="lookup-note">A teaching model, not a measurement: real programs have their own serial part and contention, which the Flagship and Playground measure.</p>
      </AnimatedCard>

      <AnimatedCard className="card" style={{ marginBottom: 14 }}>
        <h2><span>Find your way around</span></h2>
        <p className="learn-blurb" style={{ marginTop: 0 }}>New here? Follow the numbers. Already know your way around? Jump anywhere.</p>
        <div className="intro-grid" ref={gridRef}>
          {SECTIONS.map((s) => (
            <Link key={s.href} href={s.href} className={"intro-card" + (s.step ? " on-path" : "")}>
              <div className="intro-card-head">
                <span className="intro-card-title">
                  {s.step ? <span className="intro-step" aria-label={`Step ${s.step}`}>{s.step}</span> : <span className="intro-step any" aria-label="Any time">★</span>}
                  {s.title}
                </span>
                <span className="intro-card-tag">{s.tag}</span>
              </div>
              <div className="intro-card-body">{s.body}</div>
            </Link>
          ))}
        </div>
        <p className="learn-blurb" style={{ margin: "14px 0 0" }}>
          Not sure where to begin? <Link className="learn-link" href="/start" style={{ marginTop: 0 }}>▶ Start Here</Link> — it&apos;s a five-minute, hands-on tour.
        </p>
      </AnimatedCard>

      <AnimatedCard className="card">
        <h2><span>Running on real hardware</span></h2>
        <p className="learn-blurb">
          The <b>measured</b> numbers come from a small, sandboxed gateway that compiles and runs code on this machine:
          a <b>24-core CPU</b> for OpenMP &amp; MPI, and an <b>RTX 5060 GPU</b> for the CUDA lessons. Your code runs in a
          locked-down container (no network, dropped capabilities, time and memory limits) — it&apos;s safe to experiment.
        </p>
        <p className="learn-blurb" style={{ marginBottom: 0 }}>
          No gateway running? You still get <b>every model curve, animation, and the full reference</b> — the platform just
          shows the predictions instead of live measurements. To switch the real runs on, start it with{" "}
          <code>docker compose -f infra/docker/compose.yml up</code>, then look for the green <b>Measured</b> pill.
        </p>
      </AnimatedCard>

      <footer className="note">
        Built for everyone from the curious beginner to the practising engineer. The mechanics are real:
        physically-grounded models, measured timings, and conceptual animations — no hand-waving.
        Jump in at <Link href="/start">Start Here</Link> or explore the <Link href="/">Flagship</Link>.
      </footer>
    </main>
  );
}
