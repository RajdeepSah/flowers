// Automated browser test. Run:  node tests/smoke.js
// Needs Playwright (npm i -D playwright && npx playwright install chromium).
const path = require('path');
const { chromium, devices } = require('playwright');

const URL = 'file://' + path.resolve(__dirname, '..', 'index.html');
let failed = 0;
const check = (name, ok, info) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${info ? '  (' + info + ')' : ''}`);
  if (!ok) failed++;
};

async function litPixels(page) {
  return page.evaluate(() => {
    const c = document.getElementById('scene');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 16) if (d[i] + d[i + 1] + d[i + 2] > 60) n++;
    return n / (d.length / 16);
  });
}

// Converts design coordinates to screen coordinates.
const toScreen = (page, x, y) =>
  page.evaluate(([x, y]) => { const v = F.app.view; return [v.ox + x * v.s, v.oy + y * v.s]; }, [x, y]);

async function touch(cdp, type, pts) {
  await cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })),
  });
}

(async () => {
  const browser = await chromium.launch();

  // ---------- Desktop ----------
  {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await page.goto(URL);
    await page.waitForTimeout(2200);

    const lit = await litPixels(page);
    check('desktop: bouquet is drawn', lit > 0.08, (lit * 100).toFixed(1) + '% lit');

    const a1 = await page.evaluate(() => F.app.bouquet.f.A.cx);
    await page.waitForTimeout(700);
    const a2 = await page.evaluate(() => F.app.bouquet.f.A.cx);
    check('desktop: flowers sway on their own', Math.abs(a1 - a2) > 0.05, (a2 - a1).toFixed(2));

    // Mouse drag of flower A.
    const [sx, sy] = await toScreen(page, 430, 290);
    await page.mouse.move(sx, sy);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) await page.mouse.move(sx + i * 12, sy + i * 6);
    await page.waitForTimeout(400);
    const dragged = await page.evaluate(() => Math.hypot(F.app.bouquet.f.A.dx, F.app.bouquet.f.A.dy));
    check('desktop: mouse drag moves flower', dragged > 30, dragged.toFixed(1));
    await page.mouse.up();
    await page.waitForTimeout(3000);
    const back = await page.evaluate(() => Math.hypot(F.app.bouquet.f.A.dx, F.app.bouquet.f.A.dy));
    check('desktop: flower springs back', back < 8, back.toFixed(1));

    // Frame rate.
    const fps = await page.evaluate(() => new Promise((res) => {
      let n = 0; const t0 = performance.now();
      const f = () => { n++; if (performance.now() - t0 < 2000) requestAnimationFrame(f); else res(n / 2); };
      requestAnimationFrame(f);
    }));
    check('desktop: frame rate', fps > 30, fps.toFixed(0) + ' fps');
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
    await page.waitForTimeout(2200);
    const cdp = await ctx.newCDPSession(page);

    const lit = await litPixels(page);
    check('phone: bouquet is drawn', lit > 0.05, (lit * 100).toFixed(1) + '% lit');

    const scroll = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    check('phone: no horizontal scroll', scroll);

    // Touch drag flower C.
    const [cx, cy] = await toScreen(page, 395, 835);
    await touch(cdp, 'touchStart', [[cx, cy]]);
    for (let i = 1; i <= 10; i++) await touch(cdp, 'touchMove', [[cx - i * 5, cy - i * 4]]);
    await page.waitForTimeout(300);
    const d = await page.evaluate(() => Math.hypot(F.app.bouquet.f.C.dx, F.app.bouquet.f.C.dy));
    check('phone: touch drag moves flower', d > 15, d.toFixed(1));
    await touch(cdp, 'touchEnd', []);

    // Tap flower B -> bloom + pollen.
    await page.waitForTimeout(500);
    const [bx, by] = await toScreen(page, 805, 480);
    await touch(cdp, 'touchStart', [[bx, by]]);
    await touch(cdp, 'touchEnd', []);
    await page.waitForTimeout(100);
    const tap = await page.evaluate(() => ({ pollen: F.app.bouquet.pollen.length, glow: F.app.bouquet.f.B.glow }));
    check('phone: tap blooms flower', tap.glow > 0.5 && tap.pollen > 10, JSON.stringify(tap));

    // Tap empty space -> ripple.
    const [ex, ey] = await toScreen(page, 120, 120);
    await touch(cdp, 'touchStart', [[ex, ey]]);
    await touch(cdp, 'touchEnd', []);
    await page.waitForTimeout(50);
    const rip = await page.evaluate(() => F.app.bouquet.ripples.length);
    check('phone: tap empty space makes a ripple', rip > 0, String(rip));

    // Two fingers at once.
    const [ax, ay] = await toScreen(page, 430, 290);
    await touch(cdp, 'touchStart', [[ax, ay], [bx, by]]);
    for (let i = 1; i <= 6; i++) await touch(cdp, 'touchMove', [[ax - i * 6, ay], [bx + i * 6, by]]);
    await page.waitForTimeout(250);
    const two = await page.evaluate(() => [F.app.bouquet.f.A.dx, F.app.bouquet.f.B.dx]);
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
