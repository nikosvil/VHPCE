"use client";

import { useRef, useState } from "react";

type Props = { src: string; title: string; poster?: string };

export default function ExplainerVideo({ src, title, poster }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  if (typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return poster ? <img src={poster} alt={title} style={{ width: "100%", borderRadius: 6 }} /> : null;
  }

  function toggle() {
    const v = videoRef.current;
    if (!v) return;
    if (playing) {
      v.pause();
      setPlaying(false);
    } else {
      v.play();
      setPlaying(true);
    }
  }

  function skip() {
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    v.currentTime = 0;
    setPlaying(false);
  }

  return (
    <div className="explainer-video">
      <video
        ref={videoRef}
        src={src}
        poster={poster}
        preload="none"
        playsInline
        onEnded={() => setPlaying(false)}
        style={{ display: playing ? "block" : "none", width: "100%", borderRadius: 6 }}
      />
      <div className="explainer-controls">
        <button className="pg-run" onClick={toggle}>
          {playing ? "⏸ Pause" : `▶ ${title}`}
        </button>
        {playing && (
          <button className="step-btn" onClick={skip} style={{ marginLeft: 8 }}>
            Skip ✕
          </button>
        )}
      </div>
    </div>
  );
}
