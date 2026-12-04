# Lilies

A realistic, touch-friendly 3D bouquet of crimson lilies on a black
background, rendered live in the browser with **Three.js (WebGL)**.

Every petal is a curved 3D surface with natural curl, a fold along the
midrib, rolled and ruffled irregular edges, soft shadows, velvet sheen, light
glowing through its thin edges, and procedurally painted textures (fine
speckles, vein spots, glossy papillae, nectary ray, pollen dust, veins,
grain, bump and gloss maps), with fine white fibers along the edges.
Petals bend softly in the wind. Nothing is a photo — it is all generated in code.

## Run it
- Double-click `index.html`, **or**
- serve the folder: `python3 -m http.server 8000` → open http://localhost:8000

Works in Safari 15+ (iPhone/iPad/Mac) and Chrome.

### Open it on your phone (GitHub Pages)
1. Merge this branch into `main`.
2. GitHub repo → **Settings → Pages** → Source: *Deploy from a branch* →
   Branch: `main`, folder `/ (root)` → Save.
3. After a minute open `https://<your-username>.github.io/flowers/`.

## Pick Your Own Flowers
Build your own bouquet from 17 photoreal flowers, wrap it, lay it on a table
(dark, linen, marble or oak), fill the gaps with greenery, add a note and send
it as a link — see `custom/README.md`. Published at
`https://rajdeepsah.github.io/flowers/custom/`.

## Sunflower version
A second, separate site in `sunflower/`: a photoreal sunflower bouquet (real
generated footage) with touch effects — see `sunflower/README.md`.
Published at `https://rajdeepsah.github.io/flowers/sunflower/`.

## Touchable Home Screen app (iPhone)
iPhone wallpapers can't react to touch (Apple doesn't allow it), so the
site can be installed as a full-screen **Home Screen app** instead:
1. Open the site in **Safari** (GitHub Pages: `https://rajdeepsah.github.io/flowers/`).
2. Tap **Share → Add to Home Screen → Add**.
3. Open the **Lilies** icon: black full screen, no browser bars, touchable
   bouquet. It also works offline (`sw.js` keeps a copy on the phone).

## iPhone wallpaper
Ready-made wallpapers are in `wallpaper/` — a still image and a moving
**Live Photo** for the Lock Screen. See `wallpaper/README.md` for the steps.
Rebuild them with `node tools/make-wallpaper.js`.

## Touch
- **Drag** a flower – it follows your finger, turns in 3D and springs back
- **Tap** a flower – it blooms with a glow and releases pollen
- **Swipe** across – wind ruffles the petals and threads
- **Tap empty space** – a gust ripples through
- Two fingers can drag two flowers at once

## Develop
```
npm install          # once: three + esbuild
npm run build        # bundle src/ -> dist/app.js (commit dist/app.js)
npm run watch        # rebuild on every save
```
`index.html` only loads `dist/app.js`, so the site needs no build tools to view.

URL options for debugging: `?focus=A` (close-up of a flower: A, B, C, bud),
`?wallpaper=1` (bouquet placed below the lock-screen clock), `?capture=1` (frame-by-frame rendering),
`?bloom=0`, `?shadows=0`, `?dpr=1`, `?msaa=0`, `?adaptive=0`.

## Test
```
npm i -D playwright && npx playwright install chromium   # once
npm test                                                 # 13 browser checks
node tests/compare.js ref.png out.png                    # side by side with a video frame
```

## Files
```
index.html          page (loads dist/app.js)
css/style.css       styles
src/main.js         renderer, lights, camera, bloom, film finish, loop, auto quality
src/shading.js      shader tweaks: light through petals, soft bending
src/bouquet.js      layout: flowers, bud, leaves, stems, threads
src/flower.js       3D flower: petals on hinges, stamens, springs
src/petal.js        petal surface shape + edge fibers
src/textures.js     painted petal / bud / stem / anther textures
src/parts.js        bud, tube stems, thread streaks, pollen
src/input.js        mouse + touch (raycasting)
src/util.js         random, noise, math
dist/app.js         built bundle (generated)
tests/smoke.js      automated browser test
tests/compare.js    render vs reference image
tools/make-wallpaper.js  renders iPhone wallpapers (still + Live Photo)
tools/livephoto.py  tags a photo + video as an Apple Live Photo pair
wallpaper/          ready-made iPhone wallpapers
manifest.webmanifest  Home Screen app settings (name, icon, full screen)
sw.js               offline copy for the Home Screen app
icons/              app icons (made by tools/make-icons.js)
sunflower/          the sunflower site (index.html, app.js, assets/)
custom/             Pick Your Own Flowers (bouquet builder)
tools/make-custom-assets.py  prepares the bouquet builder's flowers and wraps
tests/custom.js     browser test for the bouquet builder
tools/make-sunflower-media.sh  prepares the sunflower video, poster, icons
tests/sunflower.js  browser test for the sunflower site
.claude/skills/     "compare-to-video" skill for future sessions
docs/               plan and progress
```

Author: Rajdeep Sah
