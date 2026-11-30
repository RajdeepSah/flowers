// Automated browser test for the 3D bouquet. Run:  npm test
// Needs Playwright with Chromium (npm i -D playwright && npx playwright install chromium).
const path = require('path');
const { chromium, devices } = require('playwright');

// Light settings: headless Chrome renders WebGL in software (very slow).
const URL = 'file://' + path.resolve(__dirname, '..', 'index.html') + '?dpr=0.5&bloom=0&shadows=0&msaa=0&adaptive=0';
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
let failed = 0;
const check = (name, ok, info) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  (' + info + ')' : ''}`);
  if (!ok) failed++;
};

// Screen position of a flower, or of a world point.
const flowerScreen = (page, n) => page.evaluate((n) => {
  const c = app.bouquet.f[n].group.position.clone().project(app.camera);
  return [((c.x + 1) / 2) * innerWidth, ((1 - c.y) / 2) * innerHeight];
}, n);
const worldScreen = (page, x, y) => page.evaluate(([x, y]) => {
  const c = new app.camera.position.constructor(x, y, 0).project(app.camera);
  return [((c.x + 1) / 2) * innerWidth, ((1 - c.y) / 2) * innerHeight];
}, [x, y]);
const offset = (page, n) => page.evaluate((n) => Math.hypot(app.bouquet.f[n].dx, app.bouquet.f[n].dy), n);

async function touch(cdp, type, pts) {
  await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
}

(async () => {
  const browser = await chromium.launch({ args: ARGS });

  // ---------- Desktop ----------
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(URL);
    await page.waitForFunction(() => window.app, null, { timeout: 30000 });
    await page.waitForTimeout(3000);

    const lit = await page.evaluate(() => app.litFraction());
    check('desktop: bouquet is drawn (WebGL)', lit > 0.08, (lit * 100).toFixed(1) + '% lit');

    const a1 = await page.evaluate(() => app.bouquet.f.A.group.position.x);
    await page.waitForTimeout(1500);
    const a2 = await page.evaluate(() => app.bouquet.f.A.group.position.x);
    check('desktop: flowers sway on their own', Math.abs(a1 - a2) > 0.05, (a2 - a1).toFixed(2));

    const [sx, sy] = await flowerScreen(page, 'A');
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(sx + i * 12, sy + i * 6);
    await page.waitForTimeout(1500);
    const dragged = await offset(page, 'A');
    check('desktop: mouse drag moves flower', dragged > 30, dragged.toFixed(1));
    await page.mouse.up();
    await page.waitForTimeout(6000);
    const back = await offset(page, 'A');
    check('desktop: flower springs back', back < 10, back.toFixed(1));

    const fps = await page.evaluate(() => new Promise((res) => {
      let n = 0; const t0 = performance.now();
      const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(n / 2); };
      requestAnimationFrame(f);
    }));
    console.log(`INFO  desktop frame rate in headless software GL: ${fps.toFixed(0)} fps (real GPUs are much faster)`);
    check('desktop: no errors', errors.length === 0, errors.join(' | '));
    await page.close();
  }

  // ---------- Phone (touch) ----------
  {
    const ctx = await browser.newContext({ ...devices['iPhone 13'] });
    const page = await ctx.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(URL);
    await page.waitForFunction(() => window.app, null, { timeout: 30000 });
    await page.waitForTimeout(3000);
    const cdp = await ctx.newCDPSession(page);

    const lit = await page.evaluate(() => app.litFraction());
    check('phone: bouquet is drawn (WebGL)', lit > 0.05, (lit * 100).toFixed(1) + '% lit');
    const noScroll = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    check('phone: no horizontal scroll', noScroll);

    const [cx, cy] = await flowerScreen(page, 'C');
    await touch(cdp, 'touchStart', [[cx, cy]]);
    for (let i = 1; i <= 10; i++) await touch(cdp, 'touchMove', [[cx - i * 5, cy - i * 4]]);
    await page.waitForTimeout(1500);
    const d = await offset(page, 'C');
    check('phone: touch drag moves flower', d > 15, d.toFixed(1));
    await touch(cdp, 'touchEnd', []);
    await page.waitForTimeout(800);

    const [bx, by] = await flowerScreen(page, 'B');
    await touch(cdp, 'touchStart', [[bx, by]]);
    await touch(cdp, 'touchEnd', []);
    await page.waitForTimeout(150);
    const tap = await page.evaluate(() => ({ pollen: app.bouquet.pollen.items.length, glow: +app.bouquet.f.B.glow.toFixed(2) }));
    check('phone: tap blooms flower', tap.glow > 0.4 && tap.pollen > 10, JSON.stringify(tap));

    const [ex, ey] = await worldScreen(page, 140, -100);
    await touch(cdp, 'touchStart', [[ex, ey]]);
    await touch(cdp, 'touchEnd', []);
    await page.waitForTimeout(100);
    const rip = await page.evaluate(() => app.bouquet.ripples.length);
    check('phone: tap empty space makes a ripple', rip > 0, String(rip));

    const [ax, ay] = await flowerScreen(page, 'A');
    await touch(cdp, 'touchStart', [[ax, ay], [bx, by]]);
    for (let i = 1; i <= 6; i++) await touch(cdp, 'touchMove', [[ax - i * 6, ay], [bx + i * 6, by]]);
    await page.waitForTimeout(1500);
    const two = await page.evaluate(() => [app.bouquet.f.A.dx, app.bouquet.f.B.dx]);
    check('phone: two fingers drag two flowers', two[0] < -10 && two[1] > 10, two.map((v) => v.toFixed(1)).join(', '));
    await touch(cdp, 'touchEnd', []);

    await page.screenshot({ path: path.join(__dirname, 'phone.png') });
    check('phone: no errors', errors.length === 0, errors.join(' | '));
    await ctx.close();
  }

  await browser.close();
  console.log(failed ? `\n${failed} check(s) failed` : '\nAll checks passed');
  process.exit(failed ? 1 : 0);
})();
