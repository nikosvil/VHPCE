"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { prefersMotion, E } from "../lib/animation";
import { drawScaling } from "@vhpce/viz";
import { fmt } from "@vhpce/profile-schema";
import { health, runJob, type Phase } from "../lib/runner";
import { PRED_BUCKETS, bucketOf, bucketLabel, bucketRange } from "../lib/buckets";
import { recordRun, recordPredict } from "../lib/badges";
import { EXAMPLES } from "./playground-examples";
import ExplainerVideo from "./ExplainerVideo";
import { useResizeRedraw } from "../lib/useResizeRedraw";
import StepModel from "./start/StepModel";
import { START_SCENES, MODEL, lineMatches, modelCurve, SLURM_SCRIPT } from "./start/scenes";

// A hands-on "New to HPC? Start here" path: three runs on real cores that tell one story —
// parallel works (hello) -> the obvious sum doesn't scale (atomic) -> the fix scales (reduction).
// Each step runs live through the gateway; if it's offline, the model animations and curves still teach.
// A last, optional bonus step shows how the same program is submitted to a Slurm cluster.

const SWEEP = [1, 2, 4, 8, 16, 24];
const src = (id: string) => EXAMPLES.find((e) => e.id === id)?.source ?? "";

type Step = {
  exId: string;
  /** Offline model animation (start/scenes.ts) */
  scene: string;
  /** Source to show instead of the example's (the bonus step shows a batch script). */
  code?: string;
  /** Bonus step: explained, not run on the gateway. */
  bonus?: boolean;
  kicker: string;
  title: string;
  intro: string;
  expect: string;
  verdict: (sp: number | null) => string;
};

const STEPS: Step[] = [
  {
    exId: "hello",
    scene: "hello",
    kicker: "Step 1 — Meet your threads",
    title: "Run your first parallel program",
    intro:
      "Parallel code splits work across your CPU's cores so a job finishes sooner. This first program just proves the cores are there: it forks a team of threads, and each one does a little work and prints its id. Hit Run — it compiles and runs on 24 real cores.",
    expect:
      "You'll see output from many threads at once. The wall time barely changes as threads are added here, because every thread does the SAME work — that's exactly the trap we look at next.",
    verdict: () =>
      "Those lines came from threads running at the same time. Now let's make them share real work — and watch what goes wrong.",
  },
  {
    exId: "sync",
    scene: "sync",
    kicker: "Step 2 — The trap",
    title: "Sum 60 million numbers… the obvious way",
    intro:
      "Now the threads do something useful: add up 60 million values. The obvious approach — every thread adds into ONE shared counter, guarded by #pragma omp atomic so they don't corrupt it. Run it and watch the speedup.",
    expect:
      "Surprise: 24 cores barely beat 1. Every thread has to take turns at the single counter, so they spend their time waiting in line, not adding. This is a synchronization bottleneck — the #1 reason \"parallel\" code isn't faster.",
    verdict: (sp) =>
      sp == null
        ? "With the gateway running you'd measure almost no speedup — the atomic counter serializes every iteration."
        : sp < 1
          ? `Worse than useless: ${fmt(sp, 1)}× means it ran SLOWER than a single thread. The threads spend their time queuing for the one shared counter instead of adding. There is a better way →`
          : `Only ${fmt(sp, 1)}× on 24 cores — barely faster than one thread. The shared counter serialized everything. There is a better way →`,
  },
  {
    exId: "reduction",
    scene: "reduction",
    kicker: "Step 3 — The fix",
    title: "Same sum, one change",
    intro:
      "Same problem, one keyword: reduction(+:sum). Each thread keeps its OWN private partial total, and OpenMP combines them once at the very end — no shared counter, no waiting in line. Run it.",
    expect:
      "Now it scales: many times faster on 24 cores. Same hardware, same arithmetic — the only difference is avoiding contention on shared memory.",
    verdict: (sp) =>
      sp == null
        ? "With the gateway running this scales near-linearly — private partials remove the bottleneck."
        : `${fmt(sp, 1)}× on 24 cores — that's the payoff. You just turned a non-scaling program into a scaling one by changing how threads share memory.`,
  },
  {
    exId: "reduction",
    scene: "slurm",
    code: SLURM_SCRIPT,
    bonus: true,
    kicker: "Bonus — Run it on a cluster",
    title: "The same program as a batch job",
    intro:
      "On a real HPC cluster you don't run programs directly: you write a short batch script that asks for resources, and the Slurm scheduler runs it on a compute node when they're free. This script asks for one node with 24 cores for 5 minutes, then runs the reduction program from Step 3.",
    expect:
      "Watch the job go from the login node into the queue (PENDING), onto a compute node (RUNNING), and into accounting (COMPLETED). The script lines light up as each one takes effect.",
    verdict: () => "",
  },
];

type Res = { points?: { p: number; ms: number }[]; cores?: number; error?: string; message?: string };

function speedupOf(res?: Res): number | null {
  if (!res?.points?.length) return null;
  const t1 = res.points[0].ms || 1;
  const last = res.points[res.points.length - 1];
  return t1 / (last.ms || 1);
}

function toScaling(points: { p: number; ms: number }[]) {
  const t1 = points[0].ms || 1;
  const sweep = points.map((p) => {
    const sp = t1 / (p.ms || 1);
    return { x: p.p, time: p.ms, speedup: sp, efficiency: sp / p.p };
  });
  return { sweep, current: sweep[sweep.length - 1], experimentId: "firstrun", source: "measured", xUnits: "threads" };
}

export default function FirstRun() {
  const [step, setStep] = useState(0);
  const [runnerOk, setRunnerOk] = useState(false);
  const [predict, setPredict] = useState<Record<number, string>>({});
  const [justify, setJustify] = useState<Record<number, string>>({});
  const [results, setResults] = useState<Record<number, Res>>({});
  const [running, setRunning] = useState<number | null>(null);
  const [phase, setPhase] = useState<Phase | null>(null);
  const [modelPhase, setModelPhase] = useState("");
  const svgRef = useRef<SVGSVGElement>(null);
  const runId = useRef(0);
  const gridRef = useRef<HTMLDivElement>(null);
  const prevStep = useRef(step);

  useEffect(() => {
    let alive = true;
    health().then((j) => { if (alive && j?.ok) setRunnerOk(true); }).catch(() => {});
    return () => { alive = false; };
  }, []);

  const s = STEPS[step];
  const res = results[step];
  const sp = speedupOf(res);
  const isRunning = running === step;

  // Slide transition between steps
  useEffect(() => {
    if (!prefersMotion()) { prevStep.current = step; return; }
    const dir = step > prevStep.current ? -1 : 1;
    const tl = gsap.timeline();
    tl.to(gridRef.current, { x: dir * 40, autoAlpha: 0, duration: 0.18, ease: E.inOut })
      .set(gridRef.current, { x: -dir * 40 })
      .to(gridRef.current, { x: 0, autoAlpha: 1, duration: 0.22, ease: E.out, overwrite: true });
    prevStep.current = step;
    return () => { tl.kill(); };
  }, [step]);

  // Scaling chart: the model curve (dashed) appears once the learner has predicted, so it doesn't give
  // the answer away; the measured curve is drawn over it after a run.
  const guess = predict[step];
  const measured = res?.points && res.points.length ? res.points : null;
  const showChart = !s.bonus && (!!guess || !!measured);
  const exId = s.exId;
  const drawChart = useCallback(() => {
    if (!svgRef.current || !showChart) return;
    drawScaling(svgRef.current, measured ? (toScaling(measured) as never) : null, {
      predicted: modelCurve(exId),
      guess: guess ? bucketRange(guess) : null,
    });
  }, [showChart, measured, guess, exId]);
  useEffect(() => { drawChart(); }, [drawChart]);
  useResizeRedraw(svgRef, drawChart);

  function run() {
    if (running != null) return;
    const my = ++runId.current;
    const idx = step;
    setRunning(idx);
    setPhase("queued");
    runJob(
      { kind: "code", source: src(s.exId), threads: SWEEP, reps: 1 },
      { onStatus: (p) => { if (my === runId.current) setPhase(p); } },
    )
      .then((d) => {
        if (my === runId.current) {
          setResults((prev) => ({ ...prev, [idx]: d as Res }));
          const sp = speedupOf(d as Res);
          if (sp != null) {
            recordRun({ speedup: sp });
            const pred = predict[idx];
            if (pred) recordPredict(bucketOf(sp) === pred);
          }
        }
      })
      .catch((e) => { if (my === runId.current) setResults((prev) => ({ ...prev, [idx]: { error: "network", message: String((e as Error)?.message || e) } })); })
      .finally(() => { if (my === runId.current) { setRunning(null); setPhase(null); } });
  }

  const codeLines = (s.code ?? src(s.exId)).replace(/\n$/, "").split("\n");
  const hlPats = START_SCENES[s.scene]?.phases[modelPhase]?.lines;
  const hl = codeLines.map((ln) => lineMatches(ln, hlPats));
  const activeLine = codeLines.find((_, i) => hl[i]);
  const model24 = MODEL[s.exId]?.(24) ?? null;
  const done = !!results[2]?.points || !!s.bonus;

  return (
    <main className="app">
      <header className="top">
        <div className="brand">
          <h1><span className="why">Start</span> Here</h1>
          <div className="sub">New to HPC? Three runs on real cores tell the whole story — parallel works, the obvious way is slow, and the fix. Then a bonus: running it on a cluster.</div>
        </div>
        <div className="fr-progress">
          {STEPS.map((_, i) => (
            <span key={i} title={STEPS[i].kicker} className={"fr-dot" + (i === step ? " on" : "") + (results[i]?.points ? " done" : "") + (STEPS[i].bonus ? " bonus" : "")} />
          ))}
        </div>
      </header>

      {!runnerOk && (
        <div className="banner">The gateway is offline, so the runs won&apos;t execute — but the model animations and curves below still show what happens. Start it with <code>docker compose -f infra/docker/compose.yml up</code> to run on real cores.</div>
      )}

      <div className="fr-grid" ref={gridRef}>
        <section className="card">
          <div className="fr-kicker">{s.kicker}</div>
          <h2><span>{s.title}</span></h2>
          <p className="learn-blurb">{s.intro}</p>
          {s.exId === "reduction" && !s.bonus && (
            <ExplainerVideo src="/animations/reduction-tree.mp4" poster="/animations/reduction-tree.png" title="Why tree reduction scales" />
          )}
          <div className="code">
            {codeLines.map((ln, i) => <div key={i} className={"ln" + (hl[i] ? " hl" : "")}>{ln || " "}</div>)}
          </div>
          {!s.bonus && <div className="pg-predict">
            <span className="pg-predict-q">🔮 First, predict: speedup on 24 cores?</span>
            <div className="seg fix">
              {PRED_BUCKETS.map((b) => (
                <button key={b.id} className={predict[step] === b.id ? "on" : ""} onClick={() => setPredict((p) => ({ ...p, [step]: b.id }))}>{b.label}</button>
              ))}
            </div>
            {predict[step] && (
              <div className="pg-justify">
                <label>Why do you think so? <span style={{ color: "var(--muted)", fontWeight: 400 }}>(optional)</span></label>
                <textarea
                  rows={2}
                  placeholder="e.g. Each thread does independent work, so I expect near-linear scaling"
                  value={justify[step] || ""}
                  onChange={(e) => setJustify((j) => ({ ...j, [step]: e.target.value }))}
                />
              </div>
            )}
          </div>}
          <div className="fr-runrow">
            {s.bonus ? <span className="fr-bonus-note">Explained here; run it on your own cluster account.</span> : (
            <button className="pg-run" disabled={!runnerOk || isRunning} onClick={run}>
              {isRunning ? (phase === "queued" ? "Queued…" : "Running on 24 cores…") : res?.points ? "Run again ▸" : "Run on 24 cores ▸"}
            </button>
            )}
            <div className="fr-nav">
              <button className="step-btn" disabled={step === 0} onClick={() => setStep((x) => Math.max(0, x - 1))}>◀ Back</button>
              <button className="step-btn play" disabled={step === STEPS.length - 1} onClick={() => setStep((x) => Math.min(STEPS.length - 1, x + 1))}>Next ▶</button>
            </div>
          </div>
        </section>

        <section className="card">
          <h2><span>What happens</span></h2>
          <StepModel key={s.scene} sceneId={s.scene} phase={modelPhase} onPhase={setModelPhase} activeLine={activeLine} />
          {!res && !isRunning && (
            <div className="eb what" style={{ marginTop: 12 }}><div className="t">{s.bonus ? "What to watch" : "Before you run"}</div><div className="body">{s.expect}</div></div>
          )}
          {s.bonus && (
            <div className="eb exp" style={{ marginTop: 12 }}>
              <div className="t">On a real cluster</div>
              <div className="body">
                Save the script as <code>job.sh</code> next to <code>sum.c</code>, submit it with <code>sbatch job.sh</code>, check on it with <code>squeue -u $USER</code>,
                and read the result in <code>sum-&lt;jobid&gt;.out</code>. <code>seff &lt;jobid&gt;</code> tells you how well it used the 24 cores.
              </div>
            </div>
          )}
          {!s.bonus && !showChart && (
            <div className="askai-note" style={{ marginTop: 12 }}>🔮 Make your prediction to reveal the model&apos;s scaling curve.</div>
          )}
          {showChart && !measured && (
            <>
              <div className="fr-chart-title">Speedup vs threads — the model&apos;s expectation</div>
              <div className="chart"><svg ref={svgRef} /></div>
              {guess && model24 != null && (
                <div className={"pg-reveal " + (bucketOf(model24) === guess ? "hit" : "miss")} style={{ marginTop: 12 }}>
                  The model expects about <b>{fmt(model24, 1)}×</b> on 24 cores ({bucketLabel(bucketOf(model24))}); you guessed <b>{bucketLabel(guess)}</b>.{" "}
                  {runnerOk ? "Run it to see whether the real cores agree." : "Start the gateway to check it against real cores."}
                </div>
              )}
            </>
          )}
          {isRunning && <div className="askai-note">{phase === "queued" ? "Queued — waiting for the runner…" : "Compiling and sweeping 1 → 24 threads on your cores…"}</div>}
          {res?.error && (
            <div className="pg-cc"><div className="pg-cc-title">{res.error === "compile" ? "Compile error" : "Error"}</div><pre>{res.message || res.error}</pre></div>
          )}
          {res?.points && (
            <>
              <div className="hero">
                <div className="big" style={{ color: sp && sp > 4 ? "var(--good)" : sp && sp > 1.5 ? "var(--warn)" : "var(--bad)" }}>{sp ? fmt(sp, 1) + "×" : "—"}</div>
                <div className="cap">speedup on {res.cores ?? 24} cores</div>
              </div>
              <div className="fr-chart-title">Speedup vs threads — measured vs model</div>
              <div className="chart"><svg ref={svgRef} /></div>
              {predict[step] && (
                <div className={"pg-reveal " + (bucketOf(sp ?? 0) === predict[step] ? "hit" : "miss")} style={{ marginTop: 12 }}>
                  {bucketOf(sp ?? 0) === predict[step] ? "✓ Nice call — " : "✗ Not what you guessed — "}
                  you predicted <b>{bucketLabel(predict[step])}</b>; measured <b>{fmt(sp ?? 0, 1)}×</b> ({bucketLabel(bucketOf(sp ?? 0))}).
                </div>
              )}
              <div className={"eb " + (sp && sp > 4 ? "exp" : "why")} style={{ marginTop: 12 }}>
                <div className="t">What you just saw</div>
                <div className="body">{s.verdict(sp)}</div>
              </div>
            </>
          )}
        </section>
      </div>

      {done && (
        <section className="card fr-finale" style={{ marginTop: 14 }}>
          <h2><span>🎉 You just learned the core of HPC</span></h2>
          <p className="learn-blurb">The hardware is fast — but <b>how</b> you use it decides everything. The same loop went from no speedup to real speedup with one idea: avoid contention. Where to next?</p>
          <div className="fr-links">
            <Link className="learn-link" href="/playground">▶ Try all 11 examples in the Playground</Link>
            <Link className="learn-link" href="/">→ Isolate each kind of slowdown in the Flagship</Link>
            <Link className="learn-link" href="/compare">→ Compare the textbook model vs the real silicon</Link>
            <Link className="learn-link" href="/reference">→ Look up any OpenMP / MPI / CUDA directive or Slurm command</Link>
          </div>
        </section>
      )}

      <footer className="note">
        Each step compiles and runs real OpenMP C in a locked-down container, timed across {SWEEP.join(", ")} threads on your CPU.
        Prefer the mechanics first? <Link href="/learn">Learn the basics</Link> shows how threads and ranks work with no code.
      </footer>
    </main>
  );
}
