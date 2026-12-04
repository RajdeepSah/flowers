// Browser test for "Pick Your Own Flowers" (/custom/). Run:  node tests/custom.js
const path = require('path');
const http = require('http');
const fs = require('fs');
const { chromium, devices } = require('playwright');

const root = path.resolve(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let file = path.join(root, decodeURIComponent(req.url.split('?')[0].split('#')[0]));
  if (file.endsWith('/')) file += 'index.html';
  if (!file.startsWith(root) || !fs.existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});

let failed = 0;
const check = (name, ok, info) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info !== undefined ? '  (' + info + ')' : ''}`);
  if (!ok) failed++;
};
const count = (page) => page.evaluate(() => window.bouquet.count);
const flowerScreen = (page, i) => page.evaluate((i) => {
  const f = window.bouquet.flowers.filter((x) => !x.leaving)[i];
  const c = window.bouquet.cam;
  return [c.ox + f.draw.x * c.S, c.oy + f.draw.y * c.S];
}, i);
// a flower near the outside of the bouquet (easy to grab without others on top)
const topFlower = (page) => page.evaluate(() => {
  const list = window.bouquet.flowers.filter((x) => !x.leaving);
  const c = window.bouquet.cam;
  for (const f of list) {
    const X = c.ox + f.draw.x * c.S, Y = c.oy + f.draw.y * c.S;
    if (window.bouquet.hitTest(X, Y) === f) return [X, Y, f.uid];
  }
  return null;
});

async function run(browser, label, opts) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/fonts\.(googleapis|gstatic)/.test(m.text()) && errors.push(m.text()));
  page.on('requestfailed', (r) => { if (!/fonts\.(googleapis|gstatic)/.test(r.url())) errors.push('failed ' + r.url()); });
  const base = `http://localhost:${server.address().port}/custom/`;
  await page.goto(base);
  await page.waitForFunction(() => window.bouquet, null, { timeout: 20000 });
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });

  check(`${label}: starts empty`, (await count(page)) === 0 && (await page.textContent('#count')) === 'no stems yet');
  check(`${label}: empty-state presets shown`, await page.isVisible('#presets .chip'));

  // add a flower from its card
  await page.click('.fcard[data-id="rose-red"]');
  await page.waitForTimeout(1600);
  check(`${label}: card adds a flower`, (await count(page)) === 1 && (await page.textContent('#count')) === '1 stem');
  const painted = await page.evaluate(() => {
    const c = document.getElementById('stage');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 40) if (d[i] > 0) n++;
    return n;
  });
  check(`${label}: the flower is drawn`, painted > 500, painted);

  // fill gaps: greenery and baby's breath tucked in around it
  await page.click('.fcard.fill');
  await page.waitForTimeout(2000);
  const filled = await page.evaluate(() => window.bouquet.flowers.filter((f) => !f.leaving).map((f) => f.type));
  check(`${label}: fill gaps adds greenery`, filled.length === 3 && filled.slice(1).every((t) => t === 'eucalyptus' || t === 'babys-breath'), filled.join(','));

  // preset
  await page.evaluate(() => window.bouquet.applyPreset(window.bouquet.presets[2], { x: innerWidth / 2, y: innerHeight }));
  await page.waitForTimeout(3500);
  check(`${label}: preset builds the bouquet`, (await count(page)) === 13, await count(page));
  check(`${label}: preset sets its wrap`, (await page.evaluate(() => window.bouquet.state.wrap)) === 'blush');
  // flowers on the left use the photo leaning left, on the right the one leaning right
  const sides = await page.evaluate(() => {
    let ok = 0, n = 0, bad = [];
    for (const f of window.bouquet.flowers) {
      if (f.leaving) continue;
      const want = Math.atan2(-f.pos.x, -f.pos.y);
      if (Math.abs(want) < 0.3) continue;
      n++;
      if (f.v === (want > 0 ? 'l' : 'r')) ok++; else bad.push(f.type + ':' + f.v + ':' + want.toFixed(2));
    }
    return { ok, n, bad: bad.join(' ') };
  });
  check(`${label}: outer flowers turn outward (side photos)`, sides.n > 0 && sides.ok === sides.n, `${sides.ok}/${sides.n} ${sides.bad}`);
  await page.click('.tabs button[data-tab="wrap"]');
  await page.click('.wcard[data-id="kraft"]');
  await page.waitForTimeout(700);
  check(`${label}: wrap can be changed`, (await page.evaluate(() => window.bouquet.state.wrap)) === 'kraft');
  await page.click('.bcard[data-id="linen"]');
  await page.waitForTimeout(1200);
  check(`${label}: table can be changed`, await page.evaluate(() => window.bouquet.state.backdrop === 'linen' && document.body.classList.contains('bd-light') && !!document.querySelector('#backdrop .bd-linen.on')));
  await page.click('.tabs button[data-tab="flowers"]');
  await page.waitForTimeout(1500);

  // tap a flower -> its meaning
  const tf = await topFlower(page);
  check(`${label}: a flower can be found under the finger`, !!tf);
  await page.mouse.click(tf[0], tf[1]);
  await page.waitForTimeout(300);
  const toast = await page.textContent('#toast');
  check(`${label}: tapping a flower shows its meaning`, /·/.test(toast), toast);

  // drag a flower to a new place
  const before = await page.evaluate((uid) => window.bouquet.flowers.find((f) => f.uid === uid).home, tf[2]);
  await page.mouse.move(tf[0], tf[1]);
  await page.mouse.down();
  for (let i = 1; i <= 8; i++) await page.mouse.move(tf[0] + i * 3, tf[1] + i * 2);
  await page.mouse.up();
  await page.waitForTimeout(300);
  const after = await page.evaluate((uid) => window.bouquet.flowers.find((f) => f.uid === uid)?.home, tf[2]);
  check(`${label}: dragging places a flower`, !before && !!after);

  // drag a flower onto the panel -> removed
  await page.waitForTimeout(1200);
  const tf2 = await topFlower(page);
  const panel = await page.evaluate(() => { const r = document.getElementById('panel').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  const n0 = await count(page);
  await page.mouse.move(tf2[0], tf2[1]);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(tf2[0] + (panel[0] - tf2[0]) * i / 12, tf2[1] + (panel[1] - tf2[1]) * i / 12);
  await page.mouse.up();
  await page.waitForTimeout(900);
  check(`${label}: dragging a flower away removes it`, (await count(page)) === n0 - 1, `${n0} -> ${await count(page)}`);

  // note card
  await page.click('.tabs button[data-tab="note"]');
  await page.fill('#note-to', 'Aria');
  await page.fill('#note-msg', 'Every petal is a reason I love you.');
  await page.fill('#note-from', 'R');
  await page.waitForTimeout(500);
  check(`${label}: note card appears`, await page.evaluate(() => document.getElementById('card').classList.contains('show')));

  // link round trip
  const code = await page.evaluate(() => window.bouquet.encodeState());
  const back = await page.evaluate((c) => window.bouquet.decodeState(c), code);
  check(`${label}: share link keeps every flower, the note and the table`, back.flowers.length === n0 - 1 && back.note.to === 'Aria' && back.wrap === 'kraft' && back.backdrop === 'linen', `${code.length} chars`);

  // draft survives a reload
  await page.waitForTimeout(600);
  await page.reload();
  await page.waitForFunction(() => window.bouquet, null, { timeout: 20000 });
  await page.waitForTimeout(3000);
  check(`${label}: draft is restored after reload`, (await count(page)) === n0 - 1 && (await page.evaluate(() => window.bouquet.state.backdrop)) === 'linen', await count(page));

  const noScroll = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
  check(`${label}: no sideways scroll`, noScroll);

  const fps = await page.evaluate(() => new Promise((res) => {
    let n = 0; const t0 = performance.now();
    const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(n / 2); };
    requestAnimationFrame(f);
  }));
  console.log(`INFO  ${label}: ${fps.toFixed(0)} fps with ${n0 - 1} stems (headless, no GPU)`);

  // receiving
  const recv = await ctx.newPage();
  recv.on('pageerror', (e) => errors.push('receive: ' + e.message));
  await recv.goto(base + '#b=' + code);
  await recv.waitForFunction(() => window.bouquet, null, { timeout: 20000 });
  check(`${label}: link opens the receiving view`, await recv.evaluate(() => document.body.classList.contains('receiving')));
  await recv.waitForTimeout(600);
  check(`${label}: they see it on the same table`, await recv.evaluate(() => window.bouquet.state.backdrop === 'linen'));
  await recv.waitForTimeout(1400 + (n0 - 1) * 170 + 2600);
  check(`${label}: every flower arrives`, (await recv.evaluate(() => window.bouquet.count)) === n0 - 1);
  check(`${label}: greeting shows the name`, (await recv.textContent('#r-to')) === 'Aria' && await recv.evaluate(() => document.querySelector('#receive .for').classList.contains('show')));
  await recv.waitForTimeout(1200);
  check(`${label}: note card is revealed`, await recv.evaluate(() => document.getElementById('card').classList.contains('show')));
  await recv.screenshot({ path: path.join(process.env.SHOT_DIR || __dirname, `custom-${label}-receive.png`) });

  check(`${label}: no errors`, errors.length === 0, errors.join(' | '));
  await ctx.close();
}

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch();
  await run(browser, 'phone', { ...devices['iPhone 13'] });
  await run(browser, 'desktop', { viewport: { width: 1440, height: 900 } });
  await browser.close();
  server.close();
  console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
  process.exit(failed ? 1 : 0);
})();
