# Development Plan

Goal: a website that recreates the reference video — an animated bouquet of
crimson lilies on a black background, with glowing hairy petal edges, dark
spots, stamens, a green bud, a wilted yellow flower, stippled stems and soft
white "thread" streaks — and make it react to touch (Safari + Chrome).

## Version 1 (2D canvas) — done
1. Setup  2. Petal painter  3. Bouquet  4. Animation  5. Touch  6. Polish & test

Looked flat and illustrated, so it was replaced by version 2
(still in git history, commit `90919d9`).

## Version 2 (realistic 3D, Three.js) — done
7. **Tooling** – npm, Three.js, esbuild bundle to `dist/app.js` (works from file://).
8. **3D petals** – curved surfaces: rise + recurve, tip curl, central groove,
   rolled-back margins, ruffles, twist, irregular notched edges, crumpling.
9. **Materials & textures** – velvet sheen, bump maps, painted spots, papillae,
   veins, mottling, pale margins, grain; paler petal backs.
10. **Lighting** – warm key with soft shadows, pink rim from behind, fill,
    neutral tone mapping, MSAA, gentle bloom.
11. **Fibers** – ~28k fine white 3D fibers along petal edges and on the bud.
12. **Scene** – 3D stamens/anthers/pistil, ridged bud, crumpled wilted flower,
    tube stems that follow the flowers, leaves, threads, pollen.
13. **Touch** – raycast picking, drag turns flowers in 3D, tap bloom, gusts.
14. **Quality & test** – auto quality fallback, WebGL error message,
    13-check browser test, compare-to-video skill, docs.
