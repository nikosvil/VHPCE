from manim import *
from style import BG, ACCENT, ACCENT2, GOOD, WARN, BAD, MUTED

config.background_color = BG


class FalseSharing(Scene):
    def construct(self):
        # --- CPU boxes ---
        cpu_a = self._cpu_box("Thread A", LEFT * 3.5)
        cpu_b = self._cpu_box("Thread B", RIGHT * 3.5)
        self.play(FadeIn(cpu_a), FadeIn(cpu_b))

        # --- Cache line bar spanning both ---
        cl = Rectangle(width=6.4, height=0.65, color=ACCENT, fill_color=ACCENT,
                        fill_opacity=0.25).move_to(DOWN * 1.1)
        cl_label = Text("64-byte cache line", font_size=20, color=ACCENT).next_to(cl, UP, buff=0.1)

        # Variable labels inside the bar
        var_x = Text("x", font_size=26, color=ACCENT2).move_to(cl.get_center() + LEFT * 1.6)
        var_y = Text("y", font_size=26, color=ACCENT2).move_to(cl.get_center() + RIGHT * 1.6)
        divider = Line(cl.get_top(), cl.get_bottom(), color=MUTED).move_to(cl.get_center())

        self.play(Create(cl), Write(cl_label), Write(var_x), Write(var_y), Create(divider))
        self.wait(0.4)

        # --- Bounce counter ---
        bounce_num = [0]
        counter_label = Text("cache transfers: 0", font_size=20, color=MUTED).to_corner(DR, buff=0.4)
        self.play(FadeIn(counter_label))

        def bounce(direction, writer_label, flash_color, msg):
            bounce_num[0] += 1
            new_cl = cl.copy().set_color(flash_color).set_fill(flash_color, opacity=0.4)
            msg_text = Text(msg, font_size=22, color=flash_color).next_to(cl, DOWN, buff=0.3)
            new_counter = Text(f"cache transfers: {bounce_num[0]}", font_size=20,
                               color=WARN).move_to(counter_label)
            arrow = Arrow(
                start=cpu_a.get_bottom() + DOWN * 0.1 if direction == "b" else cpu_b.get_bottom() + DOWN * 0.1,
                end=cpu_b.get_top() + UP * 0.1 if direction == "b" else cpu_a.get_top() + UP * 0.1,
                color=flash_color, buff=0.1, stroke_width=3,
            ).shift(UP * 0.6)
            self.play(
                cl.animate.set_color(flash_color).set_fill(flash_color, opacity=0.4),
                FadeIn(msg_text), Create(arrow), Transform(counter_label, new_counter),
                run_time=0.6,
            )
            self.wait(0.5)
            self.play(FadeOut(msg_text), FadeOut(arrow), run_time=0.3)

        bounce("b", "A", WARN, "Thread A writes x → line transferred to B")
        bounce("a", "B", BAD, "Thread B writes y → invalidated at A")
        bounce("b", "A", WARN, "Thread A writes x again → back to B")
        bounce("a", "B", BAD, "Thread B writes y again → back to A")

        self.wait(0.4)

        # --- Fixed version ---
        self.play(*[FadeOut(m) for m in self.mobjects])

        fixed_title = Text("Fix: pad variables to separate cache lines",
                           font_size=26, color=GOOD).to_edge(UP, buff=0.5)
        self.play(Write(fixed_title))

        cl_a_fix = Rectangle(width=3.0, height=0.65, color=GOOD, fill_color=GOOD, fill_opacity=0.25
                              ).move_to(LEFT * 2.5 + DOWN * 0.8)
        cl_b_fix = Rectangle(width=3.0, height=0.65, color=ACCENT2, fill_color=ACCENT2, fill_opacity=0.25
                              ).move_to(RIGHT * 2.5 + DOWN * 0.8)
        lab_a = Text("x  (+ 56 bytes padding)", font_size=20, color=GOOD).move_to(cl_a_fix)
        lab_b = Text("y  (+ 56 bytes padding)", font_size=20, color=ACCENT2).move_to(cl_b_fix)

        cpu_a2 = self._cpu_box("Thread A", LEFT * 2.5 + UP * 1.2)
        cpu_b2 = self._cpu_box("Thread B", RIGHT * 2.5 + UP * 1.2)

        self.play(FadeIn(cpu_a2), FadeIn(cpu_b2),
                  Create(cl_a_fix), Create(cl_b_fix), Write(lab_a), Write(lab_b))
        self.wait(0.3)

        # Both write simultaneously — no bouncing
        self.play(
            cl_a_fix.animate.set_fill(GOOD, opacity=0.7),
            cl_b_fix.animate.set_fill(ACCENT2, opacity=0.7),
            run_time=0.5,
        )
        ok = Text("No transfers — lines stay in separate caches", font_size=22, color=GOOD
                  ).to_edge(DOWN, buff=0.5)
        self.play(Write(ok))
        self.wait(1.5)

    def _cpu_box(self, label, pos):
        box = VGroup()
        rect = Rectangle(width=2.6, height=1.1, color=ACCENT, fill_color=ACCENT, fill_opacity=0.08)
        text = Text(label, font_size=22, color=ACCENT)
        box.add(rect, text)
        box.arrange(ORIGIN)
        box.move_to(pos + UP * 1.2)
        return box
