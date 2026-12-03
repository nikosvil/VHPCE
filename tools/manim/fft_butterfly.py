from manim import *
from style import BG, ACCENT, ACCENT2, GOOD, WARN, MUTED

config.background_color = BG

N = 8


def node(label, pos, color=ACCENT):
    c = Circle(radius=0.22, color=color, fill_color=color, fill_opacity=0.85).move_to(pos)
    t = Text(label, font_size=14, color=BG).move_to(pos)
    return VGroup(c, t)


class FFTButterfly(Scene):
    def construct(self):
        title = Text("FFT Butterfly — O(N log N)", font_size=28, color=ACCENT).to_edge(UP, buff=0.35)
        self.play(Write(title))

        col_x = -5.5
        col_s = [col_x + 2.4 * (i + 1) for i in range(3)]
        col_out = col_x + 2.4 * 4

        row_ys = [2.0 - i * 0.60 for i in range(N)]

        # Input nodes
        in_nodes = VGroup(*[node(f"x[{i}]", np.array([col_x, row_ys[i], 0])) for i in range(N)])
        self.play(FadeIn(in_nodes))

        prev_pos = [[col_x, row_ys[i], 0] for i in range(N)]

        stage_colors = [ACCENT2, WARN, GOOD]
        all_stage_nodes = []

        for s, cx in enumerate(col_s):
            color = stage_colors[s]
            step = 2 ** (s + 1)
            cur_pos = [[cx, row_ys[i], 0] for i in range(N)]
            stage_nodes = VGroup(*[node("", np.array(p), color) for p in cur_pos])
            arrows = VGroup()
            for base in range(0, N, step):
                for k in range(step // 2):
                    i, j = base + k, base + k + step // 2
                    arrows.add(Arrow(np.array(prev_pos[i]), np.array(cur_pos[i]),
                                     buff=0.22, color=color, stroke_width=1.8,
                                     max_tip_length_to_length_ratio=0.12))
                    arrows.add(Arrow(np.array(prev_pos[j]), np.array(cur_pos[j]),
                                     buff=0.22, color=color, stroke_width=1.8,
                                     max_tip_length_to_length_ratio=0.12))
                    arrows.add(Line(np.array(prev_pos[i]), np.array(cur_pos[j]),
                                    color=color, stroke_width=1.2, stroke_opacity=0.55))
                    arrows.add(Line(np.array(prev_pos[j]), np.array(cur_pos[i]),
                                    color=color, stroke_width=1.2, stroke_opacity=0.55))
            lbl = Text(f"Stage {s + 1}", font_size=18, color=color).move_to(
                np.array([cx, row_ys[-1] - 0.65, 0]))
            self.play(Create(arrows), FadeIn(stage_nodes), Write(lbl), run_time=0.55)
            prev_pos = cur_pos
            all_stage_nodes.append(stage_nodes)

        # Output nodes
        out_nodes = VGroup(*[
            node(f"X[{i}]", np.array([col_out, row_ys[i], 0]), GOOD) for i in range(N)
        ])
        out_arrows = VGroup(*[
            Arrow(np.array(prev_pos[i]), np.array([col_out, row_ys[i], 0]),
                  buff=0.22, color=GOOD, stroke_width=1.8,
                  max_tip_length_to_length_ratio=0.12)
            for i in range(N)
        ])
        self.play(Create(out_arrows), FadeIn(out_nodes), run_time=0.5)
        self.wait(0.4)

        note = Text("log₂(8) = 3 passes  ·  all stages run in parallel",
                    font_size=21, color=ACCENT).to_edge(DOWN, buff=0.4)
        self.play(Write(note))
        self.wait(1.5)
