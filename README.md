# Lilies

An animated, touch-friendly bouquet of crimson lilies drawn live on a
`<canvas>`. Built with plain HTML, CSS and JavaScript — no libraries.

## Run it
- Double-click `index.html`, **or**
- serve the folder: `python3 -m http.server 8000` → open http://localhost:8000

Works in Safari (iPhone/iPad/Mac) and Chrome.

### Open it on your phone (GitHub Pages)
1. Merge this branch into `main`.
2. GitHub repo → **Settings → Pages** → Source: *Deploy from a branch* →
   Branch: `main`, folder `/ (root)` → Save.
3. After a minute open `https://<your-username>.github.io/flowers/` in Safari or Chrome.

## Test
```
npm i -D playwright && npx playwright install chromium   # once
node tests/smoke.js
```

## Touch
- **Drag** a flower – it bends and springs back
- **Tap** a flower – it blooms and releases pollen
- **Swipe** across – wind ruffles the petals
- **Tap empty space** – a gust ripples through

## Files
```
index.html      page
css/style.css   styles
js/utils.js     math, random, noise
js/petal.js     paints petal / bud / leaf images
js/lily.js      one flower: petals, stamens, springs
js/bouquet.js   layout: flowers, stems, leaves, threads
js/input.js     mouse + touch handling
js/main.js      start-up and animation loop
tests/smoke.js  automated browser test
tests/petals.html  preview of single petals
docs/           plan and progress
```

## Docs
- `docs/PLAN.md` – the phases
- `docs/PROGRESS.md` – what is done and what is next

Author: Rajdeep Sah
