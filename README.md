# Lilies

An animated, touch-friendly bouquet of crimson lilies drawn live on a
`<canvas>`. Built with plain HTML, CSS and JavaScript — no libraries.

## Run it
- Double-click `index.html`, **or**
- serve the folder: `python3 -m http.server 8000` → open http://localhost:8000

Works in Safari (iPhone/iPad/Mac) and Chrome.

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
docs/           plan and progress
```

## Docs
- `docs/PLAN.md` – the phases
- `docs/PROGRESS.md` – what is done and what is next

Author: Rajdeep Sah
