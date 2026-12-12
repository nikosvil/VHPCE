"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import AnimatedCard from "./AnimatedCard";
import { archetypes } from "./reference/archetypes";
import { ENTRIES, TECHS, ESSENTIAL, type RefEntry, type Tech } from "./reference/entries";
import { toFortran } from "./reference/fortran";
import { GLOSSARY_KEYS } from "./glossary";
import Term from "./Term";
import Glossed from "./Glossed";
import PlaybackBar from "./PlaybackBar";
import { useCanvasLoop } from "../lib/useCanvasLoop";

/** Scenes that draw one lane per thread/rank: the most lanes each can show, and its default. */
// d3-based charts, loaded on the client only so they stay out of the first bundle
const LookupCharts = dynamic(() => import("./reference/LookupCharts"), { ssr: false, loading: () => <div className="card lookup lookup-loading" /> });

const LANE_MAX: Record<string, number> = { forkJoin: 8, worksharing: 6, reduction: 6, ranksMemory: 6, tasks: 4 };
const LANE_DEFAULT: Record<string, number> = { forkJoin: 6, worksharing: 4, reduction: 4, ranksMemory: 4, tasks: 3 };

type Filter = "All" | Tech;

const byId = (id: string) => ENTRIES.find((e) => e.id === id);

export default function Reference() {
  const [filter, setFilter] = useState<Filter>("All");
  const [q, setQ] = useState("");
  const [essentialsOnly, setEssentialsOnly] = useState(false);
  const [selId, setSelId] = useState<string>(ENTRIES[0].id);
  const [lang, setLang] = useState<"C" | "Fortran">("C");

  // Deep-link: /reference?id=<entryId>
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get("id");
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional URL sync on mount (SSR-safe)
    if (id && byId(id)) setSelId(id);
  }, []);

  const query = q.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      ENTRIES.filter((e) => filter === "All" || e.tech === filter)
        .filter((e) => !essentialsOnly || ESSENTIAL.has(e.id))
        .filter((e) => {
          if (!query) return true;
          return (`${e.name} ${e.summary} ${e.category} ${e.signature} ${e.note ?? ""}`).toLowerCase().includes(query);
        }),
    [filter, query, essentialsOnly],
  );

  // group filtered entries by category, preserving entry order
  const groups = useMemo(() => {
    const g: Record<string, RefEntry[]> = {};
    for (const e of filtered) (g[`${e.tech} · ${e.category}`] ||= []).push(e);
    return g;
  }, [filtered]);

  // Prefer the selected entry, but if a filter/search hid it, fall back to the first visible one.
  const sel = filtered.find((e) => e.id === selId) ?? filtered[0] ?? ENTRIES[0];
  // Jump to any entry (e.g. a cross-tech "related" link) by clearing filters first.
  const goTo = (id: string) => { setFilter("All"); setQ(""); setEssentialsOnly(false); setSelId(id); };
  const selRef = useRef(sel);
  useEffect(() => { selRef.current = sel; });

  // −/+ on the thread (or rank) count, for scenes that draw one lane per thread
  const maxLanes = LANE_MAX[sel.visual.archetype];
  const [laneOverride, setLaneOverride] = useState<{ id: string; n: number } | null>(null);
  const lanesN = laneOverride?.id === sel.id ? laneOverride.n : Math.min(sel.visual.params?.threads ?? LANE_DEFAULT[sel.visual.archetype] ?? 4, maxLanes ?? 8);
  const stepLanes = (d: number) => setLaneOverride((prev) => {
    const base = prev?.id === sel.id ? prev.n : lanesN;
    return { id: sel.id, n: Math.max(2, Math.min(maxLanes ?? 8, base + d)) };
  });
  const lanesRef = useRef(lanesN);
  useEffect(() => { lanesRef.current = lanesN; });

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const loop = useCanvasLoop(canvasRef, (ctx, w, h, t) => {
    const e = selRef.current;
    archetypes[e.visual.archetype]?.(ctx, w, h, t, { ...e.visual.params, tech: e.tech, threads: lanesRef.current });
  });
  useEffect(() => { loop.redraw(); }, [sel, lanesN, loop]);

  // contextual glossary terms: glossary keys that appear in this entry's text
  const haystack = `${sel.name} ${sel.summary} ${sel.note ?? ""} ${sel.category}`.toLowerCase();
  const terms = GLOSSARY_KEYS.filter((k) => haystack.includes(k)).slice(0, 6);

  return (
    <main className="app">
      <header className="top">
        <div className="brand">
          <h1><span className="why">Command</span> Reference</h1>
          <div className="sub">{ENTRIES.length} OpenMP, MPI, OpenACC, CUDA, Slurm &amp; pthreads commands, visualized. Search, hover a term, or <Link href="/learn">start with the basics →</Link></div>
        </div>
      </header>

      <div className="ref-bar">
        <input className="ref-search" type="text" placeholder="Search directives… (e.g. scatter, reduction, barrier)"
          value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="seg">
          {(["All", ...TECHS] as Filter[]).map((t) => (
            <button key={t} className={filter === t ? "on" : ""} onClick={() => setFilter(t)}>{t}</button>
          ))}
        </div>
        <button
          className={"ref-essentials" + (essentialsOnly ? " on" : "")}
          title="Show only the must-know directives for newcomers"
          onClick={() => setEssentialsOnly((v) => !v)}
        >
          ★ Essentials
        </button>
      </div>
      {essentialsOnly && (
        <div className="ref-essentials-note">
          The {ESSENTIAL.size} directives a newcomer needs first. Found your footing? Turn <b>★ Essentials</b> off for the full library.
        </div>
      )}

      <AnimatedCard className="ref-grid">
        <aside className="card ref-list">
          {Object.keys(groups).length === 0 && <div className="pg-hint">No matches.</div>}
          {Object.entries(groups).map(([cat, items]) => (
            <div key={cat} className="ref-cat">
              <div className="ref-cat-h">{cat}</div>
              {items.map((e) => (
                <button key={e.id} className={"ref-item" + (e.id === sel.id ? " sel" : "")} onClick={() => setSelId(e.id)}>
                  <span className="ref-item-name">{ESSENTIAL.has(e.id) && <span className="ref-star" title="essential">★ </span>}{e.name}</span>
                  <span className={"ref-tech " + e.tech.toLowerCase()}>{e.tech}</span>
                </button>
              ))}
            </div>
          ))}
        </aside>

        <section className="card ref-detail">
          <div className="ref-detail-head">
            <h2 style={{ margin: 0, textTransform: "none", letterSpacing: 0, fontSize: 16, color: "var(--text)" }}>{sel.name}</h2>
            <span className={"ref-tech " + sel.tech.toLowerCase()}>{sel.tech}</span>
            <span className="ref-cat-tag">{sel.category}</span>
            <span className="view-toggle" style={{ marginLeft: "auto" }}>
              <button className={lang === "C" ? "on" : ""} onClick={() => setLang("C")}>C</button>
              <button className={lang === "Fortran" ? "on" : ""} onClick={() => setLang("Fortran")}>Fortran</button>
            </span>
          </div>
          <pre className="code ref-sig">{(lang === "Fortran" ? (sel.signatureF ?? toFortran(sel.signature, sel.tech)) : sel.signature).split("\n").map((ln, i) => <div className="ln" key={i}>{ln || " "}</div>)}</pre>
          <p className="ref-summary"><Glossed>{sel.summary}</Glossed></p>
          <div className="ref-canvas"><canvas className="viz" ref={canvasRef} /></div>
          <PlaybackBar loop={loop}>
            {maxLanes && (
              <span className="pb-speed" aria-label={sel.tech === "MPI" ? "Ranks" : "Threads"}>
                <button onClick={() => stepLanes(-1)} disabled={lanesN <= 2} aria-label="Fewer">−</button>
                <span className="pb-count">{lanesN} {sel.tech === "MPI" ? "ranks" : "threads"}</span>
                <button onClick={() => stepLanes(1)} disabled={lanesN >= maxLanes} aria-label="More">+</button>
              </span>
            )}
          </PlaybackBar>
          {sel.note && (
            <div className="eb how" style={{ marginTop: 12 }}>
              <div className="t">Good to know</div>
              <div className="body"><Glossed>{sel.note}</Glossed></div>
            </div>
          )}
          <div className="ref-actions">
            {sel.exampleId && <Link className="learn-link" href={`/playground?ex=${sel.exampleId}`}>▶ Run it in the Playground</Link>}
          </div>
          {terms.length > 0 && (
            <div className="ref-terms">
              <span className="ref-terms-label">terms:</span>
              {terms.map((k) => <Term key={k} k={k} />)}
            </div>
          )}
          {sel.related && sel.related.length > 0 && (
            <div className="ref-related">
              <span className="ref-terms-label">related:</span>
              {sel.related.map((rid) => { const r = byId(rid); return r ? (
                <button key={rid} className="ref-chip" onClick={() => goTo(rid)}>{r.name}</button>
              ) : null; })}
            </div>
          )}
        </section>
      </AnimatedCard>

      <LookupCharts />

      <footer className="note">
        Conceptual animations to build intuition — every entry maps to a reusable visual <b>archetype</b>, so the
        library grows by adding data. Want the guided tour instead? See <Link href="/learn">Learn the Basics</Link>.
        Ready to measure? The <Link href="/">Flagship</Link> runs real OpenMP/MPI/GPU experiments.
      </footer>
    </main>
  );
}
