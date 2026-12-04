// Renders the Home Screen app icons (a close-up of one lily) into icons/.
// Usage: node tools/make-icons.js     Needs Playwright (Chromium) + python3 Pillow.
const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const outDir = path.join(root, 'icons');
fs.mkdirSync(outDir, { recursive: true });

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 512, height: 512 }, deviceScaleFactor: 2 });
  await page.goto('file://' + path.join(root, 'index.html') + '?capture=1&focus=A&adaptive=0&dpr=2');
  await page.waitForFunction(() => window.app && window.app.advance, null, { timeout: 120000 });
  await page.evaluate(() => app.advance(3));
  const big = path.join(outDir, 'icon-source.png');
  await page.screenshot({ path: big });
  await browser.close();
  execFileSync('python3', ['-c', `
from PIL import Image
src = Image.open(${JSON.stringify(big)}).convert('RGB')
for name, size in [('apple-touch-icon.png', 180), ('icon-192.png', 192), ('icon-512.png', 512)]:
    src.resize((size, size), Image.LANCZOS).save(${JSON.stringify(outDir)} + '/' + name, optimize=True)
`]);
  fs.unlinkSync(big);
  console.log('icons written to', outDir);
})();
