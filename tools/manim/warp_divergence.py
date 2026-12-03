from manim import *
from style import BG, ACCENT, ACCENT2, GOOD, WARN, BAD, MUTED

config.background_color = BG

COLS = 8
ROWS = 4
CELL = 0.52


def warp_grid(colors, origin=ORIGIN):
    g = VGroup()
    for r in range(ROWS):
        for c in range(COLS):
            idx = r * COLS + c
            sq = Square(side_length=CELL - 0.06, color=colors[idx],
                        fill_color=colors[idx], fill_opacity=0.75)
            sq.move_to(origin + RIGHT * (c - 3.5) * CELL + UP * (1.5 - r) * CELL)
            g.add(sq)
    return g


class WarpDivergence(Scene):
    def construct(self):
        title = Text("Warp Divergence", font_size=30, color=ACCENT).to_edge(UP, buff=0.35)
        warp_lbl = Text("1 warp — 32 threads", font_size=20, color=MUTED).next_to(title, DOWN, buff=0.1)
        self.play(Write(title), Write(warp_lbl))

        # --- All threads lockstep ---
        colors0 = [ACCENT] * 32
        grid = warp_grid(colors0, UP * 0.3)
        self.play(FadeIn(grid))
        self.wait(0.3)

        branch = Text('if (id % 2 == 0) { ... }', font_size=20, color=WARN
                      ).next_to(grid, DOWN, buff=0.3)
        self.play(Write(branch))
        self.wait(0.2)

        # --- Pass 1: even threads run, odd stall ---
        colors1 = [GOOD if i % 2 == 0 else MUTED for i in range(32)]
        grid1 = warp_grid(colors1, UP * 0.3)
        pass1 = Text("Pass 1: even threads active", font_size=20, color=GOOD
                     ).next_to(grid, DOWN, buff=1.0)
        bar1 = Rectangle(width=1.8, height=0.38, color=GOOD, fill_color=GOOD, fill_opacity=0.6
                          ).move_to(RIGHT * 4.5 + UP * 0.7)
        bar_lbl = Text("time", font_size=16, color=MUTED).next_to(bar1, LEFT, buff=0.15)
        self.play(Transform(grid, grid1), Write(pass1), Create(bar1), Write(bar_lbl))
        self.wait(0.4)

        # --- Pass 2: odd threads run, even stall ---
        colors2 = [MUTED if i % 2 == 0 else GOOD for i in range(32)]
        grid2 = warp_grid(colors2, UP * 0.3)
        pass2 = Text("Pass 2: odd threads active", font_size=20, color=WARN
                     ).next_to(grid, DOWN, buff=1.0)
        bar2 = Rectangle(width=1.8, height=0.38, color=WARN, fill_color=WARN, fill_opacity=0.6
                          ).next_to(bar1, DOWN, buff=0.08)
        self.play(Transform(grid, grid2), Transform(pass1, pass2), Create(bar2))
        self.wait(0.4)

        total_lbl = Text("2 passes total", font_size=20, color=BAD).next_to(bar2, DOWN, buff=0.2)
        self.play(Write(total_lbl))
        self.wait(0.4)

        # --- Fixed: branch-free ---
        self.play(*[FadeOut(m) for m in [grid, branch, pass2, bar1, bar2, total_lbl, bar_lbl]])

        fix_title = Text("Branch-free: all 32 threads run together",
                         font_size=23, color=GOOD).move_to(UP * 1.5)
        self.play(Write(fix_title))

        colors_fix = [GOOD] * 32
        grid_fix = warp_grid(colors_fix, DOWN * 0.1)
        bar_fix = Rectangle(width=1.8, height=0.38, color=GOOD, fill_color=GOOD, fill_opacity=0.6
                             ).move_to(RIGHT * 4.5 + DOWN * 0.1)
        bar_fix_lbl = Text("1 pass", font_size=18, color=GOOD).next_to(bar_fix, RIGHT, buff=0.15)
        self.play(FadeIn(grid_fix), Create(bar_fix), Write(bar_fix_lbl))

        note = Text("Divergence doubles execution time", font_size=22, color=BAD
                    ).to_edge(DOWN, buff=0.45)
        self.play(Write(note))
        self.wait(1.5)
