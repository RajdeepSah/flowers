// Browser test for the sunflower page. Run:  node tests/sunflower.js
// Starts a small local web server (video textures need http, not file://).
const path = require('path');
const http = require('http');
const fs = require('fs');
const { chromium, devices } = require('playwright');

const root = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.webm': 'video/webm', '.webmanifest': 'application/manifest+json' };

// tiny static server with byte-range support (browsers stream video in ranges)
const server = http.createServer((req, res) => {
  let file = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (file.endsWith('/')) file += 'index.html';
  if (!file.startsWith(root) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  const size = fs.statSync(file).size;
  const type = TYPES[path.extname(file)] || 'application/octet-stream';
  const m = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
  if (m) {
    const start = m[1] ? +m[1] : 0, end = m[2] ? +m[2] : size - 1;
    res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 });
    fs.createReadStream(file, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes' });
    fs.createReadStream(file).pipe(res);
  }
});

let failed = 0;
const check = (name, ok, info) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  (' + info + ')' : ''}`);
  if (!ok) failed++;
};
const state = (page) => page.evaluate(() => window.sun.state);
const screen = (page, u, v) => page.evaluate(([u, v]) => window.sun.toScreen(u, v), [u, v]);

async function run(browser, label, ctxOpts, shot) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto(`http://localhost:${server.address().port}/sunflower/`);
  await page.waitForFunction(() => window.sun && window.sun.state.haveImage, null, { timeout: 30000 });
  check(`${label}: WebGL path in use`, !(await page.evaluate(() => document.body.classList.contains('no-webgl'))));
  await page.waitForTimeout(4000);
  let s = await state(page);
  check(`${label}: poster + petals loaded`, s.haveImage && s.petalsReady, JSON.stringify({ img: s.haveImage, petals: s.petalsReady }));
  check(`${label}: intro reveal finished`, s.reveal >= 1, s.reveal.toFixed(2));
  const t1 = s.videoTime;
  await page.waitForTimeout(1500);
  s = await state(page);
  check(`${label}: video is playing`, s.haveVideoFrame && s.videoTime !== t1, `t ${t1.toFixed(2)} -> ${s.videoTime.toFixed(2)}`);
  const noScroll = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  check(`${label}: no sideways scroll`, noScroll);
  await page.screenshot({ path: shot.replace('.png', '-idle.png') });

  // tap the big centre sunflower
  const [cx, cy] = await screen(page, 0.5, 0.42);
  const onFlower = await page.evaluate(([x, y]) => { const [u, v] = window.sun.toUv(x, y); return window.sun.onFlower(u, v); }, [cx, cy]);
  check(`${label}: centre is detected as flower`, onFlower);
  await page.mouse.click(cx, cy);
  await page.waitForTimeout(400);
  s = await state(page);
  check(`${label}: tap blooms (petals + pollen)`, s.petals > 0 && s.pollen > 10, JSON.stringify({ petals: s.petals, pollen: s.pollen }));
  await page.waitForTimeout(700);
  await page.screenshot({ path: shot.replace('.png', '-tap.png') });

  // drag across the blooms
  const [ax, ay] = await screen(page, 0.25, 0.35);
  await page.mouse.move(ax, ay);
  await page.mouse.down();
  for (let i = 1; i <= 14; i++) { await page.mouse.move(ax + i * 14, ay + i * 2); await page.waitForTimeout(16); }
  s = await state(page);
  check(`${label}: drag bends the flowers`, s.pushes > 3 && Math.abs(s.sway) > 0.002, JSON.stringify({ pushes: s.pushes, sway: +s.sway.toFixed(4) }));
  await page.screenshot({ path: shot.replace('.png', '-drag.png') });
  await page.mouse.up();
  await page.waitForTimeout(3000);
  s = await state(page);
  check(`${label}: flowers spring back`, s.pushes === 0 && Math.abs(s.sway) < 0.003, JSON.stringify({ pushes: s.pushes, sway: +s.sway.toFixed(4) }));

  // tap empty black space -> breeze
  const [ex, ey] = await screen(page, 0.06, 0.06);
  await page.mouse.click(ex, Math.max(5, ey));
  await page.waitForTimeout(200);
  s = await state(page);
  check(`${label}: tap on empty space makes a breeze`, Math.abs(s.sway) > 0.003, (+s.sway.toFixed(4)).toString());

  const fps = await page.evaluate(() => new Promise((res) => {
    let n = 0; const t0 = performance.now();
    const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(n / 2); };
    requestAnimationFrame(f);
  }));
  console.log(`INFO  ${label}: ${fps.toFixed(0)} fps in headless software rendering`);
  check(`${label}: no errors`, errors.length === 0, errors.join(' | '));
  await ctx.close();
}

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
  const out = process.env.SHOT_DIR || __dirname;
  await run(browser, 'desktop', { viewport: { width: 1440, height: 900 } }, path.join(out, 'sun-desktop.png'));
  await run(browser, 'phone', { ...devices['iPhone 13'] }, path.join(out, 'sun-phone.png'));
  await browser.close();
  server.close();
  console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
  process.exit(failed ? 1 : 0);
})();
