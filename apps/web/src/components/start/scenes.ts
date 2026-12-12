// Offline "model" animations for the guided /start path. Each scene draws one frame and returns the
// phase it is in, so the page can highlight the matching source lines and caption in sync. They run
// with no gateway: the point is to show WHY each program scales (or doesn't) before/without a run.
import { C, TCOL } from "@vhpce/viz/palette";
import { panel, box, arrow, text, lanes, rr, clamp01, ease, lerp } from "../reference/kit";
import { slurmArchetypes } from "../reference/slurm";

type Line = string | RegExp;
export type StartScene = {
  /** Draws one frame at virtual time `now` (ms); returns the current phase id. */
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number, now: number) => string;
  phases: Record<string, { lines: Line[]; caption: string }>;
};

export const lineMatches = (ln: string, pats: Line[] = []) =>
  pats.some((p) => (typeof p === "string" ? ln.includes(p) : p.test(ln)));

const N = 6; // threads drawn (of the 24 the runs use)
const PRINT_ORDER = [3, 0, 5, 1, 4, 2];

function chip(ctx: CanvasRenderingContext2D, x: number, y: number, i: number, on = true) {
  ctx.beginPath(); ctx.arc(x, y, 10, 0, Math.PI * 2);
  ctx.fillStyle = C.ink; ctx.fill();
  ctx.lineWidth = 1.5; ctx.strokeStyle = on ? TCOL[i % 8] : C.dim; ctx.stroke();
  text(ctx, `t${i}`, x, y, on ? TCOL[i % 8] : C.dim, 9, "center", "600");
}

function bar(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, pr: number, color: string) {
  rr(ctx, x, y - 4, w, 8, 4); ctx.fillStyle = C.line; ctx.fill();
  if (pr > 0) { rr(ctx, x, y - 4, Math.max(8, w * pr), 8, 4); ctx.fillStyle = color; ctx.fill(); }
}

/* ---------------- Step 1: hello — fork, identical work, racy prints, join ---------------- */
const hello: StartScene = {
  phases: {
    fork: { lines: ["#pragma omp parallel"], caption: "#pragma omp parallel forks a team: one thread per core (6 of the 24 are drawn)." },
    work: { lines: ["omp_get_thread_num", "for (long i"], caption: "Every thread runs the same block on its own core, all at the same time." },
    print: { lines: ["printf"], caption: "Each thread prints its id. The order changes from run to run: the threads race to the terminal." },
    join: { lines: [/^ {4}\}$/], caption: "At the closing brace the team joins back into one thread. Each did a full copy of the work, so no time was saved." },
  },
  draw(ctx, w, h, now) {
    const t = (now / 5600) % 1;
    const phase = t < 0.15 ? "fork" : t < 0.62 ? "work" : t < 0.84 ? "print" : "join";
    const narrow = w < 460;
    const top = 40, bot = h - 16, ys = lanes(N, top + 12, bot - 12), mid = (top + bot) / 2;
    const mx = 22, cx = 62, bx = cx + 16, laneR = narrow ? w - 14 : w * 0.6;
    const out = 1 - ease(t, 0.86, 0.97); // team fades as it joins

    text(ctx, phase === "join" ? "team joined — t0 carries on alone" : "#pragma omp parallel  →  team of 24 threads", 12, 16, C.accent, narrow ? 10 : 11, "left", "600");
    if (phase === "work") text(ctx, "each thread: 60M iterations", 12, 30, C.muted, 10, "left");

    // master thread + fork/join lines
    ctx.beginPath(); ctx.arc(mx, mid, 6, 0, Math.PI * 2); ctx.fillStyle = C.accent; ctx.fill();
    const f = ease(t, 0, 0.12);
    for (let i = 0; i < N; i++) {
      ctx.globalAlpha = out * 0.6; ctx.strokeStyle = TCOL[i % 8]; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(mx, mid); ctx.lineTo(lerp(mx, cx - 10, f), lerp(mid, ys[i], f)); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (f < 0.98) return phase;

    for (let i = 0; i < N; i++) {
      ctx.globalAlpha = out;
      const jx = lerp(cx, mx, ease(t, 0.86, 0.97)), jy = lerp(ys[i], mid, ease(t, 0.86, 0.97));
      chip(ctx, jx, jy, i);
      const jit = (i * 7 % 5) * 0.012;
      const pr = ease(t, 0.15 + jit, 0.58 + jit);
      bar(ctx, bx, ys[i], laneR - bx, pr, TCOL[i % 8]);
      const k = PRINT_ORDER.indexOf(i);
      const printed = t > 0.64 + k * 0.03;
      if (narrow && printed) text(ctx, "printed", laneR - 6, ys[i] - 12, C.text, 9, "right");
      ctx.globalAlpha = 1;
    }
    if (!narrow) {
      const tx = w * 0.64, tw = w - tx - 12;
      panel(ctx, tx, top, tw, bot - top, C.accent, "stdout", phase === "print" || phase === "join");
      PRINT_ORDER.forEach((id, k) => {
        if (t > 0.64 + k * 0.03) text(ctx, `thread ${id} of 24`, tx + 10, top + 30 + k * 17, TCOL[id % 8], 10, "left");
      });
    }
    return phase;
  },
};

/* ---------------- Step 2: atomic — one shared counter, everyone queues ---------------- */
const sync: StartScene = {
  phases: {
    fork: { lines: ["#pragma omp parallel for"], caption: "parallel for splits the 60 million iterations across the threads." },
    atomic: { lines: ["#pragma omp atomic", "sum += 1"], caption: "Only one thread may update sum at a time. The other 5 wait in line: 1 core works, 5 sit idle." },
    print: { lines: ["printf"], caption: "The answer is correct, but it took about as long as one thread (or longer)." },
  },
  draw(ctx, w, h, now) {
    const t = (now / 6400) % 1;
    const phase = t < 0.08 ? "fork" : t < 0.9 ? "atomic" : "print";
    const narrow = w < 460;
    const top = 40, bot = h - 16, ys = lanes(N, top + 12, bot - 12), mid = (top + bot) / 2;
    const cx = 30, bw = narrow ? 86 : 110, bh = 58, ccx = narrow ? w - bw / 2 - 14 : w * 0.7, ccy = mid;
    const slots = N * 2, span = 0.82;
    const k = Math.floor(clamp01((t - 0.08) / span) * slots - 1e-9);
    const s = (clamp01((t - 0.08) / span) * slots) % 1;
    const holder = phase === "atomic" ? PRINT_ORDER[k % N] : -1;
    const count = phase === "fork" ? 0 : phase === "print" ? 60 : Math.round((k + ease(s, 0.4, 0.7)) * 5);

    const busy = phase === "atomic" ? "busy: 1 of 6 cores · 5 waiting" : phase === "print" ? "done — barely faster than 1 thread" : "60M iterations split 6 ways";
    text(ctx, busy, 12, 16, phase === "atomic" ? C.bad : C.muted, narrow ? 10 : 11, "left", "600");

    // the shared counter
    text(ctx, "#pragma omp atomic", ccx, ccy - bh / 2 - 12, C.warn, 9);
    box(ctx, ccx - bw / 2, ccy - bh / 2, bw, bh, holder >= 0 ? TCOL[holder % 8] : C.warn, undefined, holder >= 0 ? 14 : 0);
    text(ctx, "shared sum", ccx, ccy - 12, C.muted, 9);
    text(ctx, `${count}M`, ccx, ccy + 8, C.text, 15, "center", "700");

    for (let i = 0; i < N; i++) {
      const on = i === holder;
      chip(ctx, cx, ys[i], i, on || phase !== "atomic");
      const x0 = cx + 14, x1 = ccx - bw / 2 - 6;
      ctx.strokeStyle = on ? TCOL[i % 8] : C.line; ctx.lineWidth = on ? 2 : 1;
      ctx.setLineDash(on ? [] : [3, 4]);
      ctx.beginPath(); ctx.moveTo(x0, ys[i]); ctx.lineTo(x1, ccy + (ys[i] - ccy) * 0.25); ctx.stroke();
      ctx.setLineDash([]);
      if (on) { // a "+1" travelling to the counter
        const e = ease(s, 0, 0.6);
        const px = lerp(x0, x1, e), py = lerp(ys[i], ccy + (ys[i] - ccy) * 0.25, e);
        ctx.beginPath(); ctx.arc(px, py, 4, 0, Math.PI * 2); ctx.fillStyle = TCOL[i % 8]; ctx.fill();
        text(ctx, "updating", x0 + 4, ys[i] + (ys[i] > ccy ? 14 : -13), TCOL[i % 8], 9, "left", "600");
      } else if (phase === "atomic") {
        const dots = ".".repeat(1 + Math.floor((now / 300 + i) % 3));
        text(ctx, "waiting" + dots, x0 + 4, ys[i] - 13, C.muted, 9, "left");
      }
    }
    return phase;
  },
};

/* ---------------- Step 3: reduction — private partials, then one combine ---------------- */
const reduction: StartScene = {
  phases: {
    fork: { lines: ["reduction(+:sum)"], caption: "reduction(+:sum) gives every thread its own private sum, starting at 0." },
    partial: { lines: ["for (long i", "sum += 1.0"], caption: "Each thread adds into its own private sum: no sharing, no waiting. All 6 cores work." },
    combine: { lines: ["reduction(+:sum)"], caption: "When the loop ends, OpenMP adds the partial sums together once, pairwise in a tree." },
    print: { lines: ["printf"], caption: "Same answer as before, many times sooner. The only change was how the threads share sum." },
  },
  draw(ctx, w, h, now) {
    const t = (now / 6400) % 1;
    const phase = t < 0.08 ? "fork" : t < 0.56 ? "partial" : t < 0.86 ? "combine" : "print";
    const narrow = w < 460;
    const top = 40, bot = h - 16, ys = lanes(N, top + 12, bot - 12);
    const cx = 30, bw = narrow ? 38 : 52, bh = 22;
    const xb = narrow ? w * 0.46 : w * 0.44;
    const L1 = narrow ? w * 0.64 : w * 0.62, L2 = narrow ? w * 0.78 : w * 0.76, L3 = w - bw / 2 - 12;

    const busy = phase === "partial" ? "busy: 6 of 6 cores · nobody waits" : phase === "combine" ? "combine: 5 additions, done once" : "private sum per thread";
    text(ctx, busy, 12, 16, phase === "partial" ? C.good : C.muted, narrow ? 10 : 11, "left", "600");

    const pr = ease(t, 0.08, 0.54);
    for (let i = 0; i < N; i++) {
      chip(ctx, cx, ys[i], i);
      bar(ctx, cx + 16, ys[i], xb - bw / 2 - cx - 24, pr, TCOL[i % 8]);
      // private partial: fills as its thread works
      const bx = xb - bw / 2, by = ys[i] - bh / 2;
      rr(ctx, bx, by, bw, bh, 5); ctx.fillStyle = C.ink; ctx.fill();
      rr(ctx, bx, by + bh * (1 - pr), bw, bh * pr, 5); ctx.fillStyle = TCOL[i % 8]; ctx.globalAlpha = 0.3; ctx.fill(); ctx.globalAlpha = 1;
      rr(ctx, bx, by, bw, bh, 5); ctx.strokeStyle = TCOL[i % 8]; ctx.lineWidth = 1.2; ctx.stroke();
      text(ctx, narrow ? `s${i}` : `sum${i}`, xb, ys[i], C.text, 9, "center", "600");
    }

    // tree combine: 6 → 3 → 2 → 1
    const node = (x: number, y: number, a: number, label: string, color: string) => {
      if (a <= 0.01) return;
      ctx.globalAlpha = a; box(ctx, x - bw / 2, y - bh / 2, bw, bh, color, label, a > 0.95 ? 6 : 0); ctx.globalAlpha = 1;
    };
    const link = (x1: number, y1: number, x2: number, y2: number, a: number) => {
      if (a <= 0.01) return;
      ctx.globalAlpha = a; arrow(ctx, x1 + bw / 2 + 2, y1, x2 - bw / 2 - 3, y2, C.muted, 1.2); ctx.globalAlpha = 1;
    };
    const a1 = ease(t, 0.58, 0.66), a2 = ease(t, 0.66, 0.74), a3 = ease(t, 0.74, 0.82);
    const p1 = [0, 2, 4].map((i) => (ys[i] + ys[i + 1]) / 2);
    const p2 = [(p1[0] + p1[1]) / 2, p1[2]];
    const p3 = (p2[0] + p2[1]) / 2;
    p1.forEach((y, j) => { link(xb, ys[j * 2], L1, y, a1); link(xb, ys[j * 2 + 1], L1, y, a1); node(L1, y, a1, "+", C.accent); });
    link(L1, p1[0], L2, p2[0], a2); link(L1, p1[1], L2, p2[0], a2); node(L2, p2[0], a2, "+", C.accent);
    link(L1, p1[2], L2, p2[1], a2); node(L2, p2[1], a2, "+", C.accent);
    link(L2, p2[0], L3, p3, a3); link(L2, p2[1], L3, p3, a3); node(L3, p3, a3, "sum", C.good);
    return phase;
  },
};

/* ---------------- Bonus: the same program as a Slurm batch job ---------------- */
const lifecycle = slurmArchetypes.jobLifecycle;
const slurm: StartScene = {
  phases: {
    submit: { lines: [/^#SBATCH/], caption: "sbatch hands your script to Slurm. The #SBATCH lines are your resource request." },
    pending: { lines: ["--cpus-per-task", "--time"], caption: "PENDING: the scheduler holds the job until 24 free cores are available for up to 5 minutes." },
    running: { lines: ["OMP_NUM_THREADS", "srun"], caption: "RUNNING: on a compute node, srun starts the program with one thread per core it was given." },
    done: { lines: ["--output"], caption: "COMPLETED: stdout lands in sum-<jobid>.out, and sacct / seff report what the job used." },
  },
  draw(ctx, w, h, now) {
    lifecycle(ctx, w, h, now, { kind: "sbatch" });
    const t = (now / 6400) % 1;
    return t < 0.12 ? "submit" : t < 0.44 ? "pending" : t < 0.86 ? "running" : "done";
  },
};

export const START_SCENES: Record<string, StartScene> = { hello, sync, reduction, slurm };

/** Simple scaling models for the dashed "what theory expects" curve (24-core box). */
export const MODEL: Record<string, (p: number) => number> = {
  // every thread repeats the full work on its own core: wall time stays flat, so no speedup
  hello: () => 1,
  // ~90% of each iteration is the serialized atomic, and handing the counter's cache line around gets
  // costlier with more threads
  sync: (p) => 1 / (0.9 * (1 + 0.05 * (p - 1)) + 0.1 / p),
  // Amdahl with a 1.2% serial part (startup, the final combine)
  reduction: (p) => 1 / (0.012 + 0.988 / p),
};

export const modelCurve = (id: string, maxP = 24) => {
  const f = MODEL[id];
  return f ? Array.from({ length: maxP }, (_, i) => ({ x: i + 1, speedup: f(i + 1) })) : [];
};

export const SLURM_SCRIPT = `#!/bin/bash
#SBATCH --job-name=sum
#SBATCH --nodes=1
#SBATCH --cpus-per-task=24
#SBATCH --time=00:05:00
#SBATCH --output=sum-%j.out

export OMP_NUM_THREADS=$SLURM_CPUS_PER_TASK
gcc -O2 -fopenmp sum.c -o sum
srun ./sum
`;
