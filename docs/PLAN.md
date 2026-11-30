# Development Plan

Goal: a website that recreates the reference video — an animated bouquet of
crimson lilies on a black background, with glowing hairy petal edges, dark
spots, stamens, a green bud, a wilted yellow flower, stippled stems and soft
white "thread" streaks — and make it react to touch (Safari + Chrome).

Tech: plain HTML + CSS + JavaScript with a `<canvas>`. No build step, no
libraries. Open `index.html` directly or serve the folder.

## Phases

1. **Setup** – folder structure, docs, empty canvas page.
2. **Petal painter** – procedural petal sprites: gradient, rim glow, midrib,
   veins, spots, edge hairs. Palettes for lily, wilted, bud, leaf.
3. **Bouquet** – compose 3 lilies, bud, wilted flower, stems, leaves and the
   thread streaks to match the video layout.
4. **Animation** – gentle wind sway, petal flutter, breathing, thread shimmer.
5. **Touch** – drag a flower (springs back), tap to bloom + pollen, swipe
   makes wind, tap empty space sends a gust/ripple. Multi-touch.
6. **Polish & test** – performance, iOS Safari fixes, resize, automated
   browser test (Playwright), final docs.
