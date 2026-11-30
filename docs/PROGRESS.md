# Progress

Update this file after every phase.

| Phase | Status |
|------|--------|
| 1. Setup | ✅ done |
| 2. Petal painter | ✅ done |
| 3. Bouquet | ✅ done |
| 4. Animation | ✅ done (sway, flutter, breathing, thread shimmer) |
| 5. Touch | ✅ done (drag, tap bloom + pollen, gust ripple, multi-touch) |
| 6. Polish & test | ✅ done (phone fit, perf, reduced motion, automated test) |

**Status: website complete.** All 13 automated checks pass (`node tests/smoke.js`).

## What was tested
- Desktop 1280×900 and iPhone 13 emulation (touch events)
- Drawing, self-sway, mouse drag + spring back, touch drag, tap bloom,
  tap-empty ripple, two-finger drag, no horizontal scroll, no JS errors, frame rate

## How it works (short)
- `petal.js` paints every petal once into an offscreen canvas (gradient,
  rim glow, stripe, mottling, spots, hairs). Re-painted only when the screen size changes a lot.
- `lily.js` places those images around a centre and runs springs for
  sway / flutter / bloom / grab.
- `bouquet.js` holds the layout (design space 1050×1200), stems, threads, pollen.
- `input.js` turns pointer events into forces. `main.js` runs the loop.

## Tuning tips
- Flower positions / petal angles / sizes: `buildFlowers()` in `js/bouquet.js`
- Colours, hair density, spots: `F.PALETTES` in `js/petal.js`
- Sway strength: `sway` per flower, spring numbers in `Flower.update()`
- Petal preview page: open `tests/petals.html`

## Possible next ideas (optional)
- Host on GitHub Pages (see README)
- Sound on tap, or device-tilt wind (needs an iOS permission prompt)

## Notes for the next session
- Read `docs/PLAN.md` and this file, run `node tests/smoke.js`, then continue.
