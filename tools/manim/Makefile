PYTHON  = python
MANIM   = $(PYTHON) -m manim
OUT     = ../../apps/web/public/animations
QUALITY = -qm

.PHONY: all false-sharing fft-butterfly reduction-tree warp-divergence poster

all: false-sharing fft-butterfly reduction-tree warp-divergence

false-sharing:
	$(MANIM) $(QUALITY) false_sharing.py FalseSharing
	cp media/videos/false_sharing/720p30/FalseSharing.mp4 $(OUT)/false-sharing.mp4
	ffmpeg -y -i $(OUT)/false-sharing.mp4 -vframes 1 -q:v 2 $(OUT)/false-sharing.png

fft-butterfly:
	$(MANIM) $(QUALITY) fft_butterfly.py FFTButterfly
	cp media/videos/fft_butterfly/720p30/FFTButterfly.mp4 $(OUT)/fft-butterfly.mp4
	ffmpeg -y -i $(OUT)/fft-butterfly.mp4 -vframes 1 -q:v 2 $(OUT)/fft-butterfly.png

reduction-tree:
	$(MANIM) $(QUALITY) reduction_tree.py ReductionTree
	cp media/videos/reduction_tree/720p30/ReductionTree.mp4 $(OUT)/reduction-tree.mp4
	ffmpeg -y -i $(OUT)/reduction-tree.mp4 -vframes 1 -q:v 2 $(OUT)/reduction-tree.png

warp-divergence:
	$(MANIM) $(QUALITY) warp_divergence.py WarpDivergence
	cp media/videos/warp_divergence/720p30/WarpDivergence.mp4 $(OUT)/warp-divergence.mp4
	ffmpeg -y -i $(OUT)/warp-divergence.mp4 -vframes 1 -q:v 2 $(OUT)/warp-divergence.png
