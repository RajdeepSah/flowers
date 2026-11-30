---
name: compare-to-video
description: Render the 3D lily website headlessly and compare it side by side with a frame of the reference video (or close up on one flower). Use after any visual change to the flowers, when tuning colours/shapes/lighting, or when asked how close the site looks to the video.
---

# Compare the render to the reference video

The site is a Three.js scene built from `src/` into `dist/app.js`.
Always rebuild before rendering.

## Steps

1. Rebuild: `npm run build`
2. Get a reference frame (the video is not stored in the repo; ask the user
   for it if you don't have it):
   `ffmpeg -ss 3 -i <video.mov> -frames:v 1 <scratch>/ref.png`
3. Side by side (left = video, right = site):
   `node tests/compare.js <scratch>/ref.png <scratch>/compare.png`
4. Close-up of one flower (A = top-left, B = right, C = bottom-left,
   W = wilted, bud): `node tests/compare.js <scratch>/ref.png <scratch>/zoom.png --focus A`
5. Open the PNGs with the Read tool and judge: petal width/shape, colour
   depth, shadows, fibers, stamen size, composition.
6. Run `npm test` before committing.

## Where to tune
- Layout, petal sizes, angles, curl: `src/bouquet.js`
- Petal 3D shape (rise, recurve, groove, cup, wave, twist, edges): `src/petal.js`
- Colours, spots, veins, margins, grain: `PAL` in `src/textures.js`
- Lights, tone mapping, bloom, quality: `src/main.js`
- Materials (sheen, roughness, bump): `src/flower.js`
- Light through petals / petal bending: `src/shading.js`
- `--focus W` centres on the wilted flower's stem joint; the bell hangs below it

## Notes
- Headless Chrome renders WebGL in software, so it is slow (2–10 fps).
  Screens are still accurate; wait ~5 s before capturing.
- URL options: `?focus=A`, `?bloom=0`, `?shadows=0`, `?dpr=1`, `?msaa=0`, `?adaptive=0`.
