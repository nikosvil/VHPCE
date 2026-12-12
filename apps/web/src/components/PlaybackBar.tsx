"use client";

import { useSyncExternalStore, type ReactNode } from "react";
import type { CanvasLoop } from "../lib/useCanvasLoop";

const SPEEDS = [0.5, 1, 2];
const SERVER_SNAP = { playing: true, speed: 1, tick: 0 };

export default function PlaybackBar({ loop, tickLabel = "tick", children }: { loop: CanvasLoop; tickLabel?: string; children?: ReactNode }) {
  const s = useSyncExternalStore(loop.subscribe, loop.snapshot, () => SERVER_SNAP);
  return (
    <div className="playbar" role="group" aria-label="Animation controls">
      <button className="pb-btn" onClick={() => loop.step(-1)} aria-label="Step back" title="Step back">◀◀</button>
      <button className="pb-btn primary" onClick={() => loop.toggle()} aria-label={s.playing ? "Pause" : "Play"} title={s.playing ? "Pause" : "Play"}>
        {s.playing ? "❚❚ Pause" : "▶ Play"}
      </button>
      <button className="pb-btn" onClick={() => loop.step(1)} aria-label="Step forward" title="Step forward">▶▶</button>
      <span className="pb-speed" aria-label="Speed">
        {SPEEDS.map((v) => (
          <button key={v} className={s.speed === v ? "on" : ""} onClick={() => loop.setSpeed(v)} aria-pressed={s.speed === v}>{v}×</button>
        ))}
      </span>
      {children}
      <span className="pb-tick" aria-live="off">{tickLabel} {s.tick}</span>
    </div>
  );
}
