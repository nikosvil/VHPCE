"use client";

// The Intro hero: a small 24-core cluster in 3D. Cores the learner switches on glow while they do
// useful work and dim to orange while they wait; packets stream to a shared memory bar and turn red
// as it congests. Loaded lazily (Three.js is only fetched on /intro), paused off screen and in
// background tabs, and drawn as a single still frame under prefers-reduced-motion. The glow is
// additive halo sprites rather than a bloom pass: cheaper on phones and no extra render targets.
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";

const NODES = 4, PER = 6, CORES = NODES * PER, PACKETS = CORES * 2;
const NODE_X = [-4.2, -1.4, 1.4, 4.2];
const NODE_Y = 1.25, MEM_Y = -1.35;

const WORK = new THREE.Color("#4cc9f0");
const WORK2 = new THREE.Color("#3ddc97");
const WAIT = new THREE.Color("#ffb454").multiplyScalar(0.75);
const IDLE = new THREE.Color("#1b2636");
const PK_OK = new THREE.Color("#9be7ff");
const PK_JAM = new THREE.Color("#ff5d73");
const MEM_OK = new THREE.Color("#b388ff"), MEM_JAM = new THREE.Color("#ff5d73");

const frac = (v: number) => v - Math.floor(v);
const CORE_POS = Array.from({ length: CORES }, (_, i) => {
  const n = Math.floor(i / PER), k = i % PER;
  return new THREE.Vector3(NODE_X[n] + ((k % 3) - 1) * 0.62, NODE_Y + 0.42, (Math.floor(k / 3) - 0.5) * 0.62);
});
const HUB = NODE_X.map((nx) => new THREE.Vector3(nx, NODE_Y - 0.25, 0));

export default function ClusterHero({ cores, eff }: { cores: number; eff: number }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const state = useRef({ cores, eff, kick: () => {} });
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    state.current.cores = cores;
    state.current.eff = eff;
    state.current.kick();
  }, [cores, eff]);

  useEffect(() => {
    const host = hostRef.current;
    const st = state.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    } catch {
      queueMicrotask(() => setFailed(true));
      return;
    }
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
    renderer.setClearColor("#070a10", 1);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    const canvas = renderer.domElement;
    // absolutely positioned so the canvas can never push its own container taller (resize feedback)
    canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    host.appendChild(canvas);

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog("#070a10", 14, 26);
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    const disposables: { dispose(): void }[] = [];
    const keep = <T extends { dispose(): void }>(o: T) => { disposables.push(o); return o; };

    // floor grid for depth
    const grid = new THREE.GridHelper(26, 26, 0x16233a, 0x0e1726);
    grid.position.y = -1.85;
    keep(grid.geometry); keep(grid.material as THREE.Material);
    scene.add(grid);

    // nodes: dark shells with lit edges
    const shellGeo = keep(new THREE.BoxGeometry(2.3, 0.5, 1.6));
    const edgeGeo = keep(new THREE.EdgesGeometry(shellGeo));
    const shellMat = keep(new THREE.MeshBasicMaterial({ color: "#0b121d", transparent: true, opacity: 0.92 }));
    const edgeMats: THREE.LineBasicMaterial[] = [];
    NODE_X.forEach((nx) => {
      const shell = new THREE.Mesh(shellGeo, shellMat);
      shell.position.set(nx, NODE_Y, 0);
      const em = keep(new THREE.LineBasicMaterial({ color: "#2c3a50", toneMapped: false }));
      edgeMats.push(em);
      const edges = new THREE.LineSegments(edgeGeo, em);
      edges.position.copy(shell.position);
      scene.add(shell, edges);
    });

    // cores
    const coreGeo = keep(new THREE.BoxGeometry(0.44, 0.3, 0.44));
    const coreMat = keep(new THREE.MeshBasicMaterial({ toneMapped: false }));
    const coreMesh = new THREE.InstancedMesh(coreGeo, coreMat, CORES);
    const m4 = new THREE.Matrix4();
    const coreCol = Array.from({ length: CORES }, () => IDLE.clone());
    for (let i = 0; i < CORES; i++) { m4.setPosition(CORE_POS[i]); coreMesh.setMatrixAt(i, m4); coreMesh.setColorAt(i, IDLE); }
    scene.add(coreMesh);

    // shared memory bar + the four links down to it
    const memGeo = keep(new THREE.BoxGeometry(11.4, 0.36, 1.0));
    const memMat = keep(new THREE.MeshBasicMaterial({ color: "#0d1220" }));
    const mem = new THREE.Mesh(memGeo, memMat);
    mem.position.y = MEM_Y;
    const memEdgeMat = keep(new THREE.LineBasicMaterial({ color: "#b388ff", toneMapped: false }));
    const memEdges = new THREE.LineSegments(keep(new THREE.EdgesGeometry(memGeo)), memEdgeMat);
    memEdges.position.y = MEM_Y;
    scene.add(mem, memEdges);
    const linkMat = keep(new THREE.LineBasicMaterial({ color: "#1d2a40" }));
    const linkGeo = keep(new THREE.BufferGeometry().setFromPoints(
      NODE_X.flatMap((nx) => [new THREE.Vector3(nx, NODE_Y - 0.25, 0), new THREE.Vector3(nx, MEM_Y + 0.18, 0)]),
    ));
    scene.add(new THREE.LineSegments(linkGeo, linkMat));

    // packets: two per core, each cycling core → memory → core
    const pkGeo = keep(new THREE.SphereGeometry(0.075, 10, 8));
    const pkMat = keep(new THREE.MeshBasicMaterial({ toneMapped: false }));
    const pkMesh = new THREE.InstancedMesh(pkGeo, pkMat, PACKETS);
    const pkU = Array.from({ length: PACKETS }, (_, k) => frac(k * 0.618 + (k % 2) * 0.5));
    const pkJit = Array.from({ length: PACKETS }, (_, k) => ((k * 37) % 11) / 11 - 0.5);
    for (let k = 0; k < PACKETS; k++) pkMesh.setColorAt(k, PK_OK);
    scene.add(pkMesh);

    // glow: soft additive halos behind working cores and around packets
    const gc = document.createElement("canvas");
    gc.width = gc.height = 64;
    const g2 = gc.getContext("2d")!;
    const grad = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, "rgba(255,255,255,1)"); grad.addColorStop(0.25, "rgba(255,255,255,.45)"); grad.addColorStop(1, "rgba(255,255,255,0)");
    g2.fillStyle = grad; g2.fillRect(0, 0, 64, 64);
    const glowTex = keep(new THREE.CanvasTexture(gc));
    const halo = (count: number, size: number) => {
      const geo = keep(new THREE.BufferGeometry());
      geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
      geo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
      const mat = keep(new THREE.PointsMaterial({ size, map: glowTex, vertexColors: true, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending }));
      const pts = new THREE.Points(geo, mat);
      pts.frustumCulled = false;
      pts.renderOrder = 10; // over the shells, so the glow spills onto them like light would
      scene.add(pts);
      return { pos: geo.attributes.position as THREE.BufferAttribute, col: geo.attributes.color as THREE.BufferAttribute };
    };
    const coreGlow = halo(CORES, 2.4);
    CORE_POS.forEach((p, i) => coreGlow.pos.setXYZ(i, p.x, p.y + 0.05, p.z));
    const pkGlow = halo(PACKETS, 0.9);

    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const onMove = (e: PointerEvent) => {
      const r = host.getBoundingClientRect();
      pointer.tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
      pointer.ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
    };
    host.addEventListener("pointermove", onMove);

    let w = 0, h = 0;
    const resize = () => {
      const r = host.getBoundingClientRect();
      if (r.width < 1 || r.height < 1 || (Math.abs(r.width - w) < 0.5 && Math.abs(r.height - h) < 0.5)) return;
      w = r.width; h = r.height;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      render(0, true);
    };

    // keep the whole cluster in frame on narrow screens
    const camDist = () => {
      const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      return Math.max(8.8, 6.2 / (half * camera.aspect));
    };

    let t = 0, last = 0, raf = 0, visible = true;
    const pos = new THREE.Vector3(), tmpC = new THREE.Color();
    function render(dt: number, still = false) {
      const { cores: n, eff: e } = st;
      const sec = t / 1000;
      // camera: slow sway + pointer parallax
      pointer.x += (pointer.tx - pointer.x) * Math.min(1, dt / 300);
      pointer.y += (pointer.ty - pointer.y) * Math.min(1, dt / 300);
      const d = camDist();
      camera.position.set(Math.sin(sec * 0.12) * 1.4 + pointer.x * 1.1, 2.7 - pointer.y * 0.6, d);
      // farther camera on narrow views sees more floor; aim lower to keep the cluster centred
      camera.lookAt(0, camera.aspect < 1.8 ? -0.5 : 0.2, 0);

      // cores: working (bright) for an `eff` share of the time, otherwise waiting (orange)
      const blend = still ? 1 : Math.min(1, dt / 90);
      for (let i = 0; i < CORES; i++) {
        let target = IDLE;
        if (i < n) {
          const working = frac(sec * 0.55 + i * 0.618) < e;
          target = working ? (i % 2 ? WORK2 : WORK) : WAIT;
        }
        coreCol[i].lerp(target, blend);
        coreMesh.setColorAt(i, coreCol[i]);
        tmpC.copy(coreCol[i]).multiplyScalar(i < n ? 0.5 : 0);
        coreGlow.col.setXYZ(i, tmpC.r, tmpC.g, tmpC.b);
      }
      coreMesh.instanceColor!.needsUpdate = true;
      coreGlow.col.needsUpdate = true;
      NODE_X.forEach((_, k) => edgeMats[k].color.set(n > k * PER ? "#4cc9f0" : "#2c3a50"));

      // packets: slower and redder near memory as it congests
      const jam = n <= 1 ? 0 : 1 - e;
      const speed = 0.32 * (0.35 + 0.65 * e);
      let shown = 0;
      for (let k = 0; k < PACKETS; k++) {
        const core = k % CORES;
        if (core >= n) { m4.makeScale(0, 0, 0); pkMesh.setMatrixAt(k, m4); pkGlow.col.setXYZ(k, 0, 0, 0); continue; }
        if (!still) pkU[k] = frac(pkU[k] + (dt / 1000) * speed);
        const u = pkU[k], down = u < 0.5, s = down ? u * 2 : (1 - u) * 2; // 0 at core, 1 at memory
        const node = Math.floor(core / PER), nx = NODE_X[node];
        if (s < 0.25) pos.lerpVectors(CORE_POS[core], HUB[node], s / 0.25);
        else pos.set(nx + pkJit[k] * 0.5 * (s - 0.25), THREE.MathUtils.lerp(NODE_Y - 0.25, MEM_Y + 0.25, (s - 0.25) / 0.75), pkJit[k] * 0.3);
        m4.makeTranslation(pos.x, pos.y, pos.z);
        pkMesh.setMatrixAt(k, m4);
        tmpC.copy(PK_OK).lerp(PK_JAM, jam * s * s);
        pkMesh.setColorAt(k, tmpC);
        pkGlow.pos.setXYZ(k, pos.x, pos.y, pos.z);
        pkGlow.col.setXYZ(k, tmpC.r * 0.7, tmpC.g * 0.7, tmpC.b * 0.7);
        shown++;
      }
      pkMesh.instanceMatrix.needsUpdate = true;
      pkMesh.instanceColor!.needsUpdate = true;
      pkGlow.pos.needsUpdate = true; pkGlow.col.needsUpdate = true;
      memEdgeMat.color.copy(MEM_OK).lerp(MEM_JAM, jam).multiplyScalar(1 + 0.6 * jam * (shown / PACKETS) * (0.75 + 0.25 * Math.sin(sec * 5)));

      renderer.render(scene, camera);
    }

    const frame = (now: number) => {
      const dt = last ? Math.min(now - last, 100) : 16;
      last = now; t += dt;
      render(dt);
      raf = requestAnimationFrame(frame);
    };
    const start = () => { if (!raf && !reduced && visible && !document.hidden) { last = 0; raf = requestAnimationFrame(frame); } };
    const stop = () => { if (raf) cancelAnimationFrame(raf); raf = 0; };
    st.kick = () => { if (!raf) render(0, true); };

    const ro = new ResizeObserver(resize);
    ro.observe(host);
    const io = new IntersectionObserver(([en]) => { visible = en.isIntersecting; if (visible) start(); else stop(); });
    io.observe(host);
    const onVis = () => { if (document.hidden) stop(); else start(); };
    document.addEventListener("visibilitychange", onVis);
    const onLost = (ev: Event) => { ev.preventDefault(); stop(); setFailed(true); };
    canvas.addEventListener("webglcontextlost", onLost);

    resize();
    start();

    return () => {
      stop();
      st.kick = () => {};
      ro.disconnect(); io.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      host.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("webglcontextlost", onLost);
      coreMesh.dispose(); pkMesh.dispose();
      disposables.forEach((o) => o.dispose());
      renderer.dispose();
      canvas.remove();
    };
  }, []);

  const label = `${cores} of 24 cores switched on, busy about ${Math.round(eff * 100)}% of the time; the rest of the time they wait on shared memory and each other.`;
  return (
    <div className="hero3d" ref={hostRef} role="img" aria-label={label}>
      {failed && <div className="hero3d-fallback">3D view unavailable on this device. The numbers on the left still follow the slider.</div>}
      <div className="hero3d-legend" aria-hidden="true">
        <span><i className="k-work" />working</span>
        <span><i className="k-wait" />waiting</span>
        <span><i className="k-pk" />memory traffic</span>
        <span><i className="k-mem" />shared memory</span>
      </div>
    </div>
  );
}
