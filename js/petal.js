// Paints one petal (or bud / leaf) into its own offscreen canvas.
// The petal points along +x from its base at (0,0). Painting happens once
// (and again on resize); the animation only moves these images around.
(function (F) {
  F.PALETTES = {
    lily: {
      grad: [[0, '#5e0824'], [0.14, '#a00e40'], [0.45, '#d8164f'], [0.8, '#d01650'], [1, '#b81248']],
      rib: ['#d9e45c', '#f0a030', 'rgba(235,80,40,0)'],
      ribLen: 0.55,
      rim: '255,218,232',
      rimStrength: 1.1,
      hair: '255,238,246',
      hairDensity: 2.4,
      hairLen: 1.35,
      mottle: '80,0,25',
      glow: 'rgba(255,170,210,0.7)',
      vein: '110,0,38',
      fold: 0.28,
      baseShade: '70,0,25',
      spots: [
        { c: '80,0,24', n: 9, r: [0.6, 4.2], t: [0.05, 0.85] },
        { c: '235,120,40', n: 0.8, r: [0.4, 1.3], t: [0.03, 0.3], mid: true },
      ],
    },
    wilted: {
      grad: [[0, '#8a6a1c'], [0.22, '#dcb93a'], [0.55, '#f0d048'], [0.85, '#d89a50'], [1, '#b0605a']],
      rib: ['#b8c844', '#e0b848', 'rgba(210,150,70,0)'],
      ribLen: 0.7,
      rim: '210,120,120',
      rimStrength: 1,
      hair: '255,228,205',
      hairDensity: 1.6,
      mottle: '140,80,40',
      glow: 'rgba(240,190,150,0.35)',
      vein: '120,70,30',
      fold: 0.25,
      spots: [{ c: '115,60,30', n: 2.5, r: [0.4, 2.2], t: [0.1, 0.95] }],
    },
    bud: {
      grad: [[0, '#2f5a1a'], [0.35, '#5f8d2c'], [0.75, '#a9bf44'], [1, '#c8cf55']],
      rib: null,
      rim: '220,240,170',
      rimStrength: 0.55,
      hair: '235,250,200',
      hairDensity: 0.5,
      glow: 'rgba(200,240,140,0.25)',
      vein: '30,60,15',
      fold: 0.18,
      spots: [
        { c: '30,62,14', n: 9, r: [0.4, 1.4], t: [0.02, 0.98] },
        { c: '232,236,95', n: 7, r: [0.4, 1.3], t: [0.2, 0.98] },
      ],
    },
    leaf: {
      grad: [[0, '#163a14'], [0.4, '#2c6a26'], [1, '#3f8a32']],
      rib: null,
      rim: '140,200,120',
      rimStrength: 0.35,
      hair: '190,235,170',
      hairDensity: 0.25,
      glow: 'rgba(120,200,110,0.15)',
      vein: '10,40,10',
      fold: 0.22,
      spots: [{ c: '90,150,60', n: 2, r: [0.3, 0.9], t: [0.05, 0.95] }],
    },
  };

  // Build the petal outline. p: { L, W, bend, hook, wpos, ruffle, asym, base, seed }
  F.petalGeometry = function (p) {
    const N = 64;
    const L = p.L;
    const W = p.W;
    const pw = Math.log(0.5) / Math.log(p.wpos || 0.42);
    const base = p.base == null ? 0.1 : p.base;
    const center = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const hookT = Math.max(0, t - 0.7) / 0.3;
      center.push({
        t,
        x: t * L,
        y: (p.bend || 0) * L * Math.pow(t, 2.2) + (p.hook || 0) * L * hookT * hookT,
      });
    }
    const left = [];
    const right = [];
    for (let i = 0; i <= N; i++) {
      const a = center[Math.max(0, i - 1)];
      const b = center[Math.min(N, i + 1)];
      let tx = b.x - a.x;
      let ty = b.y - a.y;
      const l = Math.hypot(tx, ty) || 1;
      tx /= l;
      ty /= l;
      const c = center[i];
      const t = c.t;
      c.tx = tx; c.ty = ty; c.nx = -ty; c.ny = tx;
      let s = Math.pow(Math.sin(Math.PI * Math.pow(t, pw)), p.shape || 1.35);
      if (p.blunt && t > 0.82) {
        // round the tip off a little instead of a sharp point
        const s82 = Math.pow(Math.sin(Math.PI * Math.pow(0.82, pw)), p.shape || 1.35);
        const u = (t - 0.82) / 0.18;
        s = F.lerp(s, s82 * Math.sqrt(Math.max(0, 1 - u * u)), p.blunt);
      }
      const w = W * (base * (1 - t) + (1 - base) * s) * 0.5;
      c.w = w;
      const rf1 = 1 + (p.ruffle || 0) * (F.noise1(t * 7 + p.seed) * 2 - 1) * t;
      const rf2 = 1 + (p.ruffle || 0) * (F.noise1(t * 7 + p.seed + 31) * 2 - 1) * t;
      const a1 = 1 + (p.asym || 0);
      const a2 = 1 - (p.asym || 0);
      left.push({ x: c.x + c.nx * w * rf1 * a1, y: c.y + c.ny * w * rf1 * a1, t, nx: c.nx, ny: c.ny, c });
      right.push({ x: c.x - c.nx * w * rf2 * a2, y: c.y - c.ny * w * rf2 * a2, t, nx: -c.nx, ny: -c.ny, c });
    }
    const outline = left.concat(right.slice().reverse());
    return { center, left, right, outline, L, W };
  };

  function tracePath(ctx, pts) {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const q = pts[i];
      if (i) ctx.lineTo(q.x, q.y);
      else ctx.moveTo(q.x, q.y);
    }
    ctx.closePath();
  }

  function strokeCenter(ctx, center, t0, t1, offset) {
    ctx.beginPath();
    let first = true;
    for (const c of center) {
      if (c.t < t0 || c.t > t1) continue;
      const x = c.x + c.nx * c.w * (offset || 0);
      const y = c.y + c.ny * c.w * (offset || 0);
      if (first) { ctx.moveTo(x, y); first = false; } else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Returns { canvas, ox, oy, w, h, geo } — draw with drawImage(canvas, ox, oy, w, h).
  F.paintPetal = function (p, scale, palName) {
    const pal = F.PALETTES[palName];
    const rnd = F.rng(Math.floor(p.seed * 9973) + 7);
    const g = F.petalGeometry(p);
    const { center, left, right, outline, L, W } = g;

    let minx = Infinity, miny = Infinity, maxx = -Infinity, maxy = -Infinity;
    for (const q of outline) {
      if (q.x < minx) minx = q.x;
      if (q.y < miny) miny = q.y;
      if (q.x > maxx) maxx = q.x;
      if (q.y > maxy) maxy = q.y;
    }
    const pad = 24;
    const cw = Math.max(2, Math.ceil((maxx - minx + 2 * pad) * scale));
    const ch = Math.max(2, Math.ceil((maxy - miny + 2 * pad) * scale));
    const cv = document.createElement('canvas');
    cv.width = cw;
    cv.height = ch;
    const ctx = cv.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, (pad - minx) * scale, (pad - miny) * scale);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const grad = ctx.createLinearGradient(0, 0, L, 0);
    for (const [o, col] of pal.grad) grad.addColorStop(o, col);

    // 1. Body with soft outer glow.
    ctx.save();
    ctx.shadowColor = pal.glow;
    ctx.shadowBlur = 9 * scale;
    tracePath(ctx, outline);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();

    // 2. Details, clipped to the petal.
    ctx.save();
    tracePath(ctx, outline);
    ctx.clip();

    // Fold shading: one half a little darker.
    ctx.beginPath();
    center.forEach((c, i) => (i ? ctx.lineTo(c.x, c.y) : ctx.moveTo(c.x, c.y)));
    for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i].x, right[i].y);
    ctx.closePath();
    ctx.fillStyle = `rgba(40,0,15,${pal.fold})`;
    ctx.fill();

    // Deeper colour near the base of the petal.
    if (pal.baseShade) {
      const bg = ctx.createLinearGradient(0, 0, L * 0.35, 0);
      bg.addColorStop(0, `rgba(${pal.baseShade},0.5)`);
      bg.addColorStop(1, `rgba(${pal.baseShade},0)`);
      ctx.fillStyle = bg;
      ctx.fillRect(-5, -W, L * 0.4, W * 2);
    }

    // Light sheen on the other half.
    ctx.globalAlpha = 0.16;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = W * 0.12;
    strokeCenter(ctx, center, 0.15, 0.85, 0.45);
    ctx.globalAlpha = 1;

    // Veins.
    ctx.lineWidth = 0.7;
    for (let k = -3; k <= 3; k++) {
      if (!k) continue;
      ctx.strokeStyle = `rgba(${pal.vein},${0.08 + rnd() * 0.1})`;
      strokeCenter(ctx, center, 0.02, 0.93, (k / 3.6) * 0.85);
    }
    // Central groove.
    ctx.strokeStyle = `rgba(${pal.vein},0.35)`;
    ctx.lineWidth = Math.max(0.8, W * 0.05);
    strokeCenter(ctx, center, 0.03, 0.95, 0);

    // Yellow / orange stripe up the middle (lily throat colour).
    if (pal.rib) {
      const rg = ctx.createLinearGradient(0, 0, L * pal.ribLen, 0);
      rg.addColorStop(0, pal.rib[0]);
      rg.addColorStop(0.45, pal.rib[1]);
      rg.addColorStop(1, pal.rib[2]);
      ctx.strokeStyle = rg;
      const layers = [[0.55, 0.2], [0.34, 0.42], [0.17, 0.78], [0.05, 1]];
      for (const [wf, a] of layers) {
        ctx.globalAlpha = a;
        ctx.lineWidth = W * wf;
        strokeCenter(ctx, center, 0, pal.ribLen, 0);
      }
      ctx.globalAlpha = 1;
    }

    // Velvet texture.
    const area = L * W * 0.6;
    const nTex = Math.floor(area / 18);
    ctx.lineWidth = 0.5;
    for (let i = 0; i < nTex; i++) {
      const c = center[1 + Math.floor(rnd() * (center.length - 2))];
      const u = (rnd() * 2 - 1) * 0.95;
      const x = c.x + c.nx * c.w * u;
      const y = c.y + c.ny * c.w * u;
      const len = 1 + rnd() * 2.5;
      ctx.strokeStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.09)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + c.tx * len, y + c.ty * len);
      ctx.stroke();
    }

    // Soft mottled blotches (painterly look).
    if (pal.mottle) {
      const nM = Math.floor(area / 220);
      for (let i = 0; i < nM; i++) {
        const c = center[2 + Math.floor(rnd() * (center.length - 4))];
        const u = (rnd() * 2 - 1) * 0.8;
        const rr = 4 + rnd() * W * 0.18;
        const x = c.x + c.nx * c.w * u, y = c.y + c.ny * c.w * u;
        const mg = ctx.createRadialGradient(x, y, 0, x, y, rr);
        const light = rnd() < 0.35;
        mg.addColorStop(0, light ? 'rgba(255,190,215,0.16)' : `rgba(${pal.mottle},0.22)`);
        mg.addColorStop(1, light ? 'rgba(255,190,215,0)' : `rgba(${pal.mottle},0)`);
        ctx.fillStyle = mg;
        ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2);
      }
    }

    // Spots.
    for (const sp of pal.spots) {
      const count = Math.round((area / 1000) * sp.n);
      for (let i = 0; i < count; i++) {
        const t = sp.t[0] + Math.pow(rnd(), 1.25) * (sp.t[1] - sp.t[0]);
        const c = center[Math.round(t * (center.length - 1))];
        const u = sp.mid ? (rnd() * 2 - 1) * 0.3 : (rnd() * 2 - 1) * 0.82;
        const x = c.x + c.nx * c.w * u;
        const y = c.y + c.ny * c.w * u;
        const rr = (sp.r[0] + Math.pow(rnd(), 2.2) * (sp.r[1] - sp.r[0])) * (1.25 - t * 0.6);
        ctx.fillStyle = `rgba(${sp.c},${0.5 + rnd() * 0.45})`;
        ctx.beginPath();
        ctx.ellipse(x, y, rr * (1.2 + rnd() * 0.8), rr, Math.atan2(c.ty, c.tx) + (rnd() - 0.5) * 0.6, 0, F.TAU);
        ctx.fill();
      }
    }

    // Glowing pale rim (inside half of the stroke shows because of the clip).
    const rimLayers = [[16, 0.14], [8, 0.3], [3.6, 0.55], [1.4, 0.9]];
    for (const [lw, a] of rimLayers) {
      ctx.strokeStyle = `rgba(${pal.rim},${a * pal.rimStrength})`;
      ctx.lineWidth = lw;
      tracePath(ctx, outline);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Fine hairs along the edge, batched into a few alpha buckets.
    const buckets = [0.25, 0.45, 0.65, 0.9].map((a) => ({ a, path: new Path2D() }));
    const spacing = 0.85 / pal.hairDensity;
    for (let i = 0; i < outline.length - 1; i++) {
      const a = outline[i];
      const b = outline[i + 1];
      const segLen = Math.hypot(b.x - a.x, b.y - a.y);
      let d = rnd() * spacing;
      while (d < segLen) {
        const f = d / segLen;
        d += spacing * (0.4 + rnd() * 1.2);
        if (rnd() < 0.2) continue;
        const t = F.lerp(a.t, b.t, f);
        if (t < 0.04) continue;
        const x = F.lerp(a.x, b.x, f);
        const y = F.lerp(a.y, b.y, f);
        let nx = F.lerp(a.nx, b.nx, f);
        let ny = F.lerp(a.ny, b.ny, f);
        const tipBlend = Math.pow(t, 6) * 2.5;
        nx += a.c.tx * tipBlend;
        ny += a.c.ty * tipBlend;
        const ang = Math.atan2(ny, nx) + (rnd() - 0.5) * 1.4;
        let len = (2 + Math.pow(rnd(), 2) * 8) * (pal.hairLen || 1);
        if (rnd() < 0.05) len = 10 + rnd() * 14;
        const dx = Math.cos(ang);
        const dy = Math.sin(ang);
        const sx = x - dx * 1.5;
        const sy = y - dy * 1.5;
        const bendK = (rnd() - 0.5) * len * 0.5;
        const path = buckets[Math.floor(rnd() * buckets.length)].path;
        path.moveTo(sx, sy);
        path.quadraticCurveTo(sx + dx * len * 0.5 - dy * bendK, sy + dy * len * 0.5 + dx * bendK, sx + dx * len, sy + dy * len);
      }
    }
    ctx.lineWidth = 0.45;
    for (const bk of buckets) {
      ctx.strokeStyle = `rgba(${pal.hair},${bk.a})`;
      ctx.stroke(bk.path);
    }

    return { canvas: cv, ox: minx - pad, oy: miny - pad, w: cw / scale, h: ch / scale, geo: g };
  };
})(window.F);
