# Manim Explainer Videos

Animated explainer clips for VHPCE, rendered with [Manim Community Edition](https://www.manim.community/).

## Setup

```powershell
# FFmpeg (required by Manim)
winget install Gyan.FFmpeg

# make (run from Git Bash)
winget install GnuWin32.Make   # or use MSYS2
```

Manim is installed at the repo root via `pip install manim`. Python 3.14 is supported as of Manim v0.22+.

## Rendering

Run from **Git Bash** (not PowerShell) so `cp` and Unix paths work:

```bash
cd tools/manim
make all          # render all 4 clips
make false-sharing   # render one clip
```

Output MP4s and poster PNGs land in `apps/web/public/animations/` and are committed to the repo.

## Adding a new scene

1. Create `tools/manim/<scene_name>.py` with a `Scene` subclass; import palette from `style.py`.
2. Add a target to `Makefile` following the existing pattern.
3. Run `make <target>` and commit the MP4 + PNG.
4. Wire the clip into the relevant page component using `<ExplainerVideo>`.
