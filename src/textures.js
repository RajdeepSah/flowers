// Paints petal / bud / stem / anther textures on canvases.
// Petal textures are painted in the petal's own (u, v) space:
// x = along the petal (base -> tip), y = across it (edge -> edge).
// Each petal side gets two images:
//   map  = colour
//   surf = red: bump height, green: roughness (shiny spots, velvety edges)
import * as THREE from 'three';
import { lerp, clamp, fbm1, fbm2 } from './util.js';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

// CPU-side 2D context: much faster when we read pixels back (getImageData).
const ctx2d = (c) => c.getContext('2d', { willReadFrequently: true });

function tex(c, color) {
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

// Petal palettes. Colours are 'r,g,b' strings or [r,g,b] arrays.
const PAL = {
  lily: {
    base: [[0, '#3a0218'], [0.05, '#6c0730'], [0.16, '#ae0c48'], [0.38, '#d81462'], [0.68, '#e61c6c'], [0.9, '#d81866'], [1, '#c4125c']],
    centerDeep: ['105,0,38', 0.38], // deeper crimson down the middle
    outerLight: ['255,110,180', 0.18], // lighter pink toward the edge
    margin: { c: '255,222,236', a: 1, w: 0.31 },
    stripe: { len: 0.64, glow: [[0, [214, 226, 80]], [0.35, [246, 206, 64]], [0.7, [242, 130, 48]], [1, [224, 66, 60]]], w: 0.36, core: [226, 248, 100] },
    veins: '96,0,34',
    veinA: 0.16,
    mottle: ['70,0,24', '255,150,190'],
    speck: { n: 46, r: [0.35, 1.3], c: [[70, 0, 24], [96, 4, 36]] },
    veinSpots: { n: 10, r: [0.9, 2.7], c: [[66, 0, 20], [90, 2, 30]], raise: 0.22 },
    blotch: { n: 0.9, r: [2.2, 3.8], c: [[64, 0, 20]], raise: 0.18 },
    papillae: true,
    pollen: true,
    rough: 150,
    grain: 9,
  },
  lilyBack: {
    base: [[0, '#5a1030'], [0.2, '#b02a5c'], [0.6, '#d24c80'], [1, '#d85a8a']],
    centerDeep: ['130,20,60', 0.25],
    margin: { c: '255,222,236', a: 0.9, w: 0.26 },
    veins: '120,10,50',
    veinA: 0.24,
    mottle: ['110,10,45', '255,190,215'],
    speck: { n: 3, r: [0.3, 0.9], c: [[130, 30, 60]] },
    rough: 170,
    grain: 8,
  },
  wilted: {
    base: [[0, '#4e5214'], [0.18, '#8e9a30'], [0.42, '#cfc444'], [0.66, '#c4a656'], [0.85, '#a87c70'], [1, '#8e6070']],
    centerDeep: ['200,200,60', 0.35], // yellow-green down the middle
    margin: { c: '180,112,138', a: 0.95, w: 0.45 }, // dusky mauve edges
    stripe: { len: 0.75, glow: [[0, [160, 190, 60]], [0.5, [214, 204, 70]], [1, [190, 160, 80]]], w: 0.2 },
    veins: '96,56,30',
    veinA: 0.4,
    creases: true,
    mottle: ['110,60,50', '230,220,120'],
    speck: { n: 12, r: [0.3, 1.2], c: [[100, 56, 30], [120, 50, 60]] },
    veinSpots: { n: 4, r: [0.6, 2], c: [[90, 50, 30]], raise: 0.15 },
    rough: 190,
    grain: 13,
  },
  wiltedBack: {
    base: [[0, '#606a20'], [0.4, '#c0b050'], [1, '#a07878']],
    margin: { c: '180,120,140', a: 0.9, w: 0.4 },
    veins: '110,70,40',
    veinA: 0.35,
    creases: true,
    mottle: ['110,60,50', '230,220,120'],
    rough: 195,
    grain: 13,
  },
  leaf: {
    base: [[0, '#10300f'], [0.4, '#265e22'], [1, '#3a7d30']],
    margin: { c: '150,205,120', a: 0.5, w: 0.1 },
    veins: '170,220,140',
    veinA: 0.16,
    veinCount: 7,
    mottle: ['10,40,10', '150,210,120'],
    speck: { n: 2, r: [0.3, 0.8], c: [[120, 180, 80]] },
    rough: 120,
    grain: 10,
  },
};
PAL.leafBack = Object.assign({}, PAL.leaf, { base: [[0, '#1c4a1a'], [1, '#4a8a3c']], rough: 160 });

function gradientAlong(ctx, W, H, stops) {
  const g = ctx.createLinearGradient(0, 0, W, 0);
  for (const [o, c] of stops) g.addColorStop(o, c);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}

function lerpColor(stops, t) {
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0]) {
      const a = stops[i - 1], b = stops[i];
      const k = (t - a[0]) / (b[0] - a[0] || 1);
      return [0, 1, 2].map((j) => Math.round(lerp(a[1][j], b[1][j], k)));
    }
  }
  return stops[stops.length - 1][1];
}

// Irregular blob (a few overlapping ellipses), drawn on several canvases at once.
function blob(ctxs, x, y, rx, ry, rnd, rot) {
  const n = 1 + Math.floor(rnd() * 3);
  const parts = [];
  for (let i = 0; i < n; i++) {
    const k = i === 0 ? 1 : 0.4 + rnd() * 0.4;
    parts.push([
      x + (i === 0 ? 0 : (rnd() - 0.5) * rx * 1.6), y + (i === 0 ? 0 : (rnd() - 0.5) * ry * 1.6),
      Math.max(0.35, rx * k), Math.max(0.35, ry * k), rot + (rnd() - 0.5) * 0.6,
    ]);
  }
  for (const [ctx, scale] of ctxs) {
    ctx.beginPath();
    for (const [px, py, prx, pry, pr] of parts) {
      ctx.moveTo(px + prx * scale, py);
      ctx.ellipse(px, py, prx * scale, pry * scale, pr, 0, Math.PI * 2);
    }
    ctx.fill();
  }
}

// Column-by-column vertical band (used for stripes and margins).
function band(ctx, x, w, yA, yB, stops) {
  const g = ctx.createLinearGradient(0, yA, 0, yB);
  for (const [o, c] of stops) g.addColorStop(clamp(o, 0, 1), c);
  ctx.fillStyle = g;
  ctx.fillRect(x, Math.min(yA, yB), w, Math.abs(yB - yA));
}

// Paint one side of a petal. Returns { map, surf }.
function paintPetal(shape, palName, rnd, TW, TH, vary) {
  const pal = PAL[palName];
  const cv = canvas(TW, TH), ctx = ctx2d(cv);
  const bc = canvas(TW, TH), bx = ctx2d(bc); // bump
  const rc = canvas(TW, TH), rx = ctx2d(rc); // roughness
  const L = shape.L;
  const sd = shape.p.seed * 3.1;
  const X = (u) => u * TW;
  const Y = (v) => ((1 - v) / 2) * TH;
  const s = TW / 512; // keep stroke widths similar at every texture size
  // physical size -> texture pixels
  const rxOf = (r) => (r / L) * TW;
  const ryOf = (r, u) => (r / Math.max(4, (shape.halfWidth(u, 1) + shape.halfWidth(u, -1)) / 2)) * (TH / 2);
  const area = L * shape.W * 0.6;

  bx.fillStyle = '#808080';
  bx.fillRect(0, 0, TW, TH);
  const r0 = pal.rough;
  rx.fillStyle = `rgb(${r0},${r0},${r0})`;
  rx.fillRect(0, 0, TW, TH);

  // 1. Base colour along the petal.
  gradientAlong(ctx, TW, TH, pal.base);

  // 2. Across the petal: deeper in the middle, lighter toward the edges.
  const step = Math.max(2, Math.round(TW / 170)); // strip width for smooth bands
  for (let x = 0; x < TW; x += step * 2) {
    const u = x / TW;
    if (pal.centerDeep) {
      const [c, a] = pal.centerDeep;
      const w = 0.5 + fbm1(u * 6 + sd) * 0.25;
      band(ctx, x, step * 2, Y(w), Y(-w), [[0, `rgba(${c},0)`], [0.5, `rgba(${c},${a})`], [1, `rgba(${c},0)`]]);
    }
    if (pal.outerLight) {
      const [c, a] = pal.outerLight;
      for (const side of [1, -1]) band(ctx, x, step * 2, Y(side * 0.95), Y(side * 0.45), [[0, `rgba(${c},${a})`], [1, `rgba(${c},0)`]]);
    }
  }

  // 3. Soft mottling, stretched along the petal (uneven pigment).
  if (pal.mottle) {
    const n = Math.round((TW * TH) / 2600);
    for (let i = 0; i < n; i++) {
      const x = rnd() * TW, y = rnd() * TH, r = (6 + rnd() * TH * 0.26);
      const dark = rnd() < 0.62;
      const c = dark ? pal.mottle[0] : pal.mottle[1];
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(2.2, 1);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
      g.addColorStop(0, `rgba(${c},${dark ? 0.2 : 0.1})`);
      g.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.restore();
    }
  }

  // 4. Veins: fine lines along the petal (colour, small grooves, slightly shinier).
  const nv = pal.veinCount || 15;
  const veinV = [];
  for (let k = 0; k < nv; k++) {
    const v0 = ((k + 0.5) / nv) * 2 - 1;
    veinV.push(v0);
    const strong = Math.abs(v0) < 0.3 ? 1.3 : 1;
    ctx.strokeStyle = `rgba(${pal.veins},${pal.veinA * strong * (0.6 + rnd() * 0.8)})`;
    ctx.lineWidth = (0.7 + rnd() * 1.1) * s;
    bx.strokeStyle = 'rgba(40,40,40,0.35)';
    bx.lineWidth = 1.2 * s;
    ctx.beginPath();
    bx.beginPath();
    for (let x = 0; x <= TW; x += 6) {
      const u = x / TW;
      const v = v0 * (0.94 - 0.1 * u) + (fbm2(u * 5 + k * 3, sd, 2) - 0.5) * 0.07;
      const y = Y(v);
      if (x === 0) { ctx.moveTo(x, y); bx.moveTo(x, y); } else { ctx.lineTo(x, y); bx.lineTo(x, y); }
    }
    ctx.stroke();
    bx.stroke();
  }

  // 5. Nectary ray: soft orange glow plus a narrow bright yellow-green core.
  if (pal.stripe) {
    const st = pal.stripe;
    for (let x = 0; x < X(st.len); x += step) {
      const u = x / TW, k = u / st.len;
      const [r, g, b] = lerpColor(st.glow, k);
      const a = Math.min(0.92, Math.pow(1 - k, 0.55) * 1.0);
      const wob = (fbm1(u * 4 + sd) - 0.5) * 0.06;
      const hw = (st.w * (1 - k * 0.55) + 0.04) * (0.75 + fbm1(u * 9 + sd) * 0.5);
      band(ctx, x, step, Y(wob + hw), Y(wob - hw), [[0, `rgba(${r},${g},${b},0)`], [0.5, `rgba(${r},${g},${b},${a})`], [1, `rgba(${r},${g},${b},0)`]]);
      if (st.core && k < 0.85) {
        const [cr, cg, cb] = st.core;
        const cw = 0.11 * (1 - k * 0.8) + 0.012;
        const ca = Math.pow(1 - k / 0.85, 0.5);
        band(ctx, x, step, Y(wob + cw), Y(wob - cw), [[0, `rgba(${cr},${cg},${cb},0)`], [0.5, `rgba(${cr},${cg},${cb},${ca})`], [1, `rgba(${cr},${cg},${cb},0)`]]);
        // nectary furrow: a groove, waxy and shiny
        band(bx, x, step, Y(wob + cw * 0.7), Y(wob - cw * 0.7), [[0, 'rgba(0,0,0,0)'], [0.5, `rgba(0,0,0,${0.5 * ca})`], [1, 'rgba(0,0,0,0)']]);
        band(rx, x, step, Y(wob + cw * 1.4), Y(wob - cw * 1.4), [[0, 'rgba(60,60,60,0)'], [0.5, `rgba(60,60,60,${0.7 * ca})`], [1, 'rgba(60,60,60,0)']]);
      }
    }
    // green heart at the very base
    for (let x = 0; x < X(0.08); x += step) {
      const k = x / X(0.08);
      band(ctx, x, step, Y(0.5), Y(-0.5), [[0, 'rgba(120,170,50,0)'], [0.5, `rgba(120,170,50,${0.75 * (1 - k)})`], [1, 'rgba(120,170,50,0)']]);
    }
  }

  // 6. Creases (crumpled wilted petals).
  if (pal.creases) {
    for (let i = 0; i < 26; i++) {
      const x0 = rnd() * TW * 0.8, y0 = rnd() * TH, len = 30 * s + rnd() * TW * 0.5;
      const ang = (rnd() - 0.5) * 0.6;
      ctx.strokeStyle = `rgba(90,50,20,${0.12 + rnd() * 0.2})`;
      ctx.lineWidth = (1 + rnd() * 2.5) * s;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(x0 + len * 0.5, y0 + Math.sin(ang) * len * 0.5 + (rnd() - 0.5) * 20 * s, x0 + len, y0 + Math.sin(ang) * len);
      ctx.stroke();
      bx.strokeStyle = rnd() < 0.5 ? 'rgba(20,20,20,0.5)' : 'rgba(230,230,230,0.4)';
      bx.lineWidth = (2 + rnd() * 3) * s;
      bx.stroke();
    }
  }

  // 7. Spots. Where they gather: the inner half of the petal, near the middle.
  const density = (u, v) => Math.exp(-(((u - 0.27) / 0.3) ** 2)) * Math.exp(-((v / 0.62) ** 2)) + 0.04;
  const spot = (sp, place, elong) => {
    const count = Math.round((area / 1000) * sp.n);
    let made = 0, tries = 0;
    while (made < count && tries < count * 12) {
      tries++;
      const [u, v] = place();
      if (u < 0.03 || u > 0.92 || rnd() > density(u, v)) continue;
      made++;
      const r = (sp.r[0] + Math.pow(rnd(), 2.2) * (sp.r[1] - sp.r[0])) * (1.15 - u * 0.5);
      const c = sp.c[Math.floor(rnd() * sp.c.length)];
      const x = X(u), y = Y(v), sx = rxOf(r) * (elong ? 1.6 + rnd() * 1.2 : 1 + rnd() * 0.5), sy = ryOf(r, u);
      const soft = rnd() < 0.25;
      ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${soft ? 0.45 : 0.7 + rnd() * 0.28})`;
      // spots are mostly flat pigment: only a faint rise and a little extra sheen
      bx.fillStyle = `rgba(255,255,255,${(sp.raise || 0.1) * (0.6 + rnd() * 0.8)})`;
      rx.fillStyle = 'rgba(100,100,100,0.3)';
      // tiny speckles are flat colour; bigger spots also get a slight rise + sheen
      blob(sp.raise ? [[ctx, 1], [bx, 1.25], [rx, 1.1]] : [[ctx, 1]], x, y, sx, sy, rnd, 0);
      if (soft) { ctx.globalAlpha = 0.25; blob([[ctx, 1.8]], x, y, sx, sy, rnd, 0); ctx.globalAlpha = 1; }
    }
  };
  if (pal.speck) spot(pal.speck, () => [rnd(), (rnd() * 2 - 1) * 0.95], false);
  if (pal.veinSpots) spot(pal.veinSpots, () => [rnd(), veinV[Math.floor(rnd() * veinV.length)] * (0.94 - 0.1 * rnd()) + (rnd() - 0.5) * 0.04], true);
  if (pal.blotch) spot(pal.blotch, () => [0.08 + rnd() * 0.45, (rnd() * 2 - 1) * 0.5], false);

  // 8. Papillae: glossy fleshy bumps near the throat, longer toward the centre.
  if (pal.papillae) {
    for (let i = 0; i < 220; i++) {
      const u = 0.02 + Math.pow(rnd(), 1.5) * 0.32;
      const v = (rnd() * 2 - 1) * (0.5 - u * 0.7);
      const r = 0.5 + rnd() * 1.3;
      const x = X(u), y = Y(v), sx = rxOf(r) * (1.6 + (0.34 - u) * 6 * rnd()), sy = ryOf(r, u) * 0.9;
      ctx.fillStyle = rnd() < 0.55 ? 'rgba(112,4,32,0.9)' : 'rgba(214,92,64,0.75)';
      bx.fillStyle = 'rgba(255,255,255,0.85)';
      rx.fillStyle = 'rgba(40,40,40,0.8)';
      blob([[ctx, 1], [bx, 1], [rx, 1]], x, y, sx, sy, rnd, 0);
      // tiny highlight
      ctx.fillStyle = 'rgba(255,190,200,0.35)';
      ctx.beginPath();
      ctx.ellipse(x - sx * 0.3, y - sy * 0.3, sx * 0.35, sy * 0.35, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 9. Pollen dust that fell onto the petal near the throat.
  if (pal.pollen) {
    for (let i = 0; i < 5; i++) {
      const x = X(0.06 + rnd() * 0.3), y = Y((rnd() * 2 - 1) * 0.4), r = (6 + rnd() * 14) * s;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(220,110,30,0.28)');
      g.addColorStop(1, 'rgba(220,110,30,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
      for (let k = 0; k < 18; k++) {
        ctx.fillStyle = `rgba(240,${120 + rnd() * 60},40,${0.5 + rnd() * 0.4})`;
        ctx.beginPath();
        ctx.arc(x + (rnd() - 0.5) * r * 1.4, y + (rnd() - 0.5) * r * 1.4, (0.5 + rnd()) * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // 10. Pale glowing margin, uneven width, velvety (rough).
  if (pal.margin) {
    const m = pal.margin;
    for (let x = 0; x < TW; x += step) {
      const u = x / TW;
      for (const side of [1, -1]) {
        const w = m.w * (0.45 + 1.1 * fbm1(u * 11 + sd + side * 7)) * (0.7 + u * 0.5);
        const yE = Y(side), yI = Y(side * (1 - w));
        band(ctx, x, step, yE, yI, [[0, `rgba(${m.c},${m.a})`], [0.4, `rgba(${m.c},${m.a * 0.4})`], [1, `rgba(${m.c},0)`]]);
        band(rx, x, step, yE, yI, [[0, 'rgba(215,215,215,0.9)'], [1, 'rgba(215,215,215,0)']]);
      }
    }
  }

  // 11. Fine grain + this petal's own slight colour shift, then pack bump + roughness.
  const grain = pal.grain || 8;
  const [vr, vg, vb] = vary || [1, 1, 1];
  const img = ctx.getImageData(0, 0, TW, TH), d = img.data;
  const bimg = bx.getImageData(0, 0, TW, TH), bd = bimg.data;
  const rimg = rx.getImageData(0, 0, TW, TH).data;
  const gw = (TW >> 2) + 2;
  const coarse = new Float32Array(gw * ((TH >> 2) + 2));
  for (let gy = 0; gy < (TH >> 2) + 2; gy++) {
    for (let gx = 0; gx < gw; gx++) coarse[gy * gw + gx] = (fbm2((gx * 0.18) / s + sd, (gy * 0.36) / s, 2) - 0.5) * grain * 2.2;
  }
  for (let y = 0; y < TH; y++) {
    for (let x = 0; x < TW; x++) {
      const i = (y * TW + x) * 4;
      const lo = coarse[(y >> 2) * gw + (x >> 2)];
      const hi = (rnd() - 0.5) * grain;
      d[i] = clamp((d[i] + lo + hi) * vr, 0, 255);
      d[i + 1] = clamp((d[i + 1] + (lo + hi) * 0.6) * vg, 0, 255);
      d[i + 2] = clamp((d[i + 2] + (lo + hi) * 0.8) * vb, 0, 255);
      bd[i] = clamp(bd[i] + (rnd() - 0.5) * 34 + lo * 1.5, 0, 255); // bump
      bd[i + 1] = clamp(rimg[i] + (rnd() - 0.5) * 20, 20, 255); // roughness
      bd[i + 2] = 0;
    }
  }
  ctx.putImageData(img, 0, 0);
  bx.putImageData(bimg, 0, 0);

  return { map: tex(cv, true), surf: tex(bc, false) };
}

export function petalTextures(shape, kind, rnd, size = 512) {
  const TW = size, TH = size / 2;
  // each petal is a little different in colour
  const vary = [1 + (rnd() - 0.5) * 0.08, 1 + (rnd() - 0.5) * 0.12, 1 + (rnd() - 0.5) * 0.14];
  return {
    front: paintPetal(shape, kind, rnd, TW, TH, vary),
    back: paintPetal(shape, kind + 'Back', rnd, TW / 2, TH / 2, vary),
  };
}

// Bud: x along its length, y around it.
export function budTexture(rnd) {
  const TW = 256, TH = 256;
  const cv = canvas(TW, TH), ctx = cv.getContext('2d');
  const bc = canvas(TW, TH), bx = bc.getContext('2d');
  gradientAlong(ctx, TW, TH, [[0, '#24501a'], [0.3, '#4f8a2a'], [0.7, '#9cba3e'], [0.92, '#c8cc50'], [1, '#b4bc48']]);
  bx.fillStyle = '#808080';
  bx.fillRect(0, 0, TW, TH);
  for (let k = 0; k < 3; k++) {
    const y = ((k + 0.5) / 3) * TH;
    const g = ctx.createLinearGradient(0, y - 18, 0, y + 18);
    g.addColorStop(0, 'rgba(20,50,10,0)');
    g.addColorStop(0.5, 'rgba(20,50,10,0.55)');
    g.addColorStop(1, 'rgba(20,50,10,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, y - 18, TW, 36);
    bx.fillStyle = 'rgba(30,30,30,0.6)';
    bx.fillRect(0, y - 3, TW, 6);
  }
  for (let i = 0; i < 2600; i++) {
    const x = rnd() * TW, y = rnd() * TH, r = 0.5 + rnd() * 1.6;
    const yellow = rnd() < 0.45 && x > TW * 0.25;
    ctx.fillStyle = yellow ? `rgba(230,236,100,${0.4 + rnd() * 0.5})` : `rgba(18,52,12,${0.4 + rnd() * 0.5})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    bx.fillStyle = yellow ? 'rgba(255,255,255,0.5)' : 'rgba(0,0,0,0.35)';
    bx.beginPath();
    bx.arc(x, y, r, 0, Math.PI * 2);
    bx.fill();
  }
  const map = tex(cv, true), bump = tex(bc, false);
  map.wrapT = bump.wrapT = THREE.RepeatWrapping;
  return { map, bump };
}

// Stems: green with dense stipple, repeats along the length.
export function stemTexture(rnd) {
  const TW = 256, TH = 64;
  const cv = canvas(TW, TH), ctx = cv.getContext('2d');
  const bc = canvas(TW, TH), bx = bc.getContext('2d');
  // shade across the tube so it looks round even in flat light
  const g = ctx.createLinearGradient(0, 0, 0, TH);
  g.addColorStop(0, '#1d4f1c');
  g.addColorStop(0.5, '#2f7428');
  g.addColorStop(1, '#1d4f1c');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, TW, TH);
  bx.fillStyle = '#808080';
  bx.fillRect(0, 0, TW, TH);
  for (let i = 0; i < 1800; i++) {
    const x = rnd() * TW, y = rnd() * TH, r = 0.5 + rnd() * 1.3;
    const light = rnd() < 0.55;
    ctx.fillStyle = light ? `rgba(130,200,90,${0.5 + rnd() * 0.4})` : `rgba(6,26,6,${0.5 + rnd() * 0.4})`;
    ctx.fillRect(x, y, r, r);
    bx.fillStyle = light ? 'rgba(255,255,255,0.6)' : 'rgba(0,0,0,0.6)';
    bx.fillRect(x, y, r, r);
  }
  const map = tex(cv, true), bump = tex(bc, false);
  map.wrapS = bump.wrapS = THREE.RepeatWrapping;
  map.wrapT = bump.wrapT = THREE.RepeatWrapping;
  return { map, bump };
}

// Anthers: rusty orange, grainy pollen.
export function antherTexture(rnd) {
  const T = 128;
  const cv = canvas(T, T), ctx = cv.getContext('2d');
  const bc = canvas(T, T), bx = bc.getContext('2d');
  ctx.fillStyle = '#a8400f';
  ctx.fillRect(0, 0, T, T);
  bx.fillStyle = '#808080';
  bx.fillRect(0, 0, T, T);
  for (let i = 0; i < 900; i++) {
    const x = rnd() * T, y = rnd() * T, r = 0.6 + rnd() * 2;
    const c = rnd() < 0.5 ? '232,120,40' : rnd() < 0.5 ? '200,80,20' : '120,36,10';
    ctx.fillStyle = `rgba(${c},${0.6 + rnd() * 0.4})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    bx.fillStyle = `rgba(255,255,255,${0.3 + rnd() * 0.5})`;
    bx.beginPath();
    bx.arc(x, y, r, 0, Math.PI * 2);
    bx.fill();
  }
  return { map: tex(cv, true), bump: tex(bc, false) };
}
