// CUDA scenes for /reference: grid/block/thread indexing, SM occupancy, warp-level primitives,
// the GPU memory hierarchy, access patterns, streams and device management. Same conventions as
// archetypes.ts: pure frame functions of `now`, literal colors, layouts from ~300px to ~760px.
import { C, TCOL } from "@vhpce/viz/palette";
import { rr, box, panel, arrow, text, caption, ease, lerp, clamp01, type Archetype } from "./kit";

const mono = (w: number) => (w < 460 ? 10 : 11);

/* ---------- grid → blocks → threads, and the global index ---------- */

const cudaGrid: Archetype = (ctx, w, h, now, p) => {
  const level = p.level ?? "launch";
  if (level === "dim3") return grid2d(ctx, w, h, now);
  const B = 4, TPB = 8, t = (now / 6400) % 1;
  const gap = 8, bw = (w - 24 - gap * (B - 1)) / B, cw = (bw - 12) / 4, ch = Math.max(16, Math.min(30, (h - 230) / 2)), bh = 22 + ch * 2 + 10;
  const top = 44 + Math.max(0, (h - 44 - 64 - bh - 80) / 2);
  const g = Math.min(B * TPB - 1, Math.floor(t * B * TPB)), gb = g >> 3, gt = g & 7;
  for (let b = 0; b < B; b++) {
    const bx = 12 + b * (bw + gap);
    const shown = level === "launch" ? ease(t, b * 0.08, b * 0.08 + 0.08) : 1;
    ctx.globalAlpha = 0.25 + 0.75 * shown;
    panel(ctx, bx, top, bw, bh, C.good, bw > 70 ? `block ${b}` : `b${b}`, level === "launch" || gb === b);
    for (let k = 0; k < TPB; k++) {
      const x = bx + 6 + (k % 4) * cw, y = top + 22 + Math.floor(k / 4) * (ch + 4);
      const active = level === "index" ? b === gb && k === gt : shown >= 1 && t > 0.4;
      rr(ctx, x + 1, y, cw - 2, ch, 3);
      ctx.fillStyle = active ? (level === "index" ? C.warn : TCOL[b]) : C.dim;
      ctx.globalAlpha = (active ? (level === "index" ? 0.95 : 0.45 + 0.3 * Math.sin(now / 240 + k)) : 0.15) * (0.25 + 0.75 * shown);
      ctx.fill();
      if (cw > 18) text(ctx, String(k), x + cw / 2, y + ch / 2, active ? C.ink : C.dim, 9, "center", "600");
    }
    ctx.globalAlpha = 1;
  }
  // the array a[0..31] each thread works on
  const ay = top + bh + 34, acw = (w - 24) / 32;
  text(ctx, "a[ ]", 12, ay - 10, C.dim, 9, "left");
  for (let i = 0; i < 32; i++) {
    const done = level === "launch" ? t > 0.45 + (i >> 3) * 0.05 : i <= g;
    rr(ctx, 12 + i * acw + 0.5, ay, acw - 1, 16, 2);
    ctx.fillStyle = level === "index" && i === g ? C.warn : done ? TCOL[i >> 3] : C.dim;
    ctx.globalAlpha = level === "index" && i === g ? 1 : done ? 0.5 : 0.12; ctx.fill(); ctx.globalAlpha = 1;
  }
  if (level === "index") {
    const tx = 12 + gb * (bw + gap) + 6 + (gt % 4) * cw + cw / 2, ty = top + 22 + Math.floor(gt / 4) * (ch + 4) + ch;
    arrow(ctx, tx, ty + 2, 12 + g * acw + acw / 2, ay - 2, C.warn, 1.5);
    text(ctx, `i = blockIdx.x * blockDim.x + threadIdx.x = ${gb}*8 + ${gt} = ${g}`, w / 2, ay + 34, C.warn, w < 460 ? 9 : 11, "center", "600");
    text(ctx, "__global__ void k(float *a) { int i = …; a[i] = …; }", 12, 18, C.accent, mono(w) - 1, "left", "600");
  } else {
    text(ctx, "kernel<<<4, 8>>>(a);  // 4 blocks × 8 threads", 12, 18, C.accent, mono(w), "left", "600");
  }
  caption(ctx, w, h, level === "index"
    ? "every thread computes its own global index and handles one element"
    : "__global__ runs on the GPU; <<<blocks, threads>>> launches one thread per element", C.good);
};

function grid2d(ctx: CanvasRenderingContext2D, w: number, h: number, now: number) {
  const GX = 3, GY = 2, BX = 4, BY = 4, gap = 10, top = 42;
  const areaH = h - top - 78, bw = (w - 24 - gap * (GX - 1)) / GX, bh = (areaH - gap) / GY;
  const step = Math.floor(now / 1300) % (GX * GY);
  const sbx = step % GX, sby = Math.floor(step / GX), stx = (step * 3 + 2) % BX, sty = (step * 2 + 1) % BY;
  for (let by = 0; by < GY; by++) for (let bx = 0; bx < GX; bx++) {
    const x0 = 12 + bx * (bw + gap), y0 = top + by * (bh + gap), sel = bx === sbx && by === sby;
    panel(ctx, x0, y0, bw, bh, C.good, `(${bx},${by})`, sel);
    const cw = (bw - 12) / BX, ch = (bh - 24) / BY;
    for (let ty = 0; ty < BY; ty++) for (let tx = 0; tx < BX; tx++) {
      const hit = sel && tx === stx && ty === sty;
      rr(ctx, x0 + 6 + tx * cw + 1, y0 + 20 + ty * ch + 1, cw - 2, ch - 2, 2);
      ctx.fillStyle = hit ? C.warn : sel ? C.good : C.dim; ctx.globalAlpha = hit ? 1 : sel ? 0.3 : 0.12; ctx.fill(); ctx.globalAlpha = 1;
    }
  }
  text(ctx, "dim3 grid(3, 2), block(4, 4);  k<<<grid, block>>>();", 12, 18, C.accent, mono(w) - 1, "left", "600");
  const gx = sbx * BX + stx, gy = sby * BY + sty;
  text(ctx, `blockIdx=(${sbx},${sby}) threadIdx=(${stx},${sty}) → x=${gx}, y=${gy}`, w / 2, h - 54, C.warn, w < 460 ? 9 : 11, "center", "600");
  caption(ctx, w, h, "dim3 gives grids and blocks 2-D (or 3-D) shape — natural for images and matrices", C.good);
}

/* ---------- SM occupancy: how many blocks fit at once ---------- */

const smOccupancy: Archetype = (ctx, w, h, now, p) => {
  const kind = p.kind ?? "bounds";
  if (kind === "occupancy") return occupancySweep(ctx, w, h, now);
  const t = (now / 8000) % 1, withLB = t >= 0.5, u = (t % 0.5) / 0.5;
  const fit = withLB ? 8 : 4, regs = withLB ? 32 : 64;
  const narrow = w < 460, top = 46;
  const smW = narrow ? w - 24 : w * 0.58, smH = h - top - 60;
  panel(ctx, 12, top, smW, smH, C.good, "one SM (streaming multiprocessor)");
  const sw = (smW - 20 - 3 * 6) / 4, sh = (smH - 34 - 6) / 2;
  const placed = Math.floor(ease(u, 0.05, 0.6) * 8.999);
  for (let s = 0; s < 8; s++) {
    const x = 22 + (s % 4) * (sw + 6), y = top + 24 + Math.floor(s / 4) * (sh + 6);
    const resident = s < Math.min(placed, fit), rejected = s >= fit && s < placed;
    rr(ctx, x, y, sw, sh, 6);
    ctx.fillStyle = resident ? TCOL[s] : "#0a0f18"; ctx.globalAlpha = resident ? 0.4 : 1; ctx.fill(); ctx.globalAlpha = 1;
    ctx.strokeStyle = rejected ? C.bad : resident ? TCOL[s] : C.line; ctx.lineWidth = 1; ctx.stroke();
    text(ctx, resident ? "block" : rejected ? "no room" : "", x + sw / 2, y + sh / 2, resident ? C.text : C.bad, 9);
  }
  // register file bar
  const bx = narrow ? 12 : 24 + smW, by = narrow ? top + smH + 8 : top + 20, bwid = narrow ? w - 24 : w - bx - 12;
  const used = Math.min(placed, fit) / fit;
  if (!narrow) {
    text(ctx, "register file (64K)", bx, by - 8, C.muted, 9, "left");
    rr(ctx, bx, by, bwid, 14, 4); ctx.fillStyle = "#121b29"; ctx.fill();
    rr(ctx, bx, by, bwid * used, 14, 4); ctx.fillStyle = used >= 1 ? C.warn : C.accent; ctx.fill();
    text(ctx, `${regs} regs / thread`, bx, by + 30, C.accent, 10, "left", "600");
    text(ctx, `occupancy ${Math.round((Math.min(placed, fit) / 8) * 100)}%`, bx, by + 50, withLB ? C.good : C.warn, 11, "left", "600");
  } else {
    text(ctx, `${regs} regs/thread · occupancy ${Math.round((Math.min(placed, fit) / 8) * 100)}%`, 12, by + 4, withLB ? C.good : C.warn, 10, "left", "600");
  }
  text(ctx, withLB ? "__launch_bounds__(256, 8)" : "no launch bounds", 12, 18, withLB ? C.good : C.accent, mono(w), "left", "600");
  caption(ctx, w, h, withLB
    ? "the bound caps registers per thread, so twice as many blocks stay resident"
    : "registers run out after 4 blocks: the rest of the SM sits idle", withLB ? C.good : C.warn);
};

function occupancySweep(ctx: CanvasRenderingContext2D, w: number, h: number, now: number) {
  const sizes = [128, 256, 512, 1024], occ = [0.5, 1, 0.75, 0.5];
  const t = (now / 6000) % 1, tried = Math.min(4, Math.floor(t * 5.5));
  const top = 50, rowH = Math.min(36, (h - top - 60) / 4), x0 = w < 460 ? 64 : 110, x1 = w - 60;
  text(ctx, "cudaOccupancyMaxPotentialBlockSize(&minGrid, &block, k)", 12, 18, C.accent, mono(w) - 1, "left", "600");
  for (let i = 0; i < 4; i++) {
    const y = top + i * rowH, on = i < tried, best = tried >= 4 && i === 1;
    text(ctx, `${sizes[i]} thr`, x0 - 10, y + rowH / 2 - 3, on ? C.text : C.dim, 10, "right");
    rr(ctx, x0, y + 4, x1 - x0, rowH - 14, 4); ctx.fillStyle = "#121b29"; ctx.fill();
    if (on) { rr(ctx, x0, y + 4, (x1 - x0) * occ[i], rowH - 14, 4); ctx.fillStyle = best ? C.good : C.accent; ctx.globalAlpha = best ? 0.9 : 0.5; ctx.fill(); ctx.globalAlpha = 1; }
    if (on) text(ctx, `${Math.round(occ[i] * 100)}%`, x1 + 8, y + rowH / 2 - 3, best ? C.good : C.muted, 10, "left", "600");
  }
  if (tried >= 4) text(ctx, "→ block = 256", w / 2, top + 4 * rowH + 8, C.good, 11, "center", "700");
  caption(ctx, w, h, "the runtime tries block sizes and returns the one that keeps the most warps resident", C.good);
}

/* ---------- warp-level: 32 lanes in lock-step ---------- */

function laneGeom(w: number, h: number) {
  const perRow = w >= 560 ? 32 : 16, rows = 32 / perRow, cw = (w - 24) / perRow, ch = perRow === 32 ? 30 : 24;
  const top = Math.max(52, (h - (rows * (ch + 22) - 22)) / 2 - 24);
  const at = (i: number) => ({ x: 12 + (i % perRow) * cw, y: top + Math.floor(i / perRow) * (ch + 22), cw, ch });
  return { at, rows, cw, ch, bottom: top + rows * (ch + 22) - 22 };
}

const warpLanes: Archetype = (ctx, w, h, now, p) => {
  const op = p.op ?? "shfl";
  if (op === "cub") return blockReduce(ctx, w, h, now);
  const L = laneGeom(w, h), t = (now / 6000) % 1;
  const cell = (i: number, fill: string, alpha: number, label?: string, stroke?: string) => {
    const g = L.at(i);
    rr(ctx, g.x + 1, g.y, g.cw - 2, g.ch, 3); ctx.fillStyle = fill; ctx.globalAlpha = alpha; ctx.fill(); ctx.globalAlpha = 1;
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.2; ctx.stroke(); }
    if (label && g.cw >= 14) text(ctx, label, g.x + g.cw / 2, g.y + g.ch / 2, C.ink, 9, "center", "700");
  };
  if (op === "vote") {
    const pred = (i: number) => (i * 7 + 3) % 5 !== 0 && i % 11 !== 4;
    const seen = Math.floor(clamp01(t / 0.6) * 32);
    for (let i = 0; i < 32; i++) {
      const known = i < seen;
      cell(i, known ? (pred(i) ? C.good : C.bad) : C.dim, known ? 0.75 : 0.15, known ? (pred(i) ? "1" : "0") : undefined);
    }
    text(ctx, "bool p = (x[lane] > 0);", 12, 18, C.accent, mono(w), "left", "600");
    if (t > 0.65) {
      let mask = 0; for (let i = 0; i < 32; i++) if (pred(i)) mask |= 1 << i;
      const hex = "0x" + (mask >>> 0).toString(16).toUpperCase().padStart(8, "0");
      const y = L.bottom + 22;
      text(ctx, `__ballot_sync → ${hex}`, 12, y, C.accent, mono(w), "left", "600");
      text(ctx, "__any_sync → 1    __all_sync → 0", 12, y + 18, C.warn, mono(w), "left", "600");
    }
    caption(ctx, w, h, "warp vote: all 32 lanes evaluate a condition and share the answer in one step", C.good);
    return;
  }
  if (op === "syncwarp") {
    const phase = t < 0.33 ? 0 : t < 0.66 ? 1 : 2;
    for (let i = 0; i < 32; i++) {
      const active = phase === 2 || (phase === 0 ? i % 2 === 0 : i % 2 === 1);
      cell(i, phase === 2 ? C.good : i % 2 === 0 ? C.accent : C.accent2, active ? 0.75 : 0.1);
    }
    const msg = ["if (lane % 2 == 0) { A }   ← odd lanes idle", "else { B }   ← even lanes idle", "__syncwarp();   ← all 32 lanes together again"][phase];
    text(ctx, "divergent branch inside one warp", 12, 18, C.accent, mono(w), "left", "600");
    text(ctx, msg, 12, L.bottom + 24, phase === 2 ? C.good : C.warn, mono(w), "left", "600");
    caption(ctx, w, h, "a divergent warp runs each branch in turn; __syncwarp reconverges the lanes", C.good);
    return;
  }
  // shfl_down reduction: 5 steps (offset 16, 8, 4, 2, 1)
  const step = Math.min(5, Math.floor(t * 6.5));
  const alive = 32 >> step;
  for (let i = 0; i < 32; i++) {
    const v = i < alive ? 1 << step : 0;
    cell(i, i === 0 && step === 5 ? C.warn : C.good, i < alive ? 0.35 + 0.1 * step : 0.08, i < alive ? String(v) : undefined, i === 0 && step === 5 ? C.warn : undefined);
  }
  if (step < 5) {
    const off = 16 >> step;
    const k = (t * 6.5) % 1;
    for (let i = 0; i < off; i++) {
      const a = L.at(i + off), b = L.at(i);
      ctx.strokeStyle = C.accent; ctx.globalAlpha = 0.25 + 0.5 * k; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(a.x + a.cw / 2, a.y); ctx.quadraticCurveTo((a.x + b.x) / 2 + a.cw / 2, Math.min(a.y, b.y) - 18, b.x + b.cw / 2, b.y); ctx.stroke();
      ctx.globalAlpha = 1;
    }
    text(ctx, `v += __shfl_down_sync(FULL, v, ${off});`, 12, 18, C.accent, mono(w), "left", "600");
  } else text(ctx, "lane 0 holds the warp's sum: 32", 12, 18, C.warn, mono(w), "left", "600");
  caption(ctx, w, h, "shuffles pass registers between lanes: 5 steps sum 32 values, no shared memory", C.good);
};

function blockReduce(ctx: CanvasRenderingContext2D, w: number, h: number, now: number) {
  const t = (now / 6000) % 1, W = 4, top = 44, rowH = Math.min(30, (h - top - 70) / W);
  const stage = t < 0.35 ? 0 : t < 0.65 ? 1 : 2;
  const laneW = Math.min(16, (w * 0.5 - 24) / 8);
  for (let wp = 0; wp < W; wp++) {
    const y = top + wp * rowH;
    text(ctx, `warp ${wp}`, 12, y + rowH / 2 - 2, C.muted, 9, "left");
    for (let l = 0; l < 8; l++) {
      const x = 56 + l * laneW, live = stage === 0 || l === 0;
      rr(ctx, x, y + 2, laneW - 2, rowH - 8, 2); ctx.fillStyle = TCOL[wp]; ctx.globalAlpha = live ? 0.6 : 0.1; ctx.fill(); ctx.globalAlpha = 1;
    }
    if (stage >= 1) arrow(ctx, 56 + laneW, y + rowH / 2 - 2, w * 0.62 - 6, top + wp * rowH + rowH / 2 - 2, C.dim, 1);
  }
  const sx = w * 0.62, sw2 = Math.min(26, (w - sx - 70) / 4);
  if (stage >= 1) {
    text(ctx, "shared", sx, top - 8, C.muted, 9, "left");
    for (let wp = 0; wp < W; wp++) { rr(ctx, sx, top + wp * rowH + 2, sw2 * 1.3, rowH - 8, 3); ctx.fillStyle = TCOL[wp]; ctx.globalAlpha = stage === 1 ? 0.7 : 0.25; ctx.fill(); ctx.globalAlpha = 1; }
  }
  if (stage === 2) {
    const ry = top + W * rowH / 2 - 14;
    arrow(ctx, sx + sw2 * 1.3 + 4, ry + 14, w - 62, ry + 14, C.warn, 1.5);
    box(ctx, w - 58, ry, 46, 28, C.warn, "Σ", 10);
  }
  text(ctx, "cub::BlockReduce<float, 128>(tmp).Sum(v)", 12, 18, C.accent, mono(w) - 1, "left", "600");
  const msg = ["1. each warp reduces itself with shuffles", "2. one partial per warp goes to shared memory", "3. warp 0 combines the partials → block total"][stage];
  text(ctx, msg, 12, top + W * rowH + 18, C.warn, mono(w) - 1, "left", "600");
  caption(ctx, w, h, "CUB packages the fast, tested pattern: warp shuffles, then one warp finishes", C.good);
}

/* ---------- memory hierarchy ---------- */

const gpuMemory: Archetype = (ctx, w, h, now, p) => {
  const kind = p.kind ?? "global";
  const narrow = w < 460, t = (now / 4800) % 1;
  const top = 36, bottom = h - 50, hostW = narrow ? 62 : Math.min(150, w * 0.2);
  const gx = 12 + hostW + (narrow ? 20 : 36), gw = w - 12 - gx, gh = bottom - top;
  // host
  panel(ctx, 12, top, hostW, gh, C.accent, narrow ? "CPU" : "host (CPU RAM)", ["memcpy", "managed", "pinned", "malloc"].includes(kind));
  // PCIe
  const linkY = top + gh * 0.72;
  ctx.strokeStyle = C.line; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(12 + hostW, linkY); ctx.lineTo(gx, linkY); ctx.stroke();
  if (!narrow) text(ctx, "PCIe", (12 + hostW + gx) / 2, linkY - 10, C.dim, 9);
  // GPU
  panel(ctx, gx, top, gw, gh, C.good, "GPU", true);
  const smY = top + 20, smH = gh * 0.42, smW = (gw - 24) / 2;
  const chips = ["regs", "shared", "const$", "tex$"];
  const lit: Record<string, string> = { shared: "shared", constant: "const$", texture: "tex$", global: "regs" };
  const chipPos = (sm: number, c: number) => {
    const x0 = gx + 8 + sm * (smW + 8), cw = (smW - 12) / 2, ch = (smH - 26) / 2;
    return { x: x0 + 4 + (c % 2) * cw, y: smY + 18 + Math.floor(c / 2) * ch, cw, ch };
  };
  for (let sm = 0; sm < 2; sm++) {
    const x0 = gx + 8 + sm * (smW + 8);
    rr(ctx, x0, smY, smW, smH, 6); ctx.fillStyle = "#0a0f18"; ctx.fill(); ctx.strokeStyle = C.line; ctx.lineWidth = 1; ctx.stroke();
    text(ctx, `SM ${sm}`, x0 + 6, smY + 9, C.dim, 9, "left");
    chips.forEach((c, i) => {
      const g = chipPos(sm, i), on = lit[kind] === c;
      rr(ctx, g.x + 1, g.y + 1, g.cw - 2, g.ch - 2, 3); ctx.fillStyle = on ? C.warn : C.dim; ctx.globalAlpha = on ? 0.55 : 0.14; ctx.fill(); ctx.globalAlpha = 1;
      if (g.cw > 30) text(ctx, c, g.x + g.cw / 2, g.y + g.ch / 2, on ? C.text : C.muted, 9);
    });
  }
  const l2Y = smY + smH + 8, l2H = 16;
  rr(ctx, gx + 8, l2Y, gw - 16, l2H, 4); ctx.fillStyle = C.accent2; ctx.globalAlpha = 0.2; ctx.fill(); ctx.globalAlpha = 1;
  text(ctx, "L2 cache", gx + gw / 2, l2Y + l2H / 2, C.accent2, 9);
  const gmY = l2Y + l2H + 8, gmH = bottom - 8 - gmY;
  rr(ctx, gx + 8, gmY, gw - 16, gmH, 5); ctx.fillStyle = C.accent; ctx.globalAlpha = 0.12; ctx.fill(); ctx.globalAlpha = 1;
  ctx.strokeStyle = kind === "global" || kind === "malloc" || kind === "memset" || kind === "memcpy" ? C.accent : C.line; ctx.lineWidth = 1; ctx.stroke();
  text(ctx, narrow ? "global (HBM)" : "global memory (HBM, GBs)", gx + 14, gmY + 10, C.accent, 9, "left");

  const pkt = (x: number, y: number, col: string, label = "") => box(ctx, x - 9, y - 8, 18, 16, col, label, 8);
  const region = { x: gx + 14, y: gmY + 18, w: Math.min(120, gw * 0.4), h: Math.max(8, gmH - 24) };
  const latency: Record<string, string> = {
    global: "~500 cycles", shared: "~30 cycles", constant: "~1 cycle on a hit (broadcast)", texture: "cached, 2-D locality",
  };
  if (kind === "global" || kind === "shared" || kind === "constant" || kind === "texture") {
    const tgt = chipPos(0, chips.indexOf(lit[kind])), tx = tgt.x + tgt.cw / 2, ty = tgt.y + tgt.ch / 2;
    if (kind === "shared") { // bounce between registers and shared, inside the SM
      const r = chipPos(0, 0), k = Math.abs(((now / 900) % 2) - 1);
      pkt(lerp(r.x + r.cw / 2, tx, k), lerp(r.y + r.ch / 2, ty, k), C.warn);
    } else {
      const k = (now / 1400) % 1, sy = gmY + gmH / 2;
      const y = k < 0.5 ? lerp(sy, l2Y + l2H / 2, k * 2) : lerp(l2Y + l2H / 2, ty, (k - 0.5) * 2);
      pkt(lerp(gx + gw * 0.3, tx, k), y, kind === "global" ? C.accent : C.warn);
    }
    text(ctx, latency[kind], w - 16, 16, C.warn, 10, "right", "600");
  } else if (kind === "malloc" || kind === "memset") {
    const grow = kind === "malloc" ? ease(t, 0.05, 0.4) * (1 - ease(t, 0.8, 0.95)) : 1;
    rr(ctx, region.x, region.y, region.w * grow, region.h, 3); ctx.fillStyle = C.good; ctx.globalAlpha = 0.35; ctx.fill(); ctx.globalAlpha = 1;
    if (kind === "memset") { const f = ease(t, 0.1, 0.7); rr(ctx, region.x, region.y, region.w * f, region.h, 3); ctx.fillStyle = C.warn; ctx.globalAlpha = 0.6; ctx.fill(); ctx.globalAlpha = 1; text(ctx, "0 0 0 0", region.x + region.w / 2, region.y + region.h / 2, C.ink, 9, "center", "700"); }
    if (grow > 0.05) { arrow(ctx, 12 + hostW - 10, top + 40, region.x + 6, region.y, C.dim, 1); text(ctx, "d_a", 12 + hostW / 2, top + 34, C.accent, 10, "center", "600"); }
    text(ctx, kind === "malloc" ? (t > 0.8 ? "cudaFree(d_a)" : "cudaMalloc(&d_a, n*sizeof(float))") : "cudaMemset(d_a, 0, bytes)", 12, 16, C.accent, mono(w) - 1, "left", "600");
  } else if (kind === "memcpy") {
    const back = t > 0.5, k = ease((t % 0.5) * 2, 0.1, 0.8);
    const x = back ? lerp(gx + 30, 12 + hostW / 2, k) : lerp(12 + hostW / 2, gx + 30, k);
    pkt(x, back ? linkY + 14 : linkY - 14, back ? C.accent2 : C.warn, "a");
    text(ctx, back ? "cudaMemcpy(h, d, n, DeviceToHost)" : "cudaMemcpy(d, h, n, HostToDevice)", 12, 16, back ? C.accent2 : C.warn, mono(w) - 1, "left", "600");
  } else if (kind === "managed") {
    ctx.strokeStyle = C.warn; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5;
    rr(ctx, 6, top - 6, w - 12, gh + 12, 12); ctx.stroke(); ctx.setLineDash([]);
    text(ctx, "one pointer, valid on both sides", w - 16, 16, C.warn, 10, "right", "600");
    const onGpu = t > 0.12 && t < 0.62, k = t < 0.62 ? ease(t, 0.12, 0.3) : 1 - ease(t, 0.62, 0.8);
    for (let pg = 0; pg < 3; pg++) {
      const kk = clamp01(k * 1.4 - pg * 0.2);
      pkt(lerp(12 + hostW / 2, gx + 40 + pg * 24, kk), lerp(top + 50 + pg * 22, gmY + gmH / 2, kk), C.warn);
    }
    text(ctx, onGpu ? "GPU touches it → pages migrate in" : "CPU touches it → pages migrate back", 12, h - 40, C.muted, 9, "left");
  } else if (kind === "pinned") {
    const second = t >= 0.5, k = ease((t % 0.5) * 2, 0.05, 0.85);
    const pgY = top + 40, pnY = top + gh * 0.55;
    text(ctx, "pageable", 12 + hostW / 2, pgY - 14, second ? C.dim : C.text, 9);
    text(ctx, "pinned", 12 + hostW / 2, pnY - 14, C.good, 9);
    rr(ctx, 20, pgY - 6, hostW - 16, 18, 3); ctx.strokeStyle = C.dim; ctx.lineWidth = 1; ctx.stroke();
    rr(ctx, 20, pnY - 6, hostW - 16, 18, 3); ctx.strokeStyle = C.good; ctx.stroke();
    if (!second) {
      const a = Math.min(1, k * 2), b = Math.max(0, k * 2 - 1);
      if (b === 0) pkt(12 + hostW / 2, lerp(pgY + 3, pnY + 3, a), C.warn);
      else pkt(lerp(12 + hostW / 2, gx + 30, b), lerp(pnY + 3, linkY, b), C.warn);
      text(ctx, "pageable: extra copy into a staging buffer first", 12, 16, C.warn, mono(w) - 1, "left", "600");
    } else {
      pkt(lerp(12 + hostW / 2, gx + 30, k), lerp(pnY + 3, linkY, k), C.good);
      text(ctx, "cudaMallocHost: DMA straight from pinned memory", 12, 16, C.good, mono(w) - 1, "left", "600");
    }
  }
  const caps: Record<string, string> = {
    global: "global memory is big and visible to every thread, but hundreds of cycles away",
    shared: "__shared__ lives on the SM: ~30 cycles, shared by the threads of one block",
    constant: "__constant__: small read-only cache, fastest when a warp reads the same address",
    texture: "texture reads go through a cache tuned for 2-D neighbours (images, grids)",
    malloc: "cudaMalloc reserves GPU global memory; the pointer is only valid on the device",
    memset: "cudaMemset fills device memory on the GPU, with no host round-trip",
    memcpy: "cudaMemcpy moves data across PCIe — often the slowest step, so do it rarely",
    managed: "cudaMallocManaged: one pointer for both sides; the driver migrates pages on demand",
    pinned: "pinned (page-locked) host memory skips the staging copy and enables async transfers",
  };
  caption(ctx, w, h, caps[kind] ?? caps.global, C.good);
};

/* ---------- access patterns: coalescing and shared-memory bank conflicts ---------- */

const memAccess: Archetype = (ctx, w, h, now, p) => {
  const mode = p.mode ?? "coalesce";
  const t = (now / 7000) % 1, bad = t >= 0.5, u = (t % 0.5) / 0.5;
  const thrY = 52, memY = h * 0.56;
  if (mode === "bank") {
    const N = 32, cw = (w - 24) / N;
    for (let i = 0; i < N; i++) {
      const bank = bad ? (2 * i) % 32 : i;
      const wave = bad ? (i < 16 ? 0 : 1) : 0, showWave = !bad || (u < 0.5 ? wave === 0 : wave === 1);
      rr(ctx, 12 + i * cw + 0.5, thrY, cw - 1, 14, 2); ctx.fillStyle = TCOL[i % 8]; ctx.globalAlpha = showWave ? 0.8 : 0.15; ctx.fill(); ctx.globalAlpha = 1;
      if (showWave) { ctx.strokeStyle = TCOL[i % 8]; ctx.globalAlpha = 0.45; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(12 + i * cw + cw / 2, thrY + 14); ctx.lineTo(12 + bank * cw + cw / 2, memY); ctx.stroke(); ctx.globalAlpha = 1; }
    }
    for (let b = 0; b < N; b++) {
      const hits = bad ? (b % 2 === 0 ? 2 : 0) : 1;
      rr(ctx, 12 + b * cw + 0.5, memY, cw - 1, 30, 2); ctx.fillStyle = hits === 2 ? C.bad : hits ? C.good : C.dim; ctx.globalAlpha = hits ? 0.6 : 0.12; ctx.fill(); ctx.globalAlpha = 1;
    }
    text(ctx, "32 threads of a warp", 12, thrY - 10, C.muted, 9, "left");
    text(ctx, "32 shared-memory banks", 12, memY + 44, C.muted, 9, "left");
    text(ctx, bad ? "s[2*tid]: two threads per bank → 2-way conflict, 2 passes" : "s[tid]: one thread per bank → 1 pass", 12, 18, bad ? C.bad : C.good, mono(w), "left", "600");
    caption(ctx, w, h, "threads hitting the same bank are serialized; padding the array (+1) breaks the pattern", C.warn);
    return;
  }
  const T = 16, M = 64, tw = (w - 24) / T, mw = (w - 24) / M, stride = bad ? 4 : 1;
  const segs = new Set<number>();
  for (let i = 0; i < T; i++) segs.add(Math.floor((i * stride) / 16));
  for (let s = 0; s < 4; s++) {
    const used = segs.has(s);
    rr(ctx, 12 + s * 16 * mw, memY - 4, 16 * mw, 26, 4); ctx.strokeStyle = used ? (bad ? C.warn : C.good) : C.line; ctx.lineWidth = used ? 1.5 : 1; ctx.stroke();
    if (used && w >= 460) text(ctx, `segment ${s}`, 12 + s * 16 * mw + 8 * mw, memY + 32, bad ? C.warn : C.good, 9);
  }
  for (let a = 0; a < M; a++) {
    const hit = a % stride === 0 && a / stride < T;
    rr(ctx, 12 + a * mw + 0.5, memY, mw - 1, 18, 1.5); ctx.fillStyle = hit ? C.accent : C.dim; ctx.globalAlpha = hit ? 0.8 : bad && segs.has(Math.floor(a / 16)) ? 0.3 : 0.1; ctx.fill(); ctx.globalAlpha = 1;
  }
  const k = ease(u, 0.05, 0.5);
  for (let i = 0; i < T; i++) {
    const x = 12 + i * tw + tw / 2, ax = 12 + i * stride * mw + mw / 2;
    rr(ctx, 12 + i * tw + 1, thrY, tw - 2, 16, 3); ctx.fillStyle = TCOL[i % 8]; ctx.globalAlpha = 0.7; ctx.fill(); ctx.globalAlpha = 1;
    ctx.strokeStyle = TCOL[i % 8]; ctx.globalAlpha = 0.5; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x, thrY + 16); ctx.lineTo(lerp(x, ax, k), lerp(thrY + 16, memY, k)); ctx.stroke(); ctx.globalAlpha = 1;
  }
  text(ctx, "16 neighbouring threads", 12, thrY - 10, C.muted, 9, "left");
  text(ctx, bad ? `a[tid * 4]: ${segs.size} memory transactions, ¾ of each wasted` : "a[tid]: 1 memory transaction", 12, 18, bad ? C.warn : C.good, mono(w), "left", "600");
  caption(ctx, w, h, "coalesced: neighbouring threads read neighbouring addresses, so one transaction serves them all", C.good);
};

/* ---------- streams and events ---------- */

const streams: Archetype = (ctx, w, h, now, p) => {
  const kind = p.kind ?? "stream";
  const t = (now / 7000) % 1, narrow = w < 460;
  const labelW = narrow ? 44 : 90, x0 = 12 + labelW, x1 = w - 14;
  const colors = [C.warn, C.good, C.accent2], names = ["H→D", "kernel", "D→H"];
  const seg = (start: number, len: number, kind2: number, units: number, y: number, rh: number) => {
    const u = (x1 - x0) / units, px = x0 + start * u, pw = len * u;
    const head = x0 + t * (x1 - x0) * 1.1;
    const fill = clamp01((head - px) / pw);
    rr(ctx, px + 1, y, pw - 2, rh, 4); ctx.fillStyle = colors[kind2]; ctx.globalAlpha = 0.14; ctx.fill();
    if (fill > 0) { rr(ctx, px + 1, y, (pw - 2) * fill, rh, 4); ctx.globalAlpha = 0.7; ctx.fill(); }
    ctx.globalAlpha = 1;
    if (pw > 38) text(ctx, names[kind2], px + pw / 2, y + rh / 2, fill > 0.5 ? C.ink : colors[kind2], 9, "center", "600");
  };
  const rowLabel = (s: string, y: number, col = C.muted) => text(ctx, s, 12, y, col, 9, "left");
  const head = Math.min(x1, x0 + t * (x1 - x0) * 1.1);

  if (kind === "event") {
    const y = h * 0.4, rh = 26;
    rowLabel("stream", y + rh / 2);
    [[0, 1.4, 0], [1.4, 3.2, 1], [4.6, 1.4, 2]].forEach(([s, l, k2]) => seg(s, l, k2, 6, y, rh));
    const u = (x1 - x0) / 6;
    [["start", 1.4], ["stop", 4.6]].forEach(([nm, at]) => {
      const fx = x0 + (at as number) * u, on = head >= fx;
      ctx.strokeStyle = on ? C.accent : C.dim; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(fx, y - 22); ctx.lineTo(fx, y + rh + 4); ctx.stroke();
      ctx.fillStyle = on ? C.accent : C.dim; ctx.beginPath(); ctx.moveTo(fx, y - 22); ctx.lineTo(fx + 12, y - 17); ctx.lineTo(fx, y - 12); ctx.fill();
      text(ctx, `cudaEventRecord(${nm})`, fx, y - 32, on ? C.accent : C.dim, 9);
    });
    if (head >= x0 + 4.6 * u) text(ctx, "cudaEventElapsedTime → 1.8 ms (kernel only)", w / 2, y + rh + 30, C.good, mono(w), "center", "600");
    caption(ctx, w, h, "events are timestamps recorded on the GPU itself — accurate kernel timing", C.good);
    return;
  }
  const rh = Math.max(16, Math.min(30, (h - 150) / 6)), units = 9;
  // default stream: serial
  const yA = 48;
  rowLabel(narrow ? "1 strm" : "default stream", yA + rh / 2, C.warn);
  for (let c = 0; c < 3; c++) for (let k2 = 0; k2 < 3; k2++) seg(c * 3 + k2, 1, k2, units, yA, rh);
  // three streams, overlapped
  const yB = yA + rh + 30;
  for (let s = 0; s < 3; s++) {
    rowLabel(narrow ? `s${s}` : `stream ${s}`, yB + s * (rh + 6) + rh / 2, C.good);
    for (let k2 = 0; k2 < 3; k2++) seg(s + k2, 1, k2, units, yB + s * (rh + 6), rh);
  }
  const lastY = yB + 3 * (rh + 6);
  if (kind === "sync") {
    const yH = lastY + 8, u = (x1 - x0) / units, endX = x0 + 5 * u;
    rowLabel("host", yH + rh / 2, C.accent);
    rr(ctx, x0, yH, u * 0.6, rh, 4); ctx.fillStyle = C.accent; ctx.globalAlpha = 0.6; ctx.fill(); ctx.globalAlpha = 1;
    const waitEnd = Math.min(head, endX);
    if (head > x0 + u * 0.6) { rr(ctx, x0 + u * 0.6, yH, waitEnd - x0 - u * 0.6, rh, 4); ctx.fillStyle = C.bad; ctx.globalAlpha = 0.4; ctx.fill(); ctx.globalAlpha = 1; }
    if (head > endX) { rr(ctx, endX, yH, head - endX, rh, 4); ctx.fillStyle = C.accent; ctx.globalAlpha = 0.6; ctx.fill(); ctx.globalAlpha = 1; }
    text(ctx, head < endX ? "cudaDeviceSynchronize(): host waits" : "all streams done → host continues", w / 2, yH + rh + 16, head < endX ? C.bad : C.good, 10, "center", "600");
  } else {
    const u = (x1 - x0) / units;
    ctx.strokeStyle = C.good; ctx.setLineDash([3, 3]); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x0 + 5 * u, yB - 6); ctx.lineTo(x0 + 5 * u, lastY); ctx.stroke(); ctx.setLineDash([]);
    if (w >= 400) text(ctx, "done ~45% sooner", x0 + 5 * u + 6, yB - 12, C.good, 9, "left", "600");
  }
  // playhead
  ctx.strokeStyle = C.text; ctx.globalAlpha = 0.35; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(head, yA - 6); ctx.lineTo(head, lastY + (kind === "sync" ? rh + 10 : 0)); ctx.stroke(); ctx.globalAlpha = 1;
  const top: Record<string, string> = {
    stream: "cudaStreamCreate(&s[i]); kernel<<<g, b, 0, s[i]>>>(…)",
    async: "cudaMemcpyAsync(d, h, n, HostToDevice, s[i])",
    sync: "launches return immediately; the host must sync to see results",
  };
  text(ctx, top[kind] ?? top.stream, 12, 18, C.accent, mono(w) - 1, "left", "600");
  const caps: Record<string, string> = {
    stream: "separate streams let copies of one chunk overlap with compute on another",
    async: "async copies (from pinned memory) return at once, so transfers overlap kernels",
    sync: "cudaDeviceSynchronize blocks the host until every stream has finished",
  };
  caption(ctx, w, h, caps[kind] ?? caps.stream, C.good);
};

/* ---------- devices, properties, errors, function qualifiers ---------- */

const gpuDevices: Archetype = (ctx, w, h, now, p) => {
  const kind = p.kind ?? "visible";
  const t = (now / 6000) % 1, narrow = w < 460;
  if (kind === "visible") {
    const N = 4, gap = 10, top = 56, cw = (w - 24 - gap * (N - 1)) / N, ch = Math.min(90, h - top - 70);
    const vis = [1, 3], on = t > 0.2;
    for (let g = 0; g < N; g++) {
      const x = 12 + g * (cw + gap), v = vis.indexOf(g), shown = !on || v >= 0;
      ctx.globalAlpha = shown ? 1 : 0.35;
      panel(ctx, x, top, cw, ch, C.good, `GPU ${g}`, on && v >= 0);
      ctx.globalAlpha = 1;
      if (on) text(ctx, v >= 0 ? `→ device ${v}` : "hidden", x + cw / 2, top + ch / 2 + 4, v >= 0 ? C.good : C.dim, narrow ? 9 : 11, "center", "600");
    }
    text(ctx, on ? "$ CUDA_VISIBLE_DEVICES=1,3 ./app" : "$ ./app   (all 4 GPUs visible)", 12, 18, C.accent, mono(w), "left", "600");
    caption(ctx, w, h, "the program only sees the listed GPUs, renumbered from 0 — how jobs share a node", C.good);
    return;
  }
  if (kind === "props") {
    const props = [["name", "NVIDIA A100"], ["multiProcessorCount", "108"], ["warpSize", "32"], ["maxThreadsPerBlock", "1024"], ["sharedMemPerBlock", "48 KB"], ["totalGlobalMem", "40 GB"]];
    const cardW = narrow ? 0 : Math.min(150, w * 0.26), x = narrow ? 12 : 24 + cardW + 12;
    if (!narrow) {
      panel(ctx, 12, 40, cardW, h - 100, C.good, "GPU 0", true);
      for (let i = 0; i < 12; i++) { rr(ctx, 22 + (i % 4) * ((cardW - 20) / 4), 62 + Math.floor(i / 4) * 22, (cardW - 20) / 4 - 4, 16, 3); ctx.fillStyle = C.good; ctx.globalAlpha = 0.25; ctx.fill(); ctx.globalAlpha = 1; }
    }
    const n = Math.min(props.length, Math.floor(t * 9));
    for (let i = 0; i < n; i++) {
      text(ctx, `.${props[i][0]}`, x, 54 + i * 24, C.muted, narrow ? 9 : 10, "left");
      text(ctx, props[i][1], w - 16, 54 + i * 24, C.accent, narrow ? 10 : 11, "right", "600");
    }
    text(ctx, "cudaDeviceProp p; cudaGetDeviceProperties(&p, 0);", 12, 18, C.accent, mono(w) - 1, "left", "600");
    caption(ctx, w, h, "query the hardware at runtime instead of hard-coding limits like block size", C.good);
    return;
  }
  if (kind === "error") {
    const lines: [string, string, number][] = [
      ["k<<<1, 2048>>>(a);   // 2048 > 1024 threads/block", C.accent, 0.05],
      ["launch fails silently — the program keeps going", C.muted, 0.25],
      ["cudaGetLastError() → cudaErrorInvalidConfiguration", C.bad, 0.45],
      ["CUDA_CHECK: main.cu:42 invalid configuration argument", C.warn, 0.65],
    ];
    lines.forEach(([s, col, at], i) => { if (t > at) text(ctx, s, 14, 46 + i * 30, col, narrow ? 9 : 11, "left", "600"); });
    const gx = w - (narrow ? 56 : 86), gy = h - 110;
    panel(ctx, gx, gy, narrow ? 44 : 70, 46, t > 0.25 ? C.bad : C.good, "GPU", true);
    if (t > 0.25) text(ctx, "✗", gx + (narrow ? 22 : 35), gy + 28, C.bad, 18, "center", "700");
    caption(ctx, w, h, "kernel launches don't throw: check cudaGetLastError (wrap calls in a CUDA_CHECK macro)", C.warn);
    return;
  }
  // fn: __device__ vs __host__ __device__
  const cpuX = 12, gpuX = w - 12 - (narrow ? 70 : 110), colW = narrow ? 70 : 110, top = 44, colH = h - top - 60;
  panel(ctx, cpuX, top, colW, colH, C.accent, "CPU code", true);
  panel(ctx, gpuX, top, colW, colH, C.good, "GPU kernel", true);
  const fx = cpuX + colW + 14, fw = gpuX - 14 - fx;
  const f1y = top + colH * 0.25, f2y = top + colH * 0.68;
  box(ctx, fx, f1y - 16, fw, 32, C.good, narrow ? "__device__" : "__device__ float sq(x)");
  box(ctx, fx, f2y - 16, fw, 32, C.warn, narrow ? "__host__ __device__" : "__host__ __device__ clamp(x)");
  const k = (now / 1200) % 1;
  box(ctx, lerp(gpuX, fx + fw, k) - 7, f1y - 30, 14, 12, C.good, "", 6);
  box(ctx, lerp(gpuX, fx + fw, k) - 7, f2y - 30, 14, 12, C.good, "", 6);
  box(ctx, lerp(cpuX + colW, fx, k) - 7, f2y + 18, 14, 12, C.accent, "", 6);
  text(ctx, "✗", (cpuX + colW + fx) / 2, f1y, C.bad, 14, "center", "700");
  caption(ctx, w, h, "__device__ is callable only from GPU code; __host__ __device__ compiles for both", C.good);
};

export const cudaArchetypes: Record<string, Archetype> = { cudaGrid, smOccupancy, warpLanes, gpuMemory, memAccess, streams, gpuDevices };
