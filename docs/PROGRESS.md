# Progress

Update this file after every phase.

| Phase | Status |
|------|--------|
| 1–6. Version 1 (2D canvas) | ✅ done (replaced) |
| 7. Tooling (npm, Three.js, esbuild) | ✅ done |
| 8. 3D petals | ✅ done |
| 9. Materials & textures | ✅ done |
| 10. Lighting, shadows, bloom | ✅ done |
| 11. Fibers | ✅ done |
| 12. Scene parts (stamens, bud, wilted, stems, leaves, threads) | ✅ done |
| 13. Touch in 3D | ✅ done |
| 14. Quality fallback, tests, skill, docs | ✅ done |
| 15. V-fold petals + soft bending | ✅ done |
| 16. Realistic Stargazer textures + gloss map | ✅ done |
| 17. Light through petals (translucency) | ✅ done |
| 18. Realistic stamens, anthers, pollen | ✅ done |
| 19. Film grain, vignette, colour balance | ✅ done |
| 20. Wilted flower reshaped | ✅ done |
| 21. Faster start-up + loading message | ✅ done |
| 22. Wilted (dead) flower removed, as requested | ✅ done |
| 23. iPhone wallpapers: still PNG + Live Photo pair + MP4 (`wallpaper/`) | ✅ done |
| 24. Touchable Home Screen app: manifest, icons, offline service worker | ✅ done |
| 25. Sunflower site (`sunflower/`): generated photoreal footage + WebGL touch effects | ✅ done |
| 26. Pick Your Own Flowers (`custom/`): bouquet builder, wraps, note, share link, receiving view | ✅ done |
| 27. Bouquet realism: side photos, shared light, cast shadow, tables, fill gaps | ✅ done |

**Status: version 3 complete.** `npm test` → all 13 checks pass.

## What was tested
- Desktop 1280×900 and iPhone 13 emulation (real touch events)
- WebGL draws, self-sway, mouse drag + spring back, touch drag, tap bloom +
  pollen, tap-empty ripple, two-finger drag, no horizontal scroll, no errors
- Visual comparison against a frame of the video (`tests/compare.js`)
- Note: headless Chrome renders WebGL in software (slow), so the test uses
  light settings. Real phones use the GPU; the page lowers its own quality
  automatically if a device is too slow.

## How it works (short)
- `petal.js` builds each petal as a bent 3D grid from a few numbers
  (length, width, rise, recurve, groove, cup, wave, twist, irregular edges).
- `textures.js` paints the petal colour + bump images in the petal's own
  (along, across) space, so spots and margins follow the shape.
- `flower.js` puts petals on hinges around the flower axis, adds stamens,
  and runs springs for wind / drag / bloom. Dragging also turns the flower in 3D.
- `parts.js` rebuilds the stem tubes every frame so they follow the flowers.
- `shading.js` adds two shader tweaks to the materials: light through the
  petals (translucency) and soft bending (flex).
- `main.js` sets up lights, shadows, MSAA, bloom, film finish and the loop.
- Start-up paints ~60 textures in code (about 1–2 s on a phone); a
  "blooming…" message shows meanwhile.

## Sunflower site
- Lives in `sunflower/`, fully separate from the lily site (own HTML/JS/assets).
- Test: `node tests/sunflower.js` (22 checks, desktop + phone).
- How the footage was generated (models, prompts): `sunflower/README.md`.
- The lily site's `sw.js` ignores `/sunflower/` and video range requests.

## Pick Your Own Flowers
- Lives in `custom/`, separate from the other sites. Test: `node tests/custom.js` (48 checks).
- Every flower has three photos (straight, leaning left, leaning right); the
  engine picks one per flower by position. Side photos load after the straight
  one, only for flowers in use.
- Shared lighting pass, depth dimming, table shadow (own small canvas `#shade`)
  and light pool (`#pool`) — headless test runs ~60 fps on the phone profile.
- Asset brief, tools and how to add a flower: `custom/README.md`.
- The lily site's `sw.js` ignores `/custom/` too.

## Notes for the next session
- Read `docs/PLAN.md` and this file. Run `npm install`, `npm run build`, `npm test`.
- After changing anything in `src/`, run `npm run build` and commit `dist/app.js`.
- Use the `compare-to-video` skill (`.claude/skills/`) to check the look.

## Possible next ideas (optional)
- Host on GitHub Pages (see README)
- Device-tilt wind (needs an iOS permission prompt)
