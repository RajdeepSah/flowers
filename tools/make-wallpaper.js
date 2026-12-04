// Makes iPhone wallpapers from the 3D bouquet.
// Usage: node tools/make-wallpaper.js [outDir]        (default: wallpaper/)
// Output:
//   lilies-wallpaper.png        still wallpaper, 1320 x 2868 (fits every modern iPhone)
//   lilies-live.JPG + .MOV      Live Photo pair (animated lock-screen wallpaper)
//   lilies-live.mp4             the same 3 s clip as a normal video (backup)
// Needs: Playwright (Chromium), ffmpeg, python3 + Pillow.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const outDir = path.resolve(process.argv[2] || path.join(root, 'wallpaper'));
const work = fs.mkdtempSync(path.join(require('os').tmpdir(), 'lilies-'));
fs.mkdirSync(outDir, { recursive: true });

// iPhone 16/17 Pro Max screen: 440 x 956 points at 3x = 1320 x 2868 pixels.
const VIEW = { width: 440, height: 956 };
const SCALE = 3;
const FPS = 30, SECONDS = 3, STILL_AT = 1.5;
const URL = 'file://' + path.join(root, 'index.html') + '?capture=1&wallpaper=1&adaptive=0&dpr=3';

async function openPage(browser) {
  const page = await browser.newPage({ viewport: VIEW, deviceScaleFactor: SCALE });
  page.on('pageerror', (e) => console.log('page error:', e.message));
  await page.goto(URL);
  await page.waitForFunction(() => window.app && window.app.advance, null, { timeout: 120000 });
  return page;
}

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

  // 1. Still wallpaper: a calm moment.
  {
    const page = await openPage(browser);
    await page.evaluate(() => app.advance(3));
    await page.screenshot({ path: path.join(outDir, 'lilies-wallpaper.png') });
    await page.close();
    console.log('still wallpaper done');
  }

  // 2. Live clip: a soft breeze from the left, flowers sway and settle.
  {
    const page = await openPage(browser);
    await page.evaluate(() => app.advance(2)); // settle first
    await page.evaluate(() => app.gust(-120, -720)); // breeze from the left
    const frames = FPS * SECONDS;
    for (let i = 0; i < frames; i++) {
      await page.evaluate((dt) => app.advance(dt), 1 / FPS);
      await page.screenshot({ path: path.join(work, `f${String(i).padStart(3, '0')}.png`) });
      if (i % 15 === 0) console.log(`frame ${i}/${frames}`);
    }
    await page.close();
  }
  await browser.close();

  // 3. Encode: Live Photo video (with identifier) and a plain mp4.
  const id = crypto.randomUUID().toUpperCase();
  const enc = ['-framerate', String(FPS), '-i', path.join(work, 'f%03d.png'), '-c:v', 'libx264', '-profile:v', 'high',
    '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'slow'];
  const tmpMov = path.join(work, 'clip.mov');
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...enc, '-movflags', 'use_metadata_tags',
    '-metadata', `com.apple.quicktime.content.identifier=${id}`, tmpMov]);
  execFileSync('ffmpeg', ['-v', 'error', '-y', ...enc, '-movflags', '+faststart', path.join(outDir, 'lilies-live.mp4')]);

  // 4. Key photo = the frame at STILL_AT seconds; build the pair.
  const still = path.join(work, `f${String(Math.round(STILL_AT * FPS)).padStart(3, '0')}.png`);
  execFileSync('python3', [path.join(__dirname, 'livephoto.py'), still, tmpMov, path.join(outDir, 'lilies-live'), String(STILL_AT)], { stdio: 'inherit' });

  fs.rmSync(work, { recursive: true, force: true });
  console.log('done ->', outDir);
})();
