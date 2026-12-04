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

## Version 3 (more realism) — done
15. **Petal shape** – V-fold along the midrib (one half lit, one in shade),
    soft bending of petals in the vertex shader (flex) instead of stiff swinging.
16. **Textures** – Stargazer-style pattern: dense fine speckles gathered toward
    the centre, elongated spots along the veins, narrow bright nectary ray,
    green heart, glossy papillae, pollen dust, wider soft white edges,
    per-petal colour variation; gloss (roughness) map packed with the bump map;
    sharper textures on desktop (768 px).
17. **Light through petals** – translucency shader: thin edges glow when lit from behind.
18. **Stamens** – tapered, curved filaments (pale to yellow-green), grooved
    anthers with loose pollen grains, glossy sticky stigma.
19. **Finish** – fine film grain on lit areas (black stays black), gentle
    vignette, calmer bloom, magenta-crimson colour balance.
20. **Wilted flower** – closed hanging bell, yellow-green with dusky mauve edges.
21. **Start-up** – faster texture painting, "blooming…" message while building.

## Changes after version 3
22. Removed the wilted (dead) flower and its stem at the owner's request. Nothing else changed.
23. iPhone wallpapers: `tools/make-wallpaper.js` renders a 1320×2868 still and a 3 s clip in capture mode; `tools/livephoto.py` tags a photo + video with a matching Apple content identifier and a still-image-time track so iPhone Photos sees one Live Photo.
24. Touch-interactive wallpapers are not possible on iOS, so the site became an installable Home Screen web app: `manifest.webmanifest`, `icons/`, full-bleed status bar, and `sw.js` for offline use (tested offline in Chromium).

## Sunflower version (separate site in `sunflower/`)
25. Approach chosen for realism: generated photoreal footage instead of 3D.
    Hero photo (6 candidates, 2 models) → Kling 4.0 image-to-video with the same
    first/last frame for a seamless 10 s loop (Gemini Omni Flash also tried).
    WebGL layer on top keeps the interactions: drag bends + spring-back, bouquet
    sway from the twine, tap = warm light + pollen + real falling petals,
    tap empty space = breeze, hover light, light-rise intro. Poster-first loading,
    plain-video fallback. 22-check browser test.

## Pick Your Own Flowers (separate site in `custom/`)
26. Approach: photoreal single stems (generated with one shared brief, transparent
    background) composed live by a physics layout — real-time, natural, works on
    iPhone with Canvas 2D. 17 flowers with meanings, 5 wraps (photo cones split
    into back/front layers), note card, presets, drag to place / remove, share
    link with a receiving reveal, save as image, draft kept on device. 40-check test.
27. Bouquet realism: leaning left/right three-quarter photos of every flower
    (34 more, same brief and light) chosen by where each flower sits, so light
    never turns with the stem and outer flowers face outwards; stems extended
    along their own lower stem; one shared light pass + dimmer back flowers;
    cast shadow and warm light pool on the table; tables (Evening, Linen, Marble,
    Oak) in a new Style tab, kept in the link and draft; "Fill gaps" adds
    eucalyptus and baby's breath where the bouquet has holes. 48-check test.
