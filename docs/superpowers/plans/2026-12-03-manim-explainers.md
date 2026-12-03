# Manim Explainer Videos Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Produce four pre-rendered Manim MP4 clips (false sharing, FFT butterfly, reduction tree, warp divergence), integrate them into the platform via an `ExplainerVideo` React component, and wire each clip into its corresponding page/experiment.

**Architecture:** A `tools/manim/` directory holds Python scenes and a `Makefile`; rendered MP4s and poster PNGs land in `apps/web/public/animations/` and are committed to the repo. A thin `ExplainerVideo.tsx` component wraps a `<video>` with play/pause, a poster image, a skip button, and a `prefers-reduced-motion` guard that shows a static frame instead of video. Each clip is behind a "Watch explainer ▶" button — never autoplay.

**Tech Stack:** Manim Community Edition (Python 3.12 venv), FFmpeg, Cairo, `make`, React 19 / Next.js 16.

**Spec:** `docs/superpowers/specs/2026-12-03-gsap-manim-visualizations-design.md`

## Global Constraints

- **Python 3.12 required** — Manim CE does not yet support Python 3.14; use a venv: `py -3.12 -m venv tools/manim/.venv` (requires Python 3.12 installed separately via pyenv-win, the Python installer, or `winget install Python.Python.3.12`)
- **System deps on Windows:** FFmpeg (`winget install FFmpeg.FFmpeg`) and MiKTeX for LaTeX labels (`winget install MiKTeX.MiKTeX`); Cairo comes bundled with Manim on Windows via `pip install manim`
- **Colour palette:** background `#04121a`, accent `#4cc9f0`, accent2 `#b388ff`, good `#3ddc97`, warn `#ffb454`, bad `#ff5d73`, muted `#8a9bb4` — exact hex values, used as Manim `ManimColor` or `color=` arguments
- **Output quality:** `-qm` (medium, 720p 30 fps) for committed clips; re-render at `-qh` later if needed
- **Clip length:** 15–30 s per clip; keep tight — no padding scenes
- **Committed files:** MP4s and poster PNGs go in `apps/web/public/animations/`; they are committed (each clip ~1–3 MB)
- **`ExplainerVideo` never autoplays** — user triggers play via button
- **`prefers-reduced-motion`:** when set, `ExplainerVideo` shows only the poster image and hides the video element

## Review Focus

1. **Python 3.12 venv not activated** — `make all` without the correct venv active silently uses system Python 3.14 and fails; `Makefile` must source `.venv/Scripts/activate` on Windows (or use `.venv/Scripts/python -m manim ...` directly)
2. **FFmpeg not on PATH** — Manim calls FFmpeg internally; if it's not found, the render aborts after scene construction; verify with `ffmpeg -version` before the first `make`
3. **ManimColor hex parsing** — Manim's `ManimColor` accepts `"#RRGGBB"` strings; passing a CSS `var()` token silently falls back to white; always pass hex literals from the palette above
4. **`<video>` poster not loading** — poster path must be relative to `public/` root (e.g. `/animations/false-sharing.png`); a wrong path shows a blank first frame
5. **`ExplainerVideo` in a server component** — the component uses `useState`/`useRef` and must be `"use client"`; importing it into a page that hasn't opted in will error at build time

---

### Task 1: Python setup + `tools/manim/` scaffold + `ExplainerVideo` component

**Files:**
- Create: `tools/manim/Makefile`
- Create: `tools/manim/style.py` — shared palette and helpers
- Create: `tools/manim/README.md` — setup instructions
- Create: `apps/web/src/components/ExplainerVideo.tsx`
- Create: `apps/web/public/animations/.gitkeep`

**Interfaces:**
- Produces:
  - `PALETTE` dict in `style.py` — imported by all scene files
  - `<ExplainerVideo src title poster? />` — React component; `src` is a path relative to `/public` (e.g. `"/animations/false-sharing.mp4"`); `poster` is optional poster image path; `title` is the button label

- [ ] **Step 1: Confirm Python 3.12 is available**

```powershell
py -3.12 --version
```
Expected: `Python 3.12.x`. If not found, install via `winget install Python.Python.3.12` and restart the terminal.

- [ ] **Step 2: Create the venv and install Manim**

```powershell
cd tools/manim
py -3.12 -m venv .venv
.venv\Scripts\pip install manim
```

- [ ] **Step 3: Verify Manim installation**

```powershell
.venv\Scripts\python -c "import manim; print(manim.__version__)"
```
Expected: a version string (e.g. `0.18.x`). Also verify FFmpeg:
```powershell
ffmpeg -version
```

- [ ] **Step 4: Write `tools/manim/style.py`**

```python
from manim import ManimColor

BG      = ManimColor("#04121a")
ACCENT  = ManimColor("#4cc9f0")
ACCENT2 = ManimColor("#b388ff")
GOOD    = ManimColor("#3ddc97")
WARN    = ManimColor("#ffb454")
BAD     = ManimColor("#ff5d73")
MUTED   = ManimColor("#8a9bb4")

# All scenes: config.background_color = BG
```

- [ ] **Step 5: Write `tools/manim/Makefile`**

> **Windows note:** run `make` from **Git Bash**, not PowerShell — `cp` and Unix paths require a POSIX shell. Git Bash ships with Windows Git and has `make` available after `winget install GnuWin32.Make` or via MSYS2.

```makefile
PYTHON  = .venv/Scripts/python
MANIM   = $(PYTHON) -m manim
OUT     = ../../apps/web/public/animations
QUALITY = -qm

all: false-sharing fft-butterfly reduction-tree warp-divergence

false-sharing:
	$(MANIM) $(QUALITY) false_sharing.py FalseSharing
	cp media/videos/false_sharing/720p30/FalseSharing.mp4 $(OUT)/false-sharing.mp4

fft-butterfly:
	$(MANIM) $(QUALITY) fft_butterfly.py FFTButterfly
	cp media/videos/fft_butterfly/720p30/FFTButterfly.mp4 $(OUT)/fft-butterfly.mp4

reduction-tree:
	$(MANIM) $(QUALITY) reduction_tree.py ReductionTree
	cp media/videos/reduction_tree/720p30/ReductionTree.mp4 $(OUT)/reduction-tree.mp4

warp-divergence:
	$(MANIM) $(QUALITY) warp_divergence.py WarpDivergence
	cp media/videos/warp_divergence/720p30/WarpDivergence.mp4 $(OUT)/warp-divergence.mp4
```

- [ ] **Step 5b: Write `tools/manim/README.md`**

Document: Python 3.12 venv setup, `winget` commands for FFmpeg + MiKTeX + make, `make all` usage, how to add a new scene (copy a scene file, add a Makefile target, export the poster). Two paragraphs max.

- [ ] **Step 6: Write `apps/web/src/components/ExplainerVideo.tsx`**

`"use client"` component. Props: `src: string`, `title: string`, `poster?: string`.

Internal state: `playing: boolean`. Refs: `videoRef`.

Render:
- When `prefers-reduced-motion` is detected via `window.matchMedia("(prefers-reduced-motion: reduce)").matches`, render only `<img src={poster} alt={title} />` and return early.
- Otherwise: a container div with a `<video ref={videoRef} src={src} poster={poster} preload="none" playsInline />` and two buttons: "Watch explainer ▶" (toggles play/pause, updates `playing`) and "Skip ✕" (sets `playing=false`, resets `videoRef.current.currentTime=0`).
- When `playing` is false, the video element is visually hidden (`display:none` or `height:0`) so it doesn't take up space.

- [ ] **Step 7: Add `.gitkeep` and ensure `public/animations/` is not gitignored**

```powershell
New-Item -ItemType File apps/web/public/animations/.gitkeep -Force
```

Verify `.gitignore` does not exclude `public/animations/`.

- [ ] **Step 8: Commit scaffold**

```
git add tools/manim/ apps/web/src/components/ExplainerVideo.tsx apps/web/public/animations/.gitkeep
git commit -m "feat: Manim toolchain scaffold, ExplainerVideo component"
```

---

### Task 2: False sharing clip + Flagship integration

**Files:**
- Create: `tools/manim/false_sharing.py`
- Create: `apps/web/public/animations/false-sharing.mp4` (rendered output)
- Create: `apps/web/public/animations/false-sharing.png` (poster)
- Modify: `apps/web/src/components/Flagship.tsx`

**Interfaces:**
- Consumes: `style.py` palette
- Consumes: `<ExplainerVideo>` from Task 1

- [ ] **Step 1: Write `tools/manim/false_sharing.py`**

Scene `FalseSharing` (~20 s). Narrative:
1. Show two CPU boxes (Thread A, Thread B) with L1 cache rectangles below each.
2. A cache line bar (64 bytes wide) appears spanning both caches, with two labelled variables (`x` and `y`) side by side inside it. Label: "Same 64-byte cache line".
3. Thread A writes `x` → line turns `WARN` → animates bouncing from A's cache to B's cache (B invalidates its copy). Text: "Line transferred".
4. Thread B writes `y` → line turns `BAD` → bounces back to A. Text: "Invalidated again".
5. Counter in corner ticks up each bounce (reaches ~6).
6. Scene fades; new scene: variables padded to separate lines (each in its own cache line, different colours). Thread A writes → stays in A's cache. Thread B writes → stays in B's cache. Counter stays at 0. Text: "Padding eliminates sharing".

Use `ACCENT` for cache lines, `WARN`/`BAD` for invalidations, `GOOD` for the fixed version.

- [ ] **Step 2: Render and verify**

```powershell
cd tools/manim
make false-sharing
```
Open `apps/web/public/animations/false-sharing.mp4` and confirm it plays correctly (~20 s).

- [ ] **Step 3: Export poster frame**

```powershell
.venv\Scripts\python -c "
import subprocess
subprocess.run(['ffmpeg','-i','../../apps/web/public/animations/false-sharing.mp4',
  '-vframes','1','-q:v','2','../../apps/web/public/animations/false-sharing.png'])
"
```

- [ ] **Step 4: Wire into Flagship**

In `Flagship.tsx`, find the false-sharing experiment section. Above the existing canvas/explanation, add:

```tsx
{exp === "falseSharing" && (
  <ExplainerVideo
    src="/animations/false-sharing.mp4"
    poster="/animations/false-sharing.png"
    title="How false sharing wastes cache bandwidth"
  />
)}
```

- [ ] **Step 5: Verify visually**

Navigate to Flagship → false sharing experiment. "Watch explainer ▶" button appears. Click it; video plays. "Skip ✕" resets. No video when `prefers-reduced-motion` is set.

- [ ] **Step 6: Typecheck + lint**

```powershell
pnpm --filter web typecheck; pnpm --filter web lint
```

- [ ] **Step 7: Commit**

```
git add tools/manim/false_sharing.py apps/web/public/animations/false-sharing.mp4 apps/web/public/animations/false-sharing.png apps/web/src/components/Flagship.tsx
git commit -m "feat: false sharing Manim explainer + Flagship integration"
```

---

### Task 3: FFT butterfly clip + FFTLab integration

**Files:**
- Create: `tools/manim/fft_butterfly.py`
- Create: `apps/web/public/animations/fft-butterfly.mp4`
- Create: `apps/web/public/animations/fft-butterfly.png`
- Modify: `apps/web/src/components/modules/FFTLab.tsx`

**Interfaces:**
- Consumes: `style.py` palette, `<ExplainerVideo>` from Task 1

- [ ] **Step 1: Write `tools/manim/fft_butterfly.py`**

Scene `FFTButterfly` (~25 s). Narrative:
1. 8 input samples on the left as labelled dots (`x[0]`–`x[7]`), `ACCENT` colour.
2. Stage 1: butterfly pairs connect with crossing lines. Highlight pairs simultaneously (`ACCENT2`). Labels `W⁰`, `W¹`… appear as small unit-circle icons beside each butterfly.
3. Stage 2: second round of butterfly pairs (wider spacing). Lines redraw.
4. Stage 3: final butterfly pairs → 8 frequency bins on the right (`X[0]`–`X[7]`), `GOOD` colour.
5. Final frame: highlight all 3 stages simultaneously to show the parallel structure. Text: "log₂(8) = 3 passes, all stages parallel".

Keep the diagram compact — no full math derivation. The goal is "this is why FFT is O(N log N) and parallelises well".

- [ ] **Step 2: Render and verify**

```powershell
cd tools/manim
make fft-butterfly
```

- [ ] **Step 3: Export poster frame**

Same `ffmpeg -vframes 1` pattern as Task 2 Step 3.

- [ ] **Step 4: Wire into FFTLab**

At the top of the FFTLab inner component (before the canvas section), add:

```tsx
<ExplainerVideo
  src="/animations/fft-butterfly.mp4"
  poster="/animations/fft-butterfly.png"
  title="How the FFT butterfly works"
/>
```

- [ ] **Step 5: Verify visually + typecheck + lint**

- [ ] **Step 6: Commit**

```
git add tools/manim/fft_butterfly.py apps/web/public/animations/fft-butterfly.* apps/web/src/components/modules/FFTLab.tsx
git commit -m "feat: FFT butterfly Manim explainer + FFTLab integration"
```

---

### Task 4: Reduction tree clip + FirstRun + Flagship integration

**Files:**
- Create: `tools/manim/reduction_tree.py`
- Create: `apps/web/public/animations/reduction-tree.mp4`
- Create: `apps/web/public/animations/reduction-tree.png`
- Modify: `apps/web/src/components/FirstRun.tsx`
- Modify: `apps/web/src/components/Flagship.tsx`

**Interfaces:**
- Consumes: `style.py` palette, `<ExplainerVideo>` from Task 1

- [ ] **Step 1: Write `tools/manim/reduction_tree.py`**

Scene `ReductionTree` (~20 s). Narrative:
1. **Left half — atomic counter:** 8 thread dots all point arrows toward one counter box. Arrows animate one at a time (serial). `BAD` queue flash on blocked threads. Wall-clock bar on left side ticks slowly.
2. **Right half — tree reduction:** same 8 thread dots. Step 1: 4 pairs combine simultaneously (`GOOD` arrows). Step 2: 2 pairs. Step 3: 1 pair → result. Wall-clock bar on right side is 3× shorter.
3. Final frame: side-by-side wall-time bars with labels "atomic: O(N)" vs "tree: O(log N)".

- [ ] **Step 2: Render and verify**

```powershell
cd tools/manim
make reduction-tree
```

- [ ] **Step 3: Export poster frame**

- [ ] **Step 4: Wire into FirstRun**

In FirstRun step 3 (reduction step, `exId === "reduction"`), above the code block:

```tsx
{s.exId === "reduction" && (
  <ExplainerVideo
    src="/animations/reduction-tree.mp4"
    poster="/animations/reduction-tree.png"
    title="Why tree reduction scales"
  />
)}
```

- [ ] **Step 5: Wire into Flagship reduction experiment**

Same pattern as Task 2 Step 4, for `exp === "reduction"` (or the relevant experiment ID in Flagship).

- [ ] **Step 6: Verify visually + typecheck + lint**

- [ ] **Step 7: Commit**

```
git add tools/manim/reduction_tree.py apps/web/public/animations/reduction-tree.* apps/web/src/components/FirstRun.tsx apps/web/src/components/Flagship.tsx
git commit -m "feat: reduction tree Manim explainer + FirstRun + Flagship integration"
```

---

### Task 5: Warp divergence clip + Flagship integration

**Files:**
- Create: `tools/manim/warp_divergence.py`
- Create: `apps/web/public/animations/warp-divergence.mp4`
- Create: `apps/web/public/animations/warp-divergence.png`
- Modify: `apps/web/src/components/Flagship.tsx`

**Interfaces:**
- Consumes: `style.py` palette, `<ExplainerVideo>` from Task 1

- [ ] **Step 1: Write `tools/manim/warp_divergence.py`**

Scene `WarpDivergence` (~20 s). Narrative:
1. 32 thread slots in a 4×8 grid, all `ACCENT` (lockstep). Label: "1 warp, 32 threads".
2. An `if (id % 2 == 0)` branch appears. Left 16 turn `GOOD` and execute; right 16 turn `MUTED` (stalled). Time bar Pass 1 ticks.
3. Left 16 go `MUTED`; right 16 turn `GOOD` and execute. Time bar Pass 2 ticks. Total = 2 passes.
4. Final frame: branch-free equivalent → all 32 execute together in 1 pass. `GOOD` throughout. Time bar 2× shorter.
5. Label: "Divergence doubles execution time".

- [ ] **Step 2: Render and verify**

```powershell
cd tools/manim
make warp-divergence
```

- [ ] **Step 3: Export poster frame**

- [ ] **Step 4: Wire into Flagship divergence experiment**

```tsx
{exp === "cudaDiverge" && (
  <ExplainerVideo
    src="/animations/warp-divergence.mp4"
    poster="/animations/warp-divergence.png"
    title="How warp divergence serializes GPU threads"
  />
)}
```

- [ ] **Step 5: Verify visually + typecheck + lint**

- [ ] **Step 6: Final `make all` to confirm all clips render cleanly**

```powershell
cd tools/manim
make all
```
Expected: all 4 MP4s present and non-zero in `apps/web/public/animations/`.

- [ ] **Step 7: Commit**

```
git add tools/manim/warp_divergence.py apps/web/public/animations/warp-divergence.* apps/web/src/components/Flagship.tsx
git commit -m "feat: warp divergence Manim explainer + Flagship integration"
```
