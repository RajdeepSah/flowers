// Pick Your Own Flowers — arrange a bouquet from photoreal single stems.
//
// How it works
//  * Every flower is a real photo of one stem with a transparent background
//    (assets/flowers/*.webp) plus measurements of its bloom and stem end
//    (assets/meta.js). Sizes are real-world centimetres.
//  * A small physics layout places the blooms on a dome above the binding
//    point: focal flowers in the centre, tall accents at the top edges,
//    greenery and fillers behind. Stems are turned so they all meet at the
//    binding, and extended with a strip of their own stem when needed.
//  * Wrapping paper is a real photo of a paper cone: the whole cone is drawn
//    behind the flowers and the paper in front of the stems over them.
//  * Canvas 2D only, so it is fast and reliable on iPhone.
(function () {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const C = window.CATALOG;
  const META = window.FLOWER_META;
  const TYPES = {};
  C.flowers.forEach((f, i) => { TYPES[f.id] = Object.assign({ index: i, ready: false }, f); });
  const WRAPS = {};
  C.wraps.forEach((w, i) => { WRAPS[w.id] = Object.assign({ index: i }, w); });

  const canvas = $('#stage');
  const ctx = canvas.getContext('2d');
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const MAX_STEMS = 36, MAX_PER = 12;

  // ------------------------------------------------------------ assets
  const loaders = {};
  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const im = new Image();
      im.decoding = 'async';
      im.onload = () => (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => resolve(im));
      im.onerror = reject;
      im.src = src;
    });
  }

  function loadType(id) {
    if (!loaders[id]) loaders[id] = loadImage(`assets/flowers/${id}.webp`).then((img) => prepareType(TYPES[id], img));
    return loaders[id];
  }

  function prepareType(t, img) {
    const m = META.flowers[t.id];
    const w = img.naturalWidth, h = img.naturalHeight;
    Object.assign(t, {
      img, w, h,
      hx: m.head[0] * w, hy: m.head[1] * h, hw: m.headW * w, hh: m.headH * h,
      sx: m.stemEnd[0] * w, sy: m.stemEnd[1] * h,
    });
    t.k = t.cm / t.hw; // centimetres per image pixel
    t.stemAngle = Math.atan2(t.sx - t.hx, t.sy - t.hy); // 0 = stem points straight down
    t.stemLen = Math.hypot(t.sx - t.hx, t.sy - t.hy);
    t.r = t.cm / 2; // bloom radius (cm)
    t.rv = (t.hh * t.k) / 2; // vertical bloom radius (cm)
    // soft shadow: a tiny silhouette, blurred by scaling it up
    const sc = 1 / 14;
    const sw = Math.max(2, Math.round(w * sc)), sh = Math.max(2, Math.round(h * sc));
    const s = document.createElement('canvas');
    s.width = sw + 4; s.height = sh + 4;
    const sx = s.getContext('2d');
    sx.drawImage(img, 2, 2, sw, sh);
    sx.globalCompositeOperation = 'source-in';
    sx.fillStyle = '#000';
    sx.fillRect(0, 0, s.width, s.height);
    t.shadow = s;
    t.shadowScale = 1 / sc;
    t.strip = makeStrip(t);
    t.ready = true;
    return t;
  }

  // A short clean piece of the stem, used to lengthen stems down to the binding.
  function makeStrip(t) {
    const y1 = Math.round(t.sy - t.h * 0.015), y0 = Math.round(t.sy - t.h * 0.2);
    try {
      const c = document.createElement('canvas');
      c.width = t.w; c.height = y1 - y0;
      const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(t.img, 0, -y0);
      const d = x.getImageData(0, 0, t.w, y1 - y0).data;
      const rows = [];
      const lo = Math.max(0, Math.round(t.sx - t.w * 0.18)), hi = Math.min(t.w - 1, Math.round(t.sx + t.w * 0.18));
      for (let y = 0; y < y1 - y0; y++) {
        let a = -1, b = -1;
        for (let xx = lo; xx <= hi; xx++) {
          if (d[(y * t.w + xx) * 4 + 3] > 90) { if (a < 0) a = xx; b = xx; }
        }
        rows.push(a < 0 ? null : [a, b]);
      }
      const widths = rows.map((r) => (r ? r[1] - r[0] + 1 : 1e9));
      const wmin = Math.min(...widths);
      // the lowest run of rows that are only stem
      let end = rows.length - 1;
      while (end > 0 && widths[end] > wmin * 1.5) end--;
      let start = end;
      while (start > 0 && widths[start - 1] <= wmin * 1.5 && end - start < 60) start--;
      if (end - start < 6) throw new Error('no clean stem');
      let cx = 0;
      for (let y = start; y <= end; y++) cx += (rows[y][0] + rows[y][1]) / 2;
      cx /= end - start + 1;
      const half = Math.ceil(wmin * 0.9) + 2;
      const strip = document.createElement('canvas');
      strip.width = half * 2; strip.height = end - start + 1;
      strip.getContext('2d').drawImage(c, cx - half, start, half * 2, end - start + 1, 0, 0, half * 2, end - start + 1);
      return { c: strip, cx, w: half * 2 };
    } catch (e) {
      // pixel access blocked (file://): a plain green stem instead
      const strip = document.createElement('canvas');
      const sw = Math.max(6, Math.round(t.w * 0.022));
      strip.width = sw; strip.height = 8;
      const g = strip.getContext('2d');
      const gr = g.createLinearGradient(0, 0, sw, 0);
      gr.addColorStop(0, '#4d6a2a'); gr.addColorStop(0.45, '#8aa04c'); gr.addColorStop(1, '#3f5a22');
      g.fillStyle = gr;
      g.fillRect(0, 0, sw, 8);
      return { c: strip, cx: t.sx, w: sw };
    }
  }

  const wrapImgs = {};
  function loadWrap(id) {
    if (id === 'none') {
      if (!wrapImgs.twine) wrapImgs.twine = loadImage('assets/wraps/twine.webp');
      return wrapImgs.twine;
    }
    if (!wrapImgs[id]) {
      wrapImgs[id] = Promise.all([loadImage(`assets/wraps/${id}-back.webp`), loadImage(`assets/wraps/${id}-front.webp`)])
        .then(([back, front]) => ({ back, front, meta: META.wraps[id] }));
    }
    return wrapImgs[id];
  }

  // ------------------------------------------------------------- state
  let t = 0; // seconds
  let uid = 1;
  const flowers = [];
  const sparkles = [];
  const state = { wrap: 'ivory', note: { to: '', msg: '', from: '' }, mode: 'build' };
  const wrapFade = { from: null, to: null, mix: 1, start: 0 };
  const wrapLoaded = {};

  const ROLE_Z = { green: -2.2, filler: -1.6, accent: -1.1, secondary: 0, focal: 0.3 };
  const ROLE_AREA = { green: 0.62, filler: 0.62, accent: 0.55, secondary: 0.95, focal: 1 };

  // Bouquet size from what is in it (cm).
  function bouquetRadius() {
    let a = 0;
    for (const f of flowers) {
      const tp = TYPES[f.type];
      if (f.leaving || !tp.ready) continue; // photo still loading: size not known yet
      const r = tp.r * ROLE_AREA[tp.role];
      a += r * r;
    }
    return Math.max(9, Math.min(42, Math.sqrt(a) * 1.0 + 3));
  }

  // Wrap geometry in bouquet space (binding point at 0,0).
  function wrapGeometry(id, Rb) {
    const w = wrapLoaded[id];
    if (!w || id === 'none') return null;
    const [W, H] = w.meta.size;
    const scale = (1.95 * Rb) / W; // cm per px: blooms overflow the paper a little, like a real bouquet
    return {
      w, W, H, scale,
      top: -w.meta.tie * H * scale,
      bottom: (1 - w.meta.tie) * H * scale,
      half: (W / 2) * scale,
      rim: w.meta.rim.map(([fx, fy]) => [(fx - 0.5) * W * scale, (fy - w.meta.tie) * H * scale]),
    };
  }
  const rimY = (geo, x) => {
    const r = geo.rim;
    if (x <= r[0][0]) return r[0][1];
    for (let i = 1; i < r.length; i++) {
      if (x <= r[i][0]) {
        const k = (x - r[i - 1][0]) / (r[i][0] - r[i - 1][0]);
        return r[i - 1][1] + (r[i][1] - r[i - 1][1]) * k;
      }
    }
    return r[r.length - 1][1];
  };

  let layout = { Rb: 12, D: 20, geo: null };
  function updateLayout() {
    const Rb = bouquetRadius();
    const geo = wrapGeometry(state.wrap, Rb);
    // dome centre: above the paper's front rim when wrapped, lower when hand-tied
    const D = geo ? -rimY(geo, 0) + 0.74 * Rb : 1.2 * Rb + 7;
    layout = { Rb, D, geo };
  }

  // ------------------------------------------------------------ layout physics
  function roleTarget(f, Rb, D) {
    const tp = TYPES[f.type];
    const cx = 0, cy = -D;
    const dx = f.pos.x - cx, dy = f.pos.y - cy;
    const d = Math.hypot(dx, dy) || 1;
    if (tp.role === 'focal') return [cx + dx * 0.15, cy + dy * 0.15, 3.0];
    if (tp.role === 'secondary') return [cx + dx * 0.35, cy + dy * 0.35, 1.6];
    // ring roles: sit near the edge of the dome, accents prefer the top
    let ux = dx / d, uy = dy / d;
    if (tp.role === 'accent' && uy > -0.15) { uy = -0.15; const n = Math.hypot(ux, uy); ux /= n; uy /= n; }
    if (uy > 0.55) { uy = 0.55; const n = Math.hypot(ux, uy); ux /= n; uy /= n; }
    const ring = tp.role === 'accent' ? 0.95 : 0.82;
    return [cx + ux * Rb * ring, cy + uy * Rb * ring, 2.2];
  }

  function simulate(dt) {
    updateLayout();
    const { Rb, D, geo } = layout;
    const live = flowers.filter((f) => !f.leaving && TYPES[f.type].ready);
    for (const f of live) { f.fx = 0; f.fy = 0; }
    for (const f of live) {
      if (f.dragging) continue;
      const tp = TYPES[f.type];
      const [tx, ty, k] = roleTarget(f, Rb, D);
      const pull = f.home ? 0.6 : 1;
      f.fx += (tx - f.pos.x) * k * pull;
      f.fy += (ty - f.pos.y) * k * pull;
      if (f.home) { f.fx += (f.home.x - f.pos.x) * 10; f.fy += (f.home.y - f.pos.y) * 10; }
      // stay inside a natural fan above the binding
      const ang = Math.atan2(f.pos.x, -f.pos.y);
      const lim = 1.05;
      if (Math.abs(ang) > lim) f.fx -= Math.sign(ang) * (Math.abs(ang) - lim) * 120;
      // blooms stay above the paper's front edge
      if (geo) {
        const ry = rimY(geo, f.pos.x) - tp.rv * 0.55;
        if (f.pos.y > ry) f.fy -= (f.pos.y - ry) * 30;
      } else if (f.pos.y > -D * 0.45) f.fy -= (f.pos.y + D * 0.45) * 20;
    }
    // gentle collisions: real bouquets touch and overlap a little
    for (let i = 0; i < live.length; i++) {
      const a = live[i], ta = TYPES[a.type];
      for (let j = i + 1; j < live.length; j++) {
        const b = live[j], tb = TYPES[b.type];
        const soft = ta.role === 'focal' && tb.role === 'focal' ? 0.86 : ta.role === 'focal' || tb.role === 'focal' ? 0.66 : 0.55;
        const min = (ta.r + tb.r) * soft;
        let dx = b.pos.x - a.pos.x, dy = (b.pos.y - a.pos.y) * 1.12;
        let d = Math.hypot(dx, dy);
        if (d < 1e-3) { dx = Math.random() - 0.5; dy = Math.random() - 0.5; d = 0.5; }
        if (d < min) {
          const push = (min - d) * 60 / d;
          if (!a.dragging) { a.fx -= dx * push; a.fy -= dy * push; }
          if (!b.dragging) { b.fx += dx * push; b.fy += dy * push; }
        }
      }
    }
    const damp = Math.exp(-dt * 7);
    for (const f of live) {
      if (f.dragging) { f.vx = f.vy = 0; continue; }
      f.vx = (f.vx + f.fx * dt) * damp;
      f.vy = (f.vy + f.fy * dt) * damp;
      const sp = Math.hypot(f.vx, f.vy);
      if (sp > 90) { f.vx *= 90 / sp; f.vy *= 90 / sp; }
      f.pos.x += f.vx * dt;
      f.pos.y += f.vy * dt;
    }
    // sway springs
    for (const f of flowers) {
      f.wv += (-26 * f.wa - 3.2 * f.wv) * dt;
      f.wa += f.wv * dt;
      f.wa = Math.max(-0.35, Math.min(0.35, f.wa));
    }
  }

  // Best free spot for a new flower of this type.
  function findSpot(type) {
    updateLayout();
    const { Rb, D } = layout;
    const tp = TYPES[type];
    let best = null, bestScore = Infinity;
    for (let i = 0; i < 24; i++) {
      const a = Math.random() * Math.PI * 2;
      const rr = (tp.role === 'focal' ? 0.45 : tp.role === 'secondary' ? 0.65 : 0.9) * Rb * Math.sqrt(Math.random());
      let x = Math.cos(a) * rr, y = -D + Math.sin(a) * rr * 0.9;
      if (tp.role === 'accent') y = -D - Math.abs(Math.sin(a)) * Rb * 0.8;
      let score = 0;
      for (const f of flowers) {
        const o = TYPES[f.type];
        if (f.leaving || !o.ready) continue;
        const d = Math.hypot(f.pos.x - x, f.pos.y - y);
        const min = (o.r + tp.r) * 0.8;
        if (d < min) score += (min - d) * (min - d);
      }
      score += Math.hypot(x, y + D) * (tp.role === 'focal' ? 0.15 : 0.02);
      if (score < bestScore) { bestScore = score; best = { x, y }; }
    }
    return best;
  }

  // ------------------------------------------------------------- camera
  const view = { W: 1, H: 1, dpr: 1, stage: { x: 0, y: 0, w: 1, h: 1 } };
  const cam = { S: 8, ox: 0, oy: 0, ready: false };

  function resize() {
    view.W = window.innerWidth;
    view.H = window.innerHeight;
    view.dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(view.W * view.dpr);
    canvas.height = Math.round(view.H * view.dpr);
    updateStage();
  }
  function updateStage() {
    const panel = $('#panel');
    const top = state.mode === 'receive' ? 120 : 64;
    if (state.mode === 'receive') {
      view.stage = { x: 0, y: top, w: view.W, h: view.H - top - (view.W >= 900 ? 150 : 200) };
    } else if (view.W >= 900) {
      const pw = document.body.classList.contains('collapsed') ? 0 : panel.offsetWidth;
      view.stage = { x: 0, y: top, w: view.W - pw, h: view.H - top - 12 };
    } else {
      const ph = document.body.classList.contains('collapsed') ? 64 : panel.offsetHeight;
      view.stage = { x: 0, y: top, w: view.W, h: view.H - top - ph - 6 };
    }
  }

  function fitTarget(stage, list) {
    const { Rb, D, geo } = layout;
    let minX = -11, maxX = 11, minY = -Math.max(30, D + Rb * 0.6), maxY = 0;
    for (const f of list) {
      if (f.leaving) continue;
      const tp = TYPES[f.type];
      if (!tp.ready) continue;
      minX = Math.min(minX, f.pos.x - tp.r);
      maxX = Math.max(maxX, f.pos.x + tp.r);
      minY = Math.min(minY, f.pos.y - tp.rv * 1.1);
    }
    if (geo) {
      minX = Math.min(minX, -geo.half);
      maxX = Math.max(maxX, geo.half);
      minY = Math.min(minY, geo.top);
    }
    const hw = Math.max(-minX, maxX);
    const S = Math.min(stage.w * 0.88 / (2 * hw), stage.h * 0.94 / (maxY - minY));
    return { S, ox: stage.x + stage.w / 2, oy: stage.y + stage.h * 0.97 - maxY * S, minY };
  }

  // ------------------------------------------------------------- drawing
  function drawFlower(g, f, c, opt) {
    const tp = TYPES[f.type];
    if (!tp.ready) return;
    const p = f.draw;
    const sc = f.scale * f.size;
    const k = tp.k * sc;
    // stem from the bloom down to the binding point (0, 0)
    const want = Math.atan2(-p.x, -p.y);
    const rot = tp.stemAngle - want;
    const X = c.ox + p.x * c.S, Y = c.oy + p.y * c.S;
    const s = k * c.S;
    const alpha = f.alpha;
    if (alpha <= 0.01) return;
    // shadow on whatever is behind
    if (!opt.noShadow) {
      g.save();
      g.globalAlpha = 0.34 * alpha * f.appearK;
      g.translate(X + 0.5 * c.S, Y + 1.1 * c.S);
      g.rotate(rot);
      g.scale(s, s);
      g.translate(-tp.hx, -tp.hy);
      g.drawImage(tp.shadow, -2 * tp.shadowScale, -2 * tp.shadowScale, tp.shadow.width * tp.shadowScale, tp.shadow.height * tp.shadowScale);
      g.restore();
    }
    g.save();
    g.globalAlpha = alpha;
    g.translate(X, Y);
    g.rotate(rot);
    g.scale(s, s);
    g.translate(-tp.hx, -tp.hy);
    // lengthen the stem if it does not reach the binding (+ a bit below it)
    const reach = Math.hypot(p.x, p.y) / k + (state.wrap === 'none' ? f.below : 4) / k;
    const ext = reach - tp.stemLen;
    if (ext > 0 && f.appear >= 1) {
      g.save();
      g.translate(tp.sx, tp.sy);
      g.rotate(-tp.stemAngle);
      g.drawImage(tp.strip.c, -tp.strip.w / 2, -8, tp.strip.w, ext + 8);
      g.restore();
    }
    g.drawImage(tp.img, 0, 0);
    g.restore();
  }

  function drawWrap(g, c, layer, id, alpha) {
    if (alpha <= 0.01) return;
    if (id === 'none') {
      if (layer !== 'front' || !wrapLoaded.none) return;
      const im = wrapLoaded.none;
      const n = flowers.filter((f) => !f.leaving).length;
      const wcm = Math.max(5, Math.min(11, 4 + n * 0.45));
      const s = (wcm * c.S) / im.naturalWidth;
      g.save();
      g.globalAlpha = alpha;
      g.translate(c.ox, c.oy);
      g.scale(s, s);
      g.drawImage(im, -im.naturalWidth / 2, -im.naturalHeight * 0.42);
      g.restore();
      return;
    }
    const geo = wrapGeometry(id, layout.Rb);
    if (!geo) return;
    const im = layer === 'back' ? geo.w.back : geo.w.front;
    g.save();
    g.globalAlpha = alpha;
    g.translate(c.ox, c.oy);
    g.scale(geo.scale * c.S, geo.scale * c.S);
    g.drawImage(im, -geo.W / 2, -geo.w.meta.tie * geo.H);
    g.restore();
  }

  let wrapPresence = 0; // the paper only appears once there are flowers to wrap
  function render(g, c, opt) {
    opt = opt || {};
    const list = flowers.slice().sort((a, b) => a.z - b.z);
    const wf = wrapFade;
    const mix = wf.mix * (opt.full ? 1 : wrapPresence);
    const fromA = (1 - wf.mix) * (opt.full ? 1 : wrapPresence);
    if (wf.from && wf.mix < 1) drawWrap(g, c, 'back', wf.from, fromA);
    drawWrap(g, c, 'back', state.wrap, mix);
    for (const f of list) if (!f.flying) drawFlower(g, f, c, opt);
    if (wf.from && wf.mix < 1) drawWrap(g, c, 'front', wf.from, fromA);
    drawWrap(g, c, 'front', state.wrap, mix);
    for (const f of list) if (f.flying) drawFlower(g, f, c, opt); // flowers on their way in stay on top
    if (!opt.noSparkles && sparkles.length) {
      g.save();
      g.globalCompositeOperation = 'lighter';
      for (const s of sparkles) {
        const a = Math.max(0, 1 - (t - s.born) / s.life);
        const x = c.ox + s.x * c.S, y = c.oy + s.y * c.S;
        const r = s.r * c.S * 0.25 + 1.5;
        const gr = g.createRadialGradient(x, y, 0, x, y, r * 3);
        gr.addColorStop(0, `rgba(255,236,190,${0.8 * a})`);
        gr.addColorStop(1, 'rgba(255,236,190,0)');
        g.fillStyle = gr;
        g.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
      }
      g.restore();
    }
  }

  // ------------------------------------------------------------- frame
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    t += dt;
    simulate(dt);

    // camera follows the bouquet smoothly
    const target = fitTarget(view.stage, flowers);
    if (!isFinite(target.S) || !isFinite(target.oy)) { target.S = cam.S; target.ox = cam.ox; target.oy = cam.oy; }
    if (!cam.ready) { Object.assign(cam, target); cam.ready = true; }
    const e = 1 - Math.exp(-dt * 3.2);
    cam.S += (target.S - cam.S) * e;
    cam.ox += (target.ox - cam.ox) * e;
    cam.oy += (target.oy - cam.oy) * e;

    if (wrapFade.mix < 1) wrapFade.mix = Math.max(0, Math.min(1, (t - wrapFade.start) / 0.6));
    const hasFlowers = flowers.some((f) => !f.leaving && t >= f.born);
    wrapPresence += ((hasFlowers ? 1 : 0) - wrapPresence) * (1 - Math.exp(-dt * 4));

    const { Rb, D } = layout;
    for (const f of flowers) {
      const tp = TYPES[f.type];
      // fly-in: from the card, along a soft arc
      if (f.appear < 1) f.appear = Math.max(0, Math.min(1, (t - f.born) / f.flight));
      const a = f.appear;
      const ease = 1 - Math.pow(1 - a, 3);
      f.flying = a < 0.72; // for the last part of the flight the stem slides into the wrap
      f.appearK = ease;
      const idle = reduced ? 0 : 0.009 * Math.sin(t * 0.7 + f.ph) + 0.006 * Math.sin(t * 1.27 + f.ph * 1.7);
      const ang = idle + f.wa;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const px = f.pos.x * ca - f.pos.y * sa, py = f.pos.x * sa + f.pos.y * ca;
      if (a < 1) {
        const sx = f.from.x, sy = f.from.y;
        f.draw = { x: sx + (px - sx) * ease, y: sy + (py - sy) * ease - Math.sin(a * Math.PI) * Rb * 0.25 };
        f.scale = 0.35 + 0.65 * ease;
      } else {
        f.draw = { x: px, y: py };
        f.scale = 1;
      }
      f.alpha = t < f.born ? 0 : 1; // still loading its photo
      if (f.leaving) {
        const k = Math.min(1, (t - f.leaving) / 0.55);
        f.alpha = 1 - k;
        f.draw.y += k * k * 14;
        f.draw.x += f.tossX * k;
      }
      f.z = ROLE_Z[tp.role] + (f.pos.y + D) / Rb + f.zj + (f.dragging ? 50 : 0);
    }
    for (let i = flowers.length - 1; i >= 0; i--) {
      if (flowers[i].leaving && t - flowers[i].leaving > 0.6) flowers.splice(i, 1);
    }
    for (let i = sparkles.length - 1; i >= 0; i--) {
      const s = sparkles[i];
      s.x += s.vx * dt; s.y += s.vy * dt; s.vy -= 2 * dt;
      if (t - s.born > s.life) sparkles.splice(i, 1);
    }

    ctx.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    ctx.clearRect(0, 0, view.W, view.H);
    render(ctx, cam);
    placeCard();
    requestAnimationFrame(frame);
  }

  // ------------------------------------------------------------- actions
  function screenToCm(x, y) { return { x: (x - cam.ox) / cam.S, y: (y - cam.oy) / cam.S }; }

  function addFlower(type, opt) {
    opt = opt || {};
    const live = flowers.filter((f) => !f.leaving);
    if (live.length >= MAX_STEMS) { toast('A bouquet this full is perfect already'); return null; }
    if (live.filter((f) => f.type === type).length >= MAX_PER) { toast(`That is plenty of ${TYPES[type].name.toLowerCase()}s`); return null; }
    const f = {
      uid: uid++, type,
      pos: { x: 0, y: -20 }, vx: 0, vy: 0, fx: 0, fy: 0,
      home: opt.home || null,
      wa: 0, wv: 0,
      ph: Math.random() * 6.28, zj: Math.random() * 0.25,
      size: 0.93 + Math.random() * 0.14,
      below: 9 + Math.random() * 6,
      tossX: 0,
      born: t + 9999, appear: 0, flight: opt.instant ? 0.001 : 0.85 + Math.random() * 0.2,
      from: { x: 0, y: 10 }, draw: { x: 0, y: 0 }, scale: 1, alpha: 0, appearK: 0, z: 0,
      leaving: 0, dragging: false, flying: false,
    };
    flowers.push(f);
    loadType(type).then(() => {
      f.pos = opt.home ? { x: opt.home.x, y: opt.home.y } : findSpot(type);
      f.from = opt.fromScreen ? screenToCm(opt.fromScreen.x, opt.fromScreen.y) : { x: f.pos.x * 0.3, y: 12 };
      f.born = t;
      if (opt.instant) f.appear = 1;
      onChange();
    });
    onChange();
    return f;
  }

  function removeFlower(f, toss) {
    if (!f || f.leaving) return;
    f.leaving = t;
    f.tossX = toss || 0;
    onChange();
  }

  function removeOne(type) {
    for (let i = flowers.length - 1; i >= 0; i--) {
      if (flowers[i].type === type && !flowers[i].leaving) { removeFlower(flowers[i]); return; }
    }
  }

  function clearAll(instant) {
    for (const f of flowers) if (!f.leaving) { f.leaving = instant ? t - 1 : t; }
    onChange();
  }

  function setWrap(id) {
    if (id === state.wrap) return;
    loadWrap(id).then((w) => {
      wrapLoaded[id] = w;
      wrapFade.from = state.wrap;
      wrapFade.to = id;
      wrapFade.mix = 0;
      wrapFade.start = t;
      state.wrap = id;
      document.querySelectorAll('.wcard').forEach((el) => el.classList.toggle('on', el.dataset.id === id));
      onChange();
    });
  }

  function rearrange() {
    for (const f of flowers) {
      if (f.leaving) continue;
      f.home = null;
      const s = findSpot(f.type);
      f.pos.x = (f.pos.x + s.x) / 2; f.pos.y = (f.pos.y + s.y) / 2;
      f.vx = (Math.random() - 0.5) * 30; f.vy = (Math.random() - 0.5) * 30;
    }
    onChange();
  }

  function applyPreset(p, fromScreen) {
    clearAll(true);
    setWrap(p.wrap);
    let i = 0;
    const queue = [];
    p.flowers.forEach(([id, n]) => { for (let k = 0; k < n; k++) queue.push(id); });
    // focal flowers first, then the rest, like a florist would
    queue.sort((a, b) => ROLE_Z[TYPES[b.type ? b.type : b].role] - ROLE_Z[TYPES[a.type ? a.type : a].role]);
    Promise.all([...new Set(queue)].map(loadType)).then(() => {
      for (const id of queue) setTimeout(() => addFlower(id, { fromScreen }), 110 * i++);
    });
  }

  function sparkleAt(x, y, n) {
    for (let i = 0; i < n; i++) {
      sparkles.push({ x: x + (Math.random() - 0.5) * 6, y: y + (Math.random() - 0.5) * 6, vx: (Math.random() - 0.5) * 6, vy: -2 - Math.random() * 5, r: 1 + Math.random() * 2, born: t, life: 0.8 + Math.random() * 0.8 });
    }
  }

  let toastTimer = 0;
  function toast(html) {
    const el = $('#toast');
    el.innerHTML = html;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  // ------------------------------------------------------------- touch on the bouquet
  function hitTest(x, y) {
    const list = flowers.filter((f) => !f.leaving && f.appear >= 1 && TYPES[f.type].ready).sort((a, b) => b.z - a.z);
    for (const f of list) {
      const tp = TYPES[f.type];
      const X = cam.ox + f.draw.x * cam.S, Y = cam.oy + f.draw.y * cam.S;
      const rx = tp.r * f.size * cam.S, ry = tp.rv * f.size * cam.S;
      const dx = (x - X) / rx, dy = (y - Y) / ry;
      if (dx * dx + dy * dy < 1) return f;
    }
    return null;
  }

  const pointers = new Map();
  canvas.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    const f = state.mode === 'build' ? hitTest(e.clientX, e.clientY) : hitTest(e.clientX, e.clientY);
    const p = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t0: performance.now(), moved: 0, f };
    if (f && state.mode === 'build') {
      const c = screenToCm(e.clientX, e.clientY);
      p.offx = f.pos.x - c.x; p.offy = f.pos.y - c.y;
    }
    pointers.set(e.pointerId, p);
  }, { passive: false });
  window.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.moved += Math.hypot(dx, dy);
    p.x = e.clientX; p.y = e.clientY;
    if (p.f && state.mode === 'build' && p.moved > 6) {
      p.f.dragging = true;
      const c = screenToCm(e.clientX, e.clientY);
      p.f.pos.x = c.x + p.offx; p.f.pos.y = c.y + p.offy;
      return;
    }
    // brushing across the bouquet: a breeze
    for (const f of flowers) {
      const X = cam.ox + f.draw.x * cam.S, Y = cam.oy + f.draw.y * cam.S;
      const d = Math.hypot(e.clientX - X, e.clientY - Y);
      const R = (TYPES[f.type].r + 6) * cam.S;
      if (d < R) f.wv += (dx / Math.max(200, view.stage.w)) * 3.2 * (1 - d / R);
    }
  }, { passive: false });
  const release = (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    pointers.delete(e.pointerId);
    const f = p.f;
    const quick = performance.now() - p.t0 < 320 && p.moved < 8;
    if (f && f.dragging) {
      f.dragging = false;
      const { Rb, D } = layout;
      const d = Math.hypot(f.pos.x, f.pos.y + D);
      const panelEl = $('#panel').getBoundingClientRect();
      const overPanel = state.mode === 'build' && e.clientX >= panelEl.left && e.clientY >= panelEl.top && !document.body.classList.contains('collapsed');
      if (overPanel || d > Rb * 2.1) {
        removeFlower(f, (f.pos.x > 0 ? 1 : -1) * 10);
        toast(`${TYPES[f.type].name} set aside`);
      } else {
        f.home = { x: f.pos.x, y: f.pos.y };
        onChange();
      }
    } else if (f && quick) {
      const tp = TYPES[f.type];
      f.wv += (Math.random() < 0.5 ? -1 : 1) * 0.5;
      sparkleAt(f.pos.x, f.pos.y, 10);
      toast(`${tp.name} · <em>${tp.meaning}</em>`);
    }
  };
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  ['gesturestart', 'gesturechange', 'dblclick'].forEach((n) => document.addEventListener(n, (e) => e.preventDefault(), { passive: false }));

  // ------------------------------------------------------------- the note card
  const card = $('#card');
  function placeCard() {
    const n = state.note;
    const has = !!(n.to || n.msg || n.from);
    const noteTab = $('#tab-note').classList.contains('on');
    const show = has && flowers.some((f) => !f.leaving) && (state.mode === 'receive' ? cardRevealed : noteTab || document.body.classList.contains('collapsed'));
    card.classList.toggle('show', show);
    if (!show) return;
    const { Rb } = layout;
    const cw = card.offsetWidth, ch = card.offsetHeight;
    let x = cam.ox + Rb * 0.25 * cam.S;
    let y = cam.oy - Rb * (state.mode === 'receive' ? 1.25 : 0.9) * cam.S;
    x = Math.min(view.W - cw - 10, Math.max(10, x));
    y = Math.min(view.stage.y + view.stage.h - ch, Math.max(view.stage.y, y));
    const sway = Math.sin(t * 0.8) * 1.2;
    card.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(-6 + sway).toFixed(2)}deg)`;
  }
  function fillCard() {
    const n = state.note;
    card.querySelector('.to').textContent = n.to ? `Dear ${n.to},` : '';
    card.querySelector('.msg').textContent = n.msg || '';
    card.querySelector('.from').textContent = n.from ? `— ${n.from}` : '';
  }

  // ------------------------------------------------------------- UI
  function buildUI() {
    const list = $('#flower-list');
    for (const f of C.flowers) {
      const el = document.createElement('div');
      el.className = 'fcard';
      el.dataset.id = f.id;
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', `Add ${f.name}`);
      el.innerHTML = `<span class="ph"><img src="assets/flowers/${f.id}-thumb.webp" alt="" loading="lazy" decoding="async"></span>
        <span class="nm">${f.name}</span><span class="mn">${f.meaning}</span>
        <span class="badge">0</span><button class="minus" aria-label="Remove one ${f.name}">−</button>`;
      el.addEventListener('click', (e) => {
        if (e.target.classList.contains('minus')) { removeOne(f.id); return; }
        const r = el.querySelector('.ph').getBoundingClientRect();
        const added = addFlower(f.id, { fromScreen: { x: r.left + r.width / 2, y: r.top + r.height / 2 } });
        if (added) toast(`${f.name} · <em>${f.meaning}</em>`);
      });
      list.appendChild(el);
    }
    const wl = $('#wrap-list');
    for (const w of C.wraps) {
      const el = document.createElement('button');
      el.className = 'wcard' + (w.id === state.wrap ? ' on' : '');
      el.dataset.id = w.id;
      const thumb = w.id === 'none' ? 'assets/wraps/twine.webp' : `assets/wraps/${w.id}-thumb.webp`;
      el.innerHTML = `<span class="ph"><img src="${thumb}" alt="" loading="lazy"></span><span class="nm">${w.name}</span><span class="mn">${w.note}</span>`;
      el.addEventListener('click', () => setWrap(w.id));
      wl.appendChild(el);
    }
    const pr = $('#presets');
    C.presets.forEach((p) => {
      const b = document.createElement('button');
      b.className = 'chip';
      b.textContent = p.name;
      b.addEventListener('click', () => applyPreset(p, { x: view.W / 2, y: view.H }));
      pr.appendChild(b);
    });
    document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => {
      document.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
      document.querySelectorAll('.tab').forEach((x) => x.classList.toggle('on', x.id === 'tab-' + b.dataset.tab));
      if (document.body.classList.contains('collapsed')) toggleCollapsed(false);
    }));
    $('#btn-arrange').addEventListener('click', () => { rearrange(); toast('Rearranged'); });
    $('#btn-clear').addEventListener('click', () => { clearAll(); toast('A fresh start'); });
    $('#btn-view').addEventListener('click', () => toggleCollapsed());
    $('#grip').addEventListener('click', () => toggleCollapsed());
    let lastPreset = -1;
    $('#btn-surprise').addEventListener('click', () => {
      let i;
      do { i = Math.floor(Math.random() * C.presets.length); } while (i === lastPreset && C.presets.length > 1);
      lastPreset = i;
      applyPreset(C.presets[i], { x: view.W / 2, y: view.H });
      toast(`<em>${C.presets[i].name}</em>`);
    });
    for (const k of ['to', 'msg', 'from']) {
      const el = $('#note-' + k);
      el.addEventListener('input', () => { state.note[k] = el.value; fillCard(); onChange(); });
    }
    $('#btn-send').addEventListener('click', openSend);
    $('#btn-close').addEventListener('click', () => $('#send').classList.remove('show'));
    $('#send').addEventListener('click', (e) => { if (e.target.id === 'send') $('#send').classList.remove('show'); });
    $('#btn-share').addEventListener('click', shareLink);
    $('#btn-save').addEventListener('click', saveImage);
    $('#btn-preview').addEventListener('click', () => { $('#send').classList.remove('show'); location.hash = 'b=' + encodeState(); });
    $('#btn-replay').addEventListener('click', () => startReceive(decodeState(location.hash.slice(3))));
  }

  function toggleCollapsed(force) {
    const on = force === undefined ? !document.body.classList.contains('collapsed') : force;
    document.body.classList.toggle('collapsed', on);
    setTimeout(updateStage, 20);
    setTimeout(updateStage, 520);
  }

  let saveTimer = 0;
  function onChange() {
    const live = flowers.filter((f) => !f.leaving);
    const counts = {};
    live.forEach((f) => { counts[f.type] = (counts[f.type] || 0) + 1; });
    document.querySelectorAll('.fcard').forEach((el) => {
      const n = counts[el.dataset.id] || 0;
      el.classList.toggle('has', n > 0);
      el.querySelector('.badge').textContent = n;
    });
    $('#count').textContent = live.length ? `${live.length} stem${live.length > 1 ? 's' : ''}` : 'no stems yet';
    $('#empty').classList.toggle('hidden', live.length > 0 || state.mode !== 'build');
    if (state.mode === 'build') {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => { try { localStorage.setItem('bouquet-draft', encodeState()); } catch (_) {} }, 400);
    }
  }

  // ------------------------------------------------------------- sharing
  function b64url(str) {
    const bytes = new TextEncoder().encode(str);
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function unb64url(s) {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  }
  function encodeState() {
    const f = flowers.filter((x) => !x.leaving && TYPES[x.type].ready).map((x) => [TYPES[x.type].index, Math.round(x.pos.x * 2) / 2, Math.round(x.pos.y * 2) / 2]);
    return b64url(JSON.stringify({ v: 1, w: WRAPS[state.wrap].index, f, n: [state.note.to, state.note.msg, state.note.from] }));
  }
  function decodeState(s) {
    try {
      const d = JSON.parse(unb64url(s));
      return {
        wrap: (C.wraps[d.w] || C.wraps[0]).id,
        flowers: (d.f || []).filter((x) => C.flowers[x[0]]).slice(0, MAX_STEMS).map((x) => ({ type: C.flowers[x[0]].id, x: +x[1], y: +x[2] })),
        note: { to: String(d.n?.[0] || '').slice(0, 30), msg: String(d.n?.[1] || '').slice(0, 160), from: String(d.n?.[2] || '').slice(0, 30) },
      };
    } catch (e) { return null; }
  }
  const shareUrl = () => location.href.split('#')[0] + '#b=' + encodeState();

  function openSend() {
    const live = flowers.filter((f) => !f.leaving);
    if (!live.length) { toast('Pick a few flowers first'); return; }
    const kinds = [...new Set(live.map((f) => f.type))].map((id) => TYPES[id].meaning.split(' & ')[0]);
    $('#send-sub').textContent = `${live.length} stems that say ${listWords(kinds.slice(0, 4))}`;
    $('#send').classList.add('show');
  }
  const listWords = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);

  async function shareLink() {
    const url = shareUrl();
    const to = state.note.to ? ` for ${state.note.to}` : '';
    try {
      if (navigator.share) { await navigator.share({ title: `A bouquet${to}`, text: 'I picked these flowers for you', url }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); toast('Link copied — paste it anywhere'); } catch (e) { prompt('Copy this link', url); }
  }

  async function saveImage() {
    const W = 1080, H = 1350;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    const bg = g.createRadialGradient(W / 2, H * 0.38, 0, W / 2, H * 0.38, H * 0.8);
    bg.addColorStop(0, '#2a1d17'); bg.addColorStop(0.5, '#140e0c'); bg.addColorStop(1, '#070505');
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    const has = state.note.to || state.note.msg || state.note.from;
    const fit = fitTarget({ x: 40, y: 60, w: W - 80, h: H - (has ? 300 : 120) }, flowers);
    render(g, fit, { noSparkles: true, full: true });
    try { await document.fonts.load('600 40px Caveat'); } catch (_) {}
    if (has) {
      g.save();
      g.translate(W / 2, H - 175);
      g.rotate(-0.03);
      g.fillStyle = '#f7ecdc';
      g.shadowColor = 'rgba(0,0,0,0.45)'; g.shadowBlur = 24; g.shadowOffsetY = 8;
      g.fillRect(-300, -95, 600, 190);
      g.shadowColor = 'transparent';
      g.fillStyle = '#3b2a22';
      g.textAlign = 'center';
      g.font = '600 40px Caveat, cursive';
      if (state.note.to) g.fillText(`Dear ${state.note.to},`, 0, -40);
      g.font = '500 36px Caveat, cursive';
      wrapText(g, state.note.msg || '', 540).slice(0, 2).forEach((line, i) => g.fillText(line, 0, 6 + i * 38));
      if (state.note.from) { g.textAlign = 'right'; g.fillText(`— ${state.note.from}`, 270, 78); }
      g.restore();
    }
    let blob;
    try { blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.92)); } catch (e) { toast('Saving works on the published site'); return; }
    if (!blob) { toast('Saving works on the published site'); return; }
    const file = new File([blob], 'bouquet.jpg', { type: 'image/jpeg' });
    try {
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: 'My bouquet' }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'bouquet.jpg';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
  }
  function wrapText(g, text, max) {
    const words = text.split(/\s+/), lines = [];
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (g.measureText(test).width > max && line) { lines.push(line); line = w; } else line = test;
    }
    if (line) lines.push(line);
    return lines;
  }

  // ------------------------------------------------------------- receiving
  let cardRevealed = false;
  let receiveTimers = [];
  function startReceive(d) {
    if (!d) return;
    receiveTimers.forEach(clearTimeout);
    receiveTimers = [];
    state.mode = 'receive';
    document.body.classList.add('receiving');
    $('#send').classList.remove('show');
    cardRevealed = false;
    document.querySelectorAll('#receive .for, #receive .from, #receive .bottom').forEach((el) => el.classList.remove('show'));
    flowers.length = 0;
    state.note = d.note;
    fillCard();
    $('#r-to').textContent = d.note.to || 'you';
    $('#r-from').textContent = d.note.from ? ` from ${d.note.from}` : '';
    const kinds = [...new Set(d.flowers.map((f) => TYPES[f.type].meaning.split(' & ')[0]))];
    $('#r-meanings').textContent = kinds.length ? `These flowers speak of ${listWords(kinds.slice(0, 5))}.` : '';
    updateStage();
    loadWrap(d.wrap).then((w) => { wrapLoaded[d.wrap] = w; state.wrap = d.wrap; wrapFade.from = null; wrapFade.mix = 0; wrapFade.start = t + 0.6; });
    receiveTimers.push(setTimeout(() => $('#receive .for').classList.add('show'), 300));
    receiveTimers.push(setTimeout(() => $('#receive .from').classList.add('show'), 1100));
    // focal flowers arrive first, then the rest, softly from below
    const order = d.flowers.slice().sort((a, b) => ROLE_Z[TYPES[a.type].role] - ROLE_Z[TYPES[b.type].role]);
    Promise.all([...new Set(order.map((f) => f.type))].map(loadType)).then(() => {
      order.forEach((f, i) => receiveTimers.push(setTimeout(() => addFlower(f.type, { home: { x: f.x, y: f.y }, fromScreen: { x: view.W / 2, y: view.H + 40 } }), 1400 + i * 170)));
      const done = 1400 + order.length * 170 + 900;
      receiveTimers.push(setTimeout(() => { cardRevealed = true; }, done));
      receiveTimers.push(setTimeout(() => $('#receive .bottom').classList.add('show'), done + 900));
    });
  }

  function startBuild() {
    state.mode = 'build';
    document.body.classList.remove('receiving');
    updateStage();
    let restored = null;
    try { const s = localStorage.getItem('bouquet-draft'); if (s) restored = decodeState(s); } catch (_) {}
    if (restored && restored.flowers.length) {
      state.note = restored.note;
      $('#note-to').value = state.note.to; $('#note-msg').value = state.note.msg; $('#note-from').value = state.note.from;
      fillCard();
      loadWrap(restored.wrap).then((w) => {
        wrapLoaded[restored.wrap] = w;
        state.wrap = restored.wrap;
        document.querySelectorAll('.wcard').forEach((el) => el.classList.toggle('on', el.dataset.id === restored.wrap));
      });
      restored.flowers.forEach((f, i) => setTimeout(() => addFlower(f.type, { home: { x: f.x, y: f.y }, fromScreen: { x: view.W / 2, y: view.H } }), 60 * i));
    }
    onChange();
  }

  // ------------------------------------------------------------- start
  buildUI();
  resize();
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 250));
  loadWrap(state.wrap).then((w) => { wrapLoaded[state.wrap] = w; });
  loadWrap('none').then((w) => { wrapLoaded.none = w; });
  const route = () => {
    const h = location.hash;
    if (h.startsWith('#b=')) startReceive(decodeState(h.slice(3)));
    else if (state.mode === 'receive') { flowers.length = 0; startBuild(); }
  };
  window.addEventListener('hashchange', route);
  if (location.hash.startsWith('#b=')) route(); else startBuild();
  // warm the cache with the rest of the flowers once things are calm
  setTimeout(() => C.flowers.forEach((f, i) => setTimeout(() => loadType(f.id), i * 120)), 1500);
  requestAnimationFrame(frame);

  // for automated tests
  window.bouquet = {
    get count() { return flowers.filter((f) => !f.leaving).length; },
    get flowers() { return flowers; },
    get state() { return state; },
    get cam() { return cam; },
    get layout() { return layout; },
    addFlower, applyPreset, setWrap, encodeState, decodeState, rearrange, clearAll, hitTest,
    fit: () => fitTarget(view.stage, flowers), types: TYPES, view,
    presets: C.presets,
  };
})();
