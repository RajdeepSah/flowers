// Start-up: size the canvas, paint the petals, run the animation loop.
(function (F) {
  const canvas = document.getElementById('scene');
  const ctx = canvas.getContext('2d');
  const hint = document.getElementById('hint');
  const D = F.DESIGN;

  const bouquet = new F.Bouquet();
  const view = { s: 1, ox: 0, oy: 0, dpr: 1, baked: 0 };
  const input = new F.Input(canvas, bouquet, (cx, cy) => [(cx - view.ox) / view.s, (cy - view.oy) / view.s]);
  bouquet.update(0, 0, null);
  F.app = { bouquet, input, view }; // handy for debugging / tests

  let bakeTimer = null;
  function resize() {
    const W = window.innerWidth;
    const H = window.innerHeight;
    view.dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * view.dpr);
    canvas.height = Math.round(H * view.dpr);
    // Fit the bouquet's content box to the screen and centre it.
    const b = D.box;
    view.s = Math.min(W / b.w, H / b.h) * 0.96;
    view.ox = (W - b.w * view.s) / 2 - b.x * view.s;
    view.oy = (H - b.h * view.s) / 2 - b.y * view.s;
    const want = view.s * view.dpr;
    if (!view.baked) bake(want);
    else if (Math.abs(want / view.baked - 1) > 0.12) {
      clearTimeout(bakeTimer);
      bakeTimer = setTimeout(() => bake(view.s * view.dpr), 250);
    }
  }

  function bake(scale) {
    // Petal images are painted a little sharper than needed so a bloom still looks crisp.
    const sc = Math.min(scale * 1.15, 2.5); // cap keeps memory low on big iPads
    bouquet.bake(sc);
    view.baked = scale;
  }

  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  resize();

  // Hint: show once, hide after a few seconds or on first touch.
  const hideHint = () => hint.classList.remove('show');
  setTimeout(() => hint.classList.add('show'), 1800);
  setTimeout(hideHint, 6500);
  input.onFirst = hideHint;

  let last = performance.now();
  let t = 0;
  let fade = 0;
  const STEP = 1 / 60;

  function frame(now) {
    const dt = F.clamp((now - last) / 1000, 0, 0.05);
    last = now;
    // fixed small physics steps keep springs stable on any frame rate
    let left = dt;
    while (left > 1e-4) {
      const h = Math.min(STEP, left);
      t += h;
      input.step(h, t);
      bouquet.update(h, t, input);
      left -= h;
    }
    input.gust *= Math.exp(-dt * 2);
    fade = Math.min(1, fade + dt / 1.6);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const k = view.s * view.dpr;
    ctx.setTransform(k, 0, 0, k, view.ox * view.dpr, view.oy * view.dpr);
    bouquet.draw(ctx, t, input.activePoints());
    if (fade < 1) {
      // fade in from black
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = `rgba(0,0,0,${1 - F.smooth(fade)})`;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})(window.F);
