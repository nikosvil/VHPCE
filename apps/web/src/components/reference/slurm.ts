// Slurm scenes for /reference: a job's life through the queue, what a resource request reserves
// on the nodes, wall-time limits, job arrays and dependencies. Same conventions as archetypes.ts:
// pure frame functions of `now`, literal colors, layouts that hold from ~300px to ~760px wide.
import { C, TCOL } from "@vhpce/viz/palette";
import { rr, box, panel, arrow, text, caption, lanes, ease, lerp, clamp01, type Archetype } from "./kit";

const JOB = "#4217";

/* ---------- job lifecycle: login node → queue → compute nodes → accounting ---------- */

const STATE_COL = { PD: C.warn, R: C.good, CD: C.accent, CA: C.bad } as const;

const jobLifecycle: Archetype = (ctx, w, h, now, p) => {
  const kind = p.kind ?? "sbatch";
  const t = (now / 6400) % 1;
  const narrow = w < 460;
  const sh = Math.min(170, h - 150), top = Math.max(44, 40 + (h - 40 - 46 - sh - 18) / 2), cy = top + sh / 2;
  const xs = lanes(4, w * 0.13, w * 0.87);
  const sw = Math.min(118, (w - 28) / 4 - 8);
  const names = narrow ? ["login", "queue", "nodes", "sacct"] : ["login node", "queue", "compute nodes", "accounting"];
  const states = ["", "PENDING", "RUNNING", "COMPLETED"];
  const focus: Record<string, number[]> = {
    sbatch: [0, 1], srun: [2], salloc: [2], squeue: [1, 2], scancel: [1],
    sacct: [3], seff: [3], output: [2], scontrol: [1],
  };
  const lit = focus[kind] ?? [0];

  // stations
  for (let i = 0; i < 4; i++) {
    const on = lit.includes(i);
    panel(ctx, xs[i] - sw / 2, top, sw, sh, [C.accent, C.warn, C.good, C.accent2][i], names[i], on);
    if (states[i]) text(ctx, states[i], xs[i], top + sh + 12, on ? [C.accent, C.warn, C.good, C.accent2][i] : C.dim, 9);
    if (i < 3) arrow(ctx, xs[i] + sw / 2 + 2, cy, xs[i + 1] - sw / 2 - 2, cy, C.line, 1.2);
  }
  // login node: a tiny script
  const sx = xs[0] - sw / 2 + 10, sy = top + 24;
  for (let l = 0; l < 4; l++) { ctx.fillStyle = l === 0 ? C.accent : C.dim; ctx.globalAlpha = 0.6; ctx.fillRect(sx, sy + l * 9, (sw - 22) * [0.8, 0.6, 0.9, 0.5][l], 3); }
  ctx.globalAlpha = 1;
  if (!narrow) text(ctx, "job.sh", xs[0], top + sh - 12, C.dim, 9);

  // other people's jobs ahead in the queue: they leave one by one before ours moves up
  const qx = xs[1], slotY = (k: number) => top + sh - 20 - k * 22;
  const ahead = 2 - Math.floor(clamp01((t - 0.14) / 0.28) * 2.999);
  for (let k = 0; k < ahead; k++) box(ctx, qx - sw / 2 + 8, slotY(k) - 9, sw - 16, 18, C.dim, "other");

  // a node grid inside "compute nodes"
  const nx = xs[2] - sw / 2 + 8, ny = top + 22, cols = 4, rows = 2, cw = (sw - 16) / cols, ch = Math.min(22, (sh - 60) / rows);
  const running = t > 0.5 && t < 0.86 && kind !== "scancel";
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const mine = r === 0 && running;
    rr(ctx, nx + c * cw + 2, ny + r * ch + 2, cw - 4, ch - 4, 3);
    ctx.fillStyle = mine ? TCOL[c] : C.dim;
    ctx.globalAlpha = mine ? 0.45 + 0.3 * Math.sin(now / 220 + c) : 0.12; ctx.fill(); ctx.globalAlpha = 1;
  }
  if (kind === "srun" && running) text(ctx, "4 tasks", xs[2], ny + ch * 2 + 10, C.good, 9, "center", "600");

  // our job card
  const cancelled = kind === "scancel" && t > 0.3;
  const stay = kind === "salloc" ? 0.9 : 0.86;
  let x: number, y: number, st: keyof typeof STATE_COL;
  if (t < 0.12) { const e = ease(t, 0, 0.12); x = lerp(xs[0], qx, e); y = lerp(cy, slotY(2), e); st = "PD"; }
  else if (t < 0.44) { x = qx; y = slotY(Math.min(2, ahead)); st = "PD"; }
  else if (t < 0.5) { const e = ease(t, 0.44, 0.5); x = lerp(qx, xs[2], e); y = lerp(slotY(0), top + sh - 20, e); st = "R"; }
  else if (t < stay) { x = xs[2]; y = top + sh - 20; st = "R"; }
  else { const e = ease(t, stay, stay + 0.06); x = lerp(xs[2], xs[3], e); y = lerp(top + sh - 20, cy, e); st = "CD"; }
  if (cancelled) { st = "CA"; x = qx; y = slotY(Math.min(2, ahead)) + ease(t, 0.3, 0.5) * 30; }
  const fade = cancelled ? 1 - ease(t, 0.36, 0.55) : 1;
  if (fade > 0.02) {
    ctx.globalAlpha = fade;
    box(ctx, x - (sw - 16) / 2, y - 10, sw - 16, 20, STATE_COL[st], `${JOB} ${st}`, 10);
    ctx.globalAlpha = 1;
  }
  if (st === "R" && t >= 0.5) { // progress of the run
    const pr = clamp01((t - 0.5) / (stay - 0.5));
    rr(ctx, xs[2] - sw / 2 + 8, top + sh - 6, (sw - 16) * pr, 3, 1); ctx.fillStyle = C.good; ctx.fill();
  }

  // command line + response, and per-kind detail
  const cmd: Record<string, [string, string]> = {
    sbatch: ["$ sbatch job.sh", `Submitted batch job ${JOB.slice(1)}`],
    srun: ["$ srun -n 4 ./app", "one task per core, inside the allocation"],
    salloc: ["$ salloc -N1 -t 30", "Granted job allocation — interactive shell"],
    squeue: ["$ squeue -u $USER", "ST: PD = waiting · R = running"],
    scancel: [`$ scancel ${JOB.slice(1)}`, "job removed from the queue"],
    sacct: [`$ sacct -j ${JOB.slice(1)}`, "State, Elapsed, MaxRSS after it ends"],
    seff: [`$ seff ${JOB.slice(1)}`, "CPU efficiency 87% · Memory efficiency 41%"],
    output: ["#SBATCH --output=run-%j.out", "stdout streams into a file, not your terminal"],
    scontrol: [`$ scontrol show job ${JOB.slice(1)}`, "JobState=PENDING Reason=Priority"],
  };
  const [c1, c2] = cmd[kind] ?? cmd.sbatch;
  text(ctx, c1, 12, 14, C.accent, narrow ? 10 : 11, "left", "600");
  const showResp = kind === "sbatch" ? t > 0.1 : kind === "sacct" || kind === "seff" ? t > 0.9 : kind === "scancel" ? t > 0.3 : true;
  if (showResp) text(ctx, c2, 12, 29, C.muted, narrow ? 9 : 10, "left");
  if (kind === "output" && running) { // lines streaming into a file under the node
    const fy = top + sh + 26;
    for (let k = 0; k < 3; k++) { const ph = (now / 700 + k / 3) % 1; ctx.fillStyle = C.good; ctx.globalAlpha = 1 - ph; ctx.fillRect(xs[2] - 14 + k * 10, lerp(top + sh, fy, ph), 6, 2); }
    ctx.globalAlpha = 1;
  }

  const caps: Record<string, string> = {
    sbatch: "sbatch queues a script; it runs later, when the scheduler finds free nodes",
    srun: "srun launches the parallel tasks on the cores your job was given",
    salloc: "salloc reserves nodes and hands you a shell to run on them interactively",
    squeue: "squeue shows where each job is: PD (waiting) or R (running)",
    scancel: "scancel removes a job — pending or running",
    sacct: "sacct reads the accounting record once a job has finished",
    seff: "seff compares what you asked for with what the job actually used",
    output: "--output / --error decide which files the job's prints go to",
    scontrol: "scontrol inspects (and holds/releases) a job; Reason says why it waits",
  };
  caption(ctx, w, h, caps[kind] ?? caps.sbatch, C.good);
};

/* ---------- node allocation: what a resource request actually reserves ---------- */

const nodeAlloc: Archetype = (ctx, w, h, now, p) => {
  const mode = p.mode ?? "nodes";
  const N = 4, narrow = w < 460;
  const perRow = narrow ? 2 : 4, rowsN = Math.ceil(N / perRow);
  const gap = 10, availH = h - 40 - 52;
  const nw = (w - 24 - gap * (perRow - 1)) / perRow, nh = Math.min(150, (availH - gap * (rowsN - 1)) / rowsN);
  const top = 40 + Math.max(0, (availH - (nh * rowsN + gap * (rowsN - 1))) / 2);
  const pulse = 0.55 + 0.3 * Math.sin(now / 260);
  const grow = ease((now / 4000) % 1, 0, 0.35);
  const feats = ["skylake", "a100", "skylake", "icelake"];
  const sinfoState = ["idle", "mix", "alloc", "down"];
  const sinfoCol = [C.good, C.warn, C.accent2, C.bad];

  // which cores the job holds on each node (task index, or -1)
  const owner = (n: number, c: number): number => {
    if (mode === "nodes" || mode === "env") return n < 2 && c < 4 ? n * 2 + (c >> 1) : -1;
    if (mode === "exclusive") return n === 0 && c < 4 ? 0 : -1;
    if (mode === "gpu" || mode === "mem") return n === 0 && c < 2 ? 0 : -1;
    if (mode === "constraint") return n === 1 && c < 4 ? 0 : -1;
    return -1;
  };
  const otherJob = (n: number, c: number) =>
    mode === "exclusive" ? n === 1 && c < 3 : mode === "sinfo" ? (n === 1 && c < 4) || n === 2 : false;

  for (let n = 0; n < N; n++) {
    const gx = 12 + (n % perRow) * (nw + gap), gy = top + Math.floor(n / perRow) * (nh + gap);
    const eligible = mode !== "constraint" || feats[n] === "a100";
    const down = mode === "sinfo" && n === 3;
    const nodeCol = mode === "sinfo" ? sinfoCol[n] : eligible ? C.accent : C.dim;
    panel(ctx, gx, gy, nw, nh, nodeCol, `node0${n + 1}`, eligible && !down);
    if (mode === "constraint" || mode === "sinfo") {
      const tag = mode === "sinfo" ? sinfoState[n] : feats[n];
      text(ctx, tag, gx + nw - 8, gy + 10, mode === "sinfo" ? sinfoCol[n] : eligible ? C.good : C.dim, 9, "right", "600");
    }
    // 8 cores
    const cols = 4, cx0 = gx + 8, cy0 = gy + 22, cw = (nw - 16) / cols, chh = Math.min(24, (nh - 60) / 2);
    for (let c = 0; c < 8; c++) {
      const x = cx0 + (c % cols) * cw, y = cy0 + Math.floor(c / cols) * (chh + 4);
      const o = owner(n, c);
      const reserved = mode === "exclusive" && n === 0 && c >= 4;
      rr(ctx, x + 2, y, cw - 4, chh, 3);
      if (o >= 0) { ctx.fillStyle = TCOL[o]; ctx.globalAlpha = c < Math.ceil(grow * 8) || grow >= 1 ? pulse : 0.12; }
      else if (otherJob(n, c)) { ctx.fillStyle = mode === "sinfo" ? sinfoCol[n] : C.muted; ctx.globalAlpha = 0.35; }
      else if (reserved) { ctx.fillStyle = C.accent; ctx.globalAlpha = 0.14; }
      else { ctx.fillStyle = down ? C.bad : C.dim; ctx.globalAlpha = down ? 0.1 : 0.12; }
      ctx.fill(); ctx.globalAlpha = 1;
      if (reserved) { ctx.strokeStyle = C.accent; ctx.setLineDash([2, 2]); ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]); }
      if (mode === "env" && o >= 0 && c % 2 === 0) text(ctx, String(o), x + cw / 2, y + chh / 2, C.ink, 9, "center", "700");
    }
    if (mode === "exclusive" && n === 1) text(ctx, "other user", gx + nw / 2, cy0 + chh * 2 + 12, C.muted, 9);
    if (mode === "exclusive" && n === 0) text(ctx, "yours, unshared", gx + nw / 2, cy0 + chh * 2 + 12, C.accent, 9);
    // memory bar
    const my = gy + nh - 16, mw = nw - 16;
    rr(ctx, gx + 8, my, mw, 7, 3); ctx.fillStyle = "#121b29"; ctx.fill();
    if (mode === "mem" && n === 0) {
      const req = 0.6, use = req * (0.55 + 0.6 * ease((now / 4000) % 1, 0.1, 0.9));
      const over = use > req;
      rr(ctx, gx + 8, my, mw * Math.min(use, 1), 7, 3); ctx.fillStyle = over ? C.bad : C.good; ctx.fill();
      ctx.strokeStyle = C.warn; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(gx + 8 + mw * req, my - 4); ctx.lineTo(gx + 8 + mw * req, my + 11); ctx.stroke();
      text(ctx, over ? "OUT_OF_MEMORY" : "--mem limit", gx + 8 + mw * req, my - 9, over ? C.bad : C.warn, 9, "center", "600");
    } else if (owner(n, 0) >= 0 || owner(n, 4) >= 0) {
      rr(ctx, gx + 8, my, mw * 0.35 * grow, 7, 3); ctx.fillStyle = C.accent; ctx.globalAlpha = 0.6; ctx.fill(); ctx.globalAlpha = 1;
    }
    // GPUs
    if (mode === "gpu") {
      const gw2 = (nw - 16) / 4;
      for (let g = 0; g < 4; g++) {
        const mine = n === 0 && g < 2;
        rr(ctx, gx + 8 + g * gw2 + 2, my - 22, gw2 - 4, 14, 3);
        ctx.fillStyle = mine ? C.good : C.dim; ctx.globalAlpha = mine ? pulse : 0.15; ctx.fill(); ctx.globalAlpha = 1;
        if (!narrow || g < 2) text(ctx, "gpu", gx + 8 + g * gw2 + gw2 / 2, my - 15, mine ? C.ink : C.dim, 8, "center", "700");
      }
    }
  }

  const req: Record<string, string> = {
    nodes: "--nodes=2 --ntasks=4 --cpus-per-task=2",
    exclusive: "--ntasks=4 --exclusive",
    mem: "--mem=24G",
    gpu: "--gres=gpu:2",
    constraint: "--constraint=a100",
    sinfo: "$ sinfo",
    env: "SLURM_NTASKS=4  SLURM_NODELIST=node[01-02]",
  };
  text(ctx, req[mode] ?? req.nodes, 12, 18, C.accent, narrow ? 10 : 11, "left", "600");
  const caps: Record<string, string> = {
    nodes: "2 nodes × 2 tasks × 2 cores each: the scheduler reserves exactly these cores",
    exclusive: "--exclusive: the whole node is yours, even the cores you don't use",
    mem: "go past your --mem request and the job is killed (OUT_OF_MEMORY)",
    gpu: "--gres=gpu:2 reserves two GPUs on the node alongside your cores",
    constraint: "--constraint only allows nodes that carry the requested feature",
    sinfo: "sinfo lists node states: idle, mix (partly used), alloc (full), down",
    env: "inside the job, SLURM_* variables tell each task where and who it is",
  };
  caption(ctx, w, h, caps[mode] ?? caps.nodes, C.good);
};

/* ---------- wall time: finish before the limit, or get killed at it ---------- */

const wallTime: Archetype = (ctx, w, h, now) => {
  const t = (now / 9000) % 1, second = t >= 0.5, u = (t % 0.5) / 0.5;
  const x0 = 24, x1 = w - 24, limitX = lerp(x0, x1, 0.78);
  const y = h * 0.42, bh = 26;
  text(ctx, "#SBATCH --time=01:00:00", 12, 18, C.accent, w < 460 ? 10 : 11, "left", "600");
  // time axis
  ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x0, y + bh + 18); ctx.lineTo(x1, y + bh + 18); ctx.stroke();
  for (let k = 0; k <= 4; k++) { const xx = lerp(x0, limitX, k / 4); text(ctx, `${k * 15}m`, xx, y + bh + 30, C.dim, 9); }
  // limit
  ctx.strokeStyle = C.warn; ctx.lineWidth = 2; ctx.setLineDash([5, 4]);
  ctx.beginPath(); ctx.moveTo(limitX, y - 28); ctx.lineTo(limitX, y + bh + 22); ctx.stroke(); ctx.setLineDash([]);
  text(ctx, "limit", limitX, y - 36, C.warn, 10, "center", "600");
  // the run
  const need = second ? 1.15 : 0.62; // fraction of the limit the job needs
  const prog = Math.min(u * 1.25, 1) * need;
  const reached = Math.min(prog, 1);
  const killed = second && prog >= 1;
  const done = !second && prog >= need - 1e-6;
  rr(ctx, x0, y, (limitX - x0) * reached, bh, 6);
  ctx.fillStyle = killed ? C.bad : done ? C.good : C.accent; ctx.globalAlpha = 0.7; ctx.fill(); ctx.globalAlpha = 1;
  if (second) { // the work it still needed, ghosted past the limit
    rr(ctx, limitX, y, (limitX - x0) * (need - 1), bh, 6); ctx.strokeStyle = killed ? C.bad : C.dim; ctx.setLineDash([3, 3]); ctx.lineWidth = 1; ctx.stroke(); ctx.setLineDash([]);
  }
  const label = killed ? "TIMEOUT — killed at the limit" : done ? "COMPLETED with time to spare" : second ? "run 2: needs 69 min" : "run 1: needs 37 min";
  text(ctx, label, x0 + 4, y - 12, killed ? C.bad : done ? C.good : C.muted, 10, "left", "600");
  caption(ctx, w, h, "--time is a hard wall: ask a little more than you need (shorter limits often start sooner)", C.warn);
};

/* ---------- job array: one script, many indexed tasks ---------- */

const jobArray: Archetype = (ctx, w, h, now) => {
  const N = 8, t = (now / 5600) % 1;
  const srcX = w < 460 ? 52 : 80, srcY = h * 0.42;
  box(ctx, srcX - 40, srcY - 18, 80, 36, C.accent, "job.sh", 6);
  text(ctx, "--array=0-7", srcX, srcY + 30, C.accent, 10, "center", "600");
  const x0 = srcX + 70, x1 = w - 16, ys = lanes(N, 34, h - 70);
  const dur = [0.5, 0.7, 0.45, 0.8, 0.6, 0.55, 0.75, 0.4];
  for (let i = 0; i < N; i++) {
    const y = ys[i];
    ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(srcX + 40, srcY); ctx.lineTo(x0, y); ctx.stroke();
    text(ctx, String(i), x0 + 8, y, TCOL[i], 10, "center", "700");
    const bx = x0 + 18, span = x1 - bx;
    rr(ctx, bx, y - 7, span, 14, 4); ctx.fillStyle = "#0a0f18"; ctx.fill();
    const pr = clamp01((t - 0.08) / dur[i]);
    rr(ctx, bx, y - 7, span * pr, 14, 4); ctx.fillStyle = pr >= 1 ? C.good : TCOL[i]; ctx.globalAlpha = 0.6; ctx.fill(); ctx.globalAlpha = 1;
    if (span > 150) text(ctx, `in_${i}.dat`, bx + 6, y, C.ink, 9, "left", "600");
  }
  caption(ctx, w, h, "one script becomes 8 independent tasks; $SLURM_ARRAY_TASK_ID picks each one's input", C.accent);
};

/* ---------- dependencies: B waits for A to succeed ---------- */

const jobDeps: Archetype = (ctx, w, h, now) => {
  const t = (now / 7200) % 1;
  const jobs = ["preprocess", "simulate", "postprocess"];
  const xs = lanes(3, w * 0.17, w * 0.83), y = h * 0.4, bw = Math.min(130, w / 3.6), bh = 54;
  const startAt = [0.04, 0.36, 0.68], len = 0.26;
  for (let i = 0; i < 3; i++) {
    const s = startAt[i], pr = clamp01((t - s) / len);
    const st = t < s ? "PD" : pr < 1 ? "R" : "CD";
    const col = st === "PD" ? C.warn : st === "R" ? C.good : C.accent;
    panel(ctx, xs[i] - bw / 2, y - bh / 2, bw, bh, col, `job ${"ABC"[i]}`, true);
    text(ctx, w < 460 ? jobs[i].slice(0, 6) : jobs[i], xs[i], y - 2, C.text, 10);
    rr(ctx, xs[i] - bw / 2 + 8, y + 12, (bw - 16) * pr, 5, 2); ctx.fillStyle = col; ctx.fill();
    text(ctx, st === "PD" && i > 0 ? "PD (Dependency)" : st, xs[i], y + bh / 2 + 13, col, 9, "center", "600");
    if (i < 2) {
      arrow(ctx, xs[i] + bw / 2 + 2, y, xs[i + 1] - bw / 2 - 2, y, t > startAt[i] + len ? C.good : C.dim, 1.5);
      if (w >= 460) text(ctx, "afterok", (xs[i] + xs[i + 1]) / 2, y - 12, C.dim, 9);
    }
  }
  text(ctx, `$ sbatch --dependency=afterok:<A> sim.sh`, 12, 18, C.accent, w < 460 ? 9 : 11, "left", "600");
  caption(ctx, w, h, "--dependency=afterok: each job waits in the queue until the previous one succeeds", C.good);
};

export const slurmArchetypes: Record<string, Archetype> = { jobLifecycle, nodeAlloc, wallTime, jobArray, jobDeps };
