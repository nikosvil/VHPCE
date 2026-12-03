from manim import *
from style import BG, ACCENT, ACCENT2, GOOD, WARN, BAD, MUTED

config.background_color = BG

N = 8
DOT_R = 0.22


def thread_dot(color, pos):
    c = Circle(radius=DOT_R, color=color, fill_color=color, fill_opacity=0.9)
    c.move_to(pos)
    return c


class ReductionTree(Scene):
    def construct(self):
        title = Text("Reduction: atomic counter vs tree", font_size=28, color=ACCENT).to_edge(UP, buff=0.4)
        self.play(Write(title))

        # ── LEFT: atomic counter ──────────────────────────────────────────
        left_label = Text("Atomic counter  O(N)", font_size=22, color=BAD).move_to(LEFT * 3.5 + UP * 1.6)
        self.play(Write(left_label))

        threads_l = VGroup(*[
            thread_dot(ACCENT, LEFT * 3.5 + UP * (0.9 - i * 0.45))
            for i in range(N)
        ])
        counter_box = Rectangle(width=0.9, height=0.55, color=BAD, fill_color=BAD, fill_opacity=0.2
                                 ).move_to(LEFT * 1.6 + UP * 0.0)
        counter_text = Text("Σ", font_size=28, color=BAD).move_to(counter_box)
        self.play(FadeIn(threads_l), Create(counter_box), Write(counter_text))

        # Animate arrows one at a time (serial)
        for i in range(N):
            dot = threads_l[i]
            arr = Arrow(dot.get_right(), counter_box.get_left(), buff=0.08,
                        color=BAD, stroke_width=2.5, max_tip_length_to_length_ratio=0.15)
            flash = dot.copy().set_color(WARN)
            self.play(Create(arr), Transform(dot, flash), run_time=0.18)
        self.wait(0.2)

        bar_l = Rectangle(width=0.35, height=2.4, color=BAD, fill_color=BAD, fill_opacity=0.5
                           ).move_to(LEFT * 0.4 + DOWN * 1.5)
        bar_l_lbl = Text("time", font_size=16, color=BAD).next_to(bar_l, DOWN, buff=0.1)
        self.play(Create(bar_l), Write(bar_l_lbl))

        # ── RIGHT: tree reduction ─────────────────────────────────────────
        right_label = Text("Tree reduction  O(log N)", font_size=22, color=GOOD).move_to(RIGHT * 3.0 + UP * 1.6)
        self.play(Write(right_label))

        xs = [RIGHT * 2.0 + UP * (0.9 - i * 0.45) for i in range(N)]
        threads_r = VGroup(*[thread_dot(ACCENT, p) for p in xs])
        self.play(FadeIn(threads_r))

        # Stage 1: 4 pairs
        stage1_pairs = [(0, 1), (2, 3), (4, 5), (6, 7)]
        mid1 = []
        anims = []
        for a, b in stage1_pairs:
            mid = (xs[a] + xs[b]) / 2 + RIGHT * 1.1
            mid1.append(mid)
            d = thread_dot(GOOD, mid)
            anims += [
                Arrow(xs[a], mid, buff=0.08, color=GOOD, stroke_width=2),
                Arrow(xs[b], mid, buff=0.08, color=GOOD, stroke_width=2),
                d,
            ]
        self.play(*[Create(a) if isinstance(a, (Arrow, Circle)) else FadeIn(a) for a in anims], run_time=0.5)

        # Stage 2: 2 pairs
        stage2 = [(0, 1), (2, 3)]
        mid2 = []
        anims2 = []
        for a, b in stage2:
            mid = (mid1[a] + mid1[b]) / 2 + RIGHT * 1.1
            mid2.append(mid)
            d = thread_dot(GOOD, mid)
            anims2 += [
                Arrow(mid1[a], mid, buff=0.08, color=GOOD, stroke_width=2),
                Arrow(mid1[b], mid, buff=0.08, color=GOOD, stroke_width=2),
                d,
            ]
        self.play(*[Create(a) if isinstance(a, (Arrow, Circle)) else FadeIn(a) for a in anims2], run_time=0.5)

        # Stage 3: final
        final_pos = (mid2[0] + mid2[1]) / 2 + RIGHT * 1.1
        result = thread_dot(GOOD, final_pos)
        self.play(
            Create(Arrow(mid2[0], final_pos, buff=0.08, color=GOOD, stroke_width=2)),
            Create(Arrow(mid2[1], final_pos, buff=0.08, color=GOOD, stroke_width=2)),
            FadeIn(result),
            run_time=0.5,
        )

        bar_r = Rectangle(width=0.35, height=0.8, color=GOOD, fill_color=GOOD, fill_opacity=0.5
                           ).move_to(RIGHT * 5.1 + DOWN * 1.5)
        bar_r_lbl = Text("time", font_size=16, color=GOOD).next_to(bar_r, DOWN, buff=0.1)
        self.play(Create(bar_r), Write(bar_r_lbl))

        # ── Final comparison ──────────────────────────────────────────────
        self.wait(0.4)
        note = Text("log₂(8) = 3 passes  vs  8 serial additions", font_size=22, color=ACCENT
                    ).to_edge(DOWN, buff=0.45)
        self.play(Write(note))
        self.wait(1.5)
