"use client";

import { useRef } from "react";
import PlaybackBar from "../PlaybackBar";
import { useCanvasLoop } from "../../lib/useCanvasLoop";
import { START_SCENES } from "./scenes";

/** The offline model animation for one /start step. Reports phase changes so the page can
 *  highlight the source lines being "executed"; shows the matching line and caption below. */
export default function StepModel({ sceneId, phase, onPhase, activeLine }: {
  sceneId: string;
  phase: string;
  onPhase: (p: string) => void;
  activeLine?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const scene = START_SCENES[sceneId];
  const last = useRef("");
  const loop = useCanvasLoop(canvasRef, (ctx, w, h, t) => {
    const p = scene?.draw(ctx, w, h, t) ?? "";
    if (p !== last.current) { last.current = p; onPhase(p); }
  });
  const cap = scene?.phases[phase]?.caption;
  return (
    <div className="fr-model">
      <div className="fr-model-head">
        <span className="fr-model-tag">Model</span>
        <span>What the program does, step by step (no gateway needed)</span>
      </div>
      <div className="screen fr-canvas"><canvas className="viz" ref={canvasRef} aria-label={cap ?? "Animation of the step"} role="img" /></div>
      <PlaybackBar loop={loop} />
      <div className="fr-model-cap">
        {activeLine && <code className="fr-model-line">▸ {activeLine.trim()}</code>}
        <span>{cap}</span>
      </div>
    </div>
  );
}
