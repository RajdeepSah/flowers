// Render the page headlessly and place it next to a reference image.
// Usage:
//   node tests/compare.js <reference.png> [out.png]            whole bouquet
//   node tests/compare.js <reference.png> [out.png] --focus A   close-up of flower A/B/C/W/bud
// Make a reference frame from the video first, e.g.:
//   ffmpeg -ss 3 -i video.mov -frames:v 1 ref.png
// Needs Playwright (Chromium) and ffmpeg.
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const args = process.argv.slice(2);
const fi = args.indexOf('--focus');
const focus = fi >= 0 ? args.splice(fi, 2)[1] : null;
const [ref, out = 'compare.png'] = args;
if (!ref) { console.log('usage: node tests/compare.js <reference.png> [out.png] [--focus A]'); process.exit(1); }

(async () => {
  const size = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'json', ref])).streams[0];
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: focus ? { width: 900, height: 900 } : { width: size.width, height: size.height } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const q = '?adaptive=0' + (focus ? '&focus=' + focus : '');
  await page.goto('file://' + path.resolve(__dirname, '..', 'index.html') + q);
  await page.waitForFunction(() => window.app, null, { timeout: 60000 });
  await page.waitForTimeout(5000);
  const shot = out.replace(/\.png$/, '') + '-render.png';
  await page.screenshot({ path: shot });
  await browser.close();
  if (focus) { console.log('close-up saved to', shot); }
  else {
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', ref, '-i', shot, '-filter_complex', '[0]scale=-1:800[a];[1]scale=-1:800[b];[a][b]hstack', out]);
    console.log('side-by-side saved to', out, '(left = reference, right = render)');
  }
  if (errors.length) console.log('page errors:', errors);
})();
