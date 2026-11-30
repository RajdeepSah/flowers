// Paints petal / bud / stem / anther textures on canvases (colour + bump).
// Petal textures are painted in the petal's own (u, v) space:
// x = along the petal (base -> tip), y = across it (edge -> edge).
import * as THREE from 'three';
import { lerp, clamp, noise2, fbm1, fbm2 } from './util.js';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function tex(c, color) {
  const t = new THREE.CanvasTexture(c);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

const PAL = {
  lily: {
    base: [[0, '#3e0216'], [0.06, '#760830'], [0.18, '#b80f44'], [0.4, '#e0185c'], [0.7, '#ec2066'], [0.9, '#de1a60'], [1, '#cc1456']],
    margin: { c: '255,214,230', a: 1, w: 0.22 },
    stripe: { len: 0.62, stops: [[0, [200, 226, 80]], [0.3, [244, 226, 70]], [0.6, [246, 160, 50]], [1, [230, 80, 60]]], w: 0.34 },
    veins: '90,0,30',
    mottle: ['70,0,24', '255,150,190'],
    spots: { n: 7.5, r: [0.6, 4.6], c: [[70, 0, 20], [96, 2, 30]] },
    papillae: true,
    grain: 9,
  },
  lilyBack: {
    base: [[0, '#5a1030'], [0.2, '#b02a5c'], [0.6, '#d24c80'], [1, '#d85a8a']],
    margin: { c: '255,214,228', a: 0.85, w: 0.2 },
    veins: '120,10,50',
    veinA: 0.22,
    mottle: ['110,10,45', '255,190,215'],
    spots: { n: 1.2, r: [0.4, 1.8], c: [[120, 20, 50]] },
    grain: 8,
  },
  wilted: {
    base: [[0, '#6a5a10'], [0.18, '#ccb424'], [0.45, '#f4d838'], [0.75, '#ecc23c'], [0.92, '#d08a48'], [1, '#b06048']],
    margin: { c: '200,112,104', a: 0.85, w: 0.2 },
    stripe: { len: 0.7, stops: [[0, [170, 196, 60]], [0.5, [214, 190, 70]], [1, [200, 150, 70]]], w: 0.22 },
    veins: '110,70,24',
    veinA: 0.3,
    creases: true,
    mottle: ['120,70,30', '255,236,150'],
    spots: { n: 2.2, r: [0.4, 2.4], c: [[110, 60, 26], [140, 50, 50]] },
    grain: 12,
  },
  wiltedBack: {
    base: [[0, '#7a5a20'], [0.4, '#d0b050'], [1, '#c09060']],
    margin: { c: '205,130,115', a: 0.8, w: 0.22 },
    veins: '120,80,30',
    veinA: 0.3,
    creases: true,
    mottle: ['120,70,30', '255,236,150'],
    grain: 12,
  },
  leaf: {
    base: [[0, '#10300f'], [0.4, '#265e22'], [1, '#3a7d30']],
    margin: { c: '150,205,120', a: 0.5, w: 0.1 },
    veins: '170,220,140',
    veinA: 0.16,
    veinCount: 7,
    mottle: ['10,40,10', '150,210,120'],
    spots: { n: 1.5, r: [0.3, 1], c: [[120, 180, 80]] },
    grain: 10,
  },
};
PAL.leafBack = Object.assign({}, PAL.leaf, { base: [[0, '#1c4a1a'], [1, '#4a8a3c']] });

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

// Irregular blob (a few overlapping ellipses).
function blob(ctx, x, y, rx, ry, rnd, rot) {
  const n = 1 + Math.floor(rnd() * 3);
  for (let i = 0; i < n; i++) {
    const k = i === 0 ? 1 : 0.4 + rnd() * 0.4;
    const ox = i === 0 ? 0 : (rnd() - 0.5) * rx * 1.6;
    const oy = i === 0 ? 0 : (rnd() - 0.5) * ry * 1.6;
    ctx.beginPath();
    ctx.ellipse(x + ox, y + oy, Math.max(0.4, rx * k), Math.max(0.4, ry * k), rot + (rnd() - 0.5) * 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

// Paint one side of a petal. Returns { map, bump }.
function paintPetal(shape, palName, rnd, TW, TH) {
  const pal = PAL[palName];
  const cv = canvas(TW, TH), ctx = cv.getContext('2d');
  const bc = canvas(TW, TH), bx = bc.getContext('2d');
  const L = shape.L;
  const sd = shape.p.seed * 3.1;
  const X = (u) => u * TW;
  const Y = (v) => ((1 - v) / 2) * TH;
  // physical size -> texture pixels
  const rxOf = (r) => (r / L) * TW;
  const ryOf = (r, u) => (r / Math.max(4, (shape.halfWidth(u, 1) + shape.halfWidth(u, -1)) / 2)) * (TH / 2);

  bx.fillStyle = '#808080';
  bx.fillRect(0, 0, TW, TH);

  // 1. Base colour along the petal.
  gradientAlong(ctx, TW, TH, pal.base);

  // 2. Soft mottling (uneven pigment).
  if (pal.mottle) {
    const n = Math.round((TW * TH) / 1400);
    for (let i = 0; i < n; i++) {
      const x = rnd() * TW, y = rnd() * TH, r = 6 + rnd() * TH * 0.22;
      const dark = rnd() < 0.62;
      const c = dark ? pal.mottle[0] : pal.mottle[1];
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, `rgba(${c},${dark ? 0.2 : 0.1})`);
      g.addColorStop(1, `rgba(${c},0)`);
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }

  // 3. Throat stripe (yellow-green -> orange) up the middle.
  if (pal.stripe) {
    const st = pal.stripe;
    for (let x = 0; x < X(st.len); x += 1) {
      const u = x / TW, k = u / st.len;
      const [r, g, b] = lerpColor(st.stops, k);
      const a = Math.min(1, Math.pow(1 - k, 0.55) * 1.1);
      const hw = (st.w * (1 - k * 0.6) + 0.04) * (0.8 + fbm1(u * 9 + sd) * 0.5);
      const y0 = Y(hw), y1 = Y(-hw), yc = Y((fbm1(u * 4 + sd) - 0.5) * 0.08);
      const gr = ctx.createLinearGradient(0, y0, 0, y1);
      gr.addColorStop(0, `rgba(${r},${g},${b},0)`);
      gr.addColorStop(clamp((yc - y0) / (y1 - y0), 0.2, 0.8), `rgba(${r},${g},${b},${a})`);
      gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
      ctx.fillStyle = gr;
      ctx.fillRect(x, y0, 1, y1 - y0);
    }
  }

  // 4. Veins along the petal (colour + small grooves in the bump map).
  const nv = pal.veinCount || 11;
  for (let k = 0; k < nv; k++) {
    const v0 = ((k + 0.5) / nv) * 2 - 1;
    ctx.strokeStyle = `rgba(${pal.veins},${(pal.veinA || 0.14) * (0.6 + rnd() * 0.8)})`;
    ctx.lineWidth = 0.8 + rnd() * 1.2;
    bx.strokeStyle = 'rgba(40,40,40,0.35)';
    bx.lineWidth = 1.2;
    ctx.beginPath();
    bx.beginPath();
    for (let x = 0; x <= TW; x += 6) {
      const u = x / TW;
      const v = v0 * (0.92 - 0.1 * u) + (noise2(u * 6 + k * 3, sd) - 0.5) * 0.06;
      const y = Y(v);
      if (x === 0) { ctx.moveTo(x, y); bx.moveTo(x, y); } else { ctx.lineTo(x, y); bx.lineTo(x, y); }
    }
    ctx.stroke();
    bx.stroke();
  }

  // 5. Creases (crumpled wilted petals).
  if (pal.creases) {
    for (let i = 0; i < 26; i++) {
      const x0 = rnd() * TW * 0.8, y0 = rnd() * TH, len = 30 + rnd() * TW * 0.5;
      const ang = (rnd() - 0.5) * 0.6;
      ctx.strokeStyle = `rgba(90,50,20,${0.12 + rnd() * 0.2})`;
      ctx.lineWidth = 1 + rnd() * 2.5;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(x0 + len * 0.5, y0 + Math.sin(ang) * len * 0.5 + (rnd() - 0.5) * 20, x0 + len, y0 + Math.sin(ang) * len);
      ctx.stroke();
      bx.strokeStyle = rnd() < 0.5 ? 'rgba(20,20,20,0.5)' : 'rgba(230,230,230,0.4)';
      bx.lineWidth = 2 + rnd() * 3;
      bx.stroke();
    }
  }

  // 6. Spots: dark, raised, irregular. Denser near the middle and the throat.
  if (pal.spots) {
    const sp = pal.spots;
    const area = L * shape.W * 0.6;
    const count = Math.round((area / 1000) * sp.n);
    for (let i = 0; i < count; i++) {
      const u = 0.05 + Math.pow(rnd(), 1.15) * 0.78;
      const spread = 0.25 + 0.65 * rnd();
      const v = (rnd() * 2 - 1) * spread * 0.9;
      const big = (1.2 - u * 0.7) * (1.1 - Math.abs(v) * 0.5);
      const r = (sp.r[0] + Math.pow(rnd(), 2.4) * (sp.r[1] - sp.r[0])) * big;
      const c = sp.c[Math.floor(rnd() * sp.c.length)];
      const x = X(u), y = Y(v), rx = rxOf(r) * (1 + rnd() * 0.8), ry = ryOf(r, u);
      ctx.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},${0.65 + rnd() * 0.33})`;
      blob(ctx, x, y, rx, ry, rnd, 0);
      bx.fillStyle = `rgba(255,255,255,${0.35 + rnd() * 0.35})`;
      blob(bx, x, y, rx * 1.25, ry * 1.25, rnd, 0);
    }
  }

  // 7. Papillae: small fleshy bumps near the throat.
  if (pal.papillae) {
    for (let i = 0; i < 160; i++) {
      const u = 0.02 + Math.pow(rnd(), 1.6) * 0.3;
      const v = (rnd() * 2 - 1) * (0.45 - u * 0.6);
      const r = 0.6 + rnd() * 1.4;
      const x = X(u), y = Y(v), rx = rxOf(r) * 1.5, ry = ryOf(r, u);
      ctx.fillStyle = rnd() < 0.5 ? 'rgba(120,6,34,0.85)' : 'rgba(210,90,60,0.7)';
      blob(ctx, x, y, rx, ry, rnd, 0);
      bx.fillStyle = 'rgba(255,255,255,0.8)';
      blob(bx, x, y, rx, ry, rnd, 0);
    }
  }

  // 8. Pale glowing margin, uneven width.
  if (pal.margin) {
    const m = pal.margin;
    for (let x = 0; x < TW; x += 1) {
      const u = x / TW;
      for (const side of [1, -1]) {
        const w = m.w * (0.45 + 1.1 * fbm1(u * 11 + sd + side * 7)) * (0.7 + u * 0.5);
        const yE = Y(side), yI = Y(side * (1 - w));
        const g = ctx.createLinearGradient(0, yE, 0, yI);
        g.addColorStop(0, `rgba(${m.c},${m.a})`);
        g.addColorStop(0.45, `rgba(${m.c},${m.a * 0.35})`);
        g.addColorStop(1, `rgba(${m.c},0)`);
        ctx.fillStyle = g;
        ctx.fillRect(x, Math.min(yE, yI), 1, Math.abs(yI - yE));
      }
    }
    // the very edge is slightly thinner -> brighter bump falloff
  }

  // 9. Fine grain (colour and bump) so nothing looks airbrushed.
  const grain = pal.grain || 8;
  const img = ctx.getImageData(0, 0, TW, TH), d = img.data;
  const bimg = bx.getImageData(0, 0, TW, TH), bd = bimg.data;
  // low-frequency part on a coarse 4x4 grid (much faster than per pixel)
  const gw = (TW >> 2) + 2;
  const coarse = new Float32Array(gw * ((TH >> 2) + 2));
  for (let gy = 0; gy < (TH >> 2) + 2; gy++) {
    for (let gx = 0; gx < gw; gx++) coarse[gy * gw + gx] = (fbm2(gx * 0.18 + sd, gy * 0.36, 2) - 0.5) * grain * 2.2;
  }
  for (let y = 0; y < TH; y++) {
    for (let x = 0; x < TW; x++) {
      const i = (y * TW + x) * 4;
      const lo = coarse[(y >> 2) * gw + (x >> 2)];
      const hi = (rnd() - 0.5) * grain;
      d[i] = clamp(d[i] + lo + hi, 0, 255);
      d[i + 1] = clamp(d[i + 1] + (lo + hi) * 0.6, 0, 255);
      d[i + 2] = clamp(d[i + 2] + (lo + hi) * 0.8, 0, 255);
      const bn = (rnd() - 0.5) * 34 + lo * 1.5;
      bd[i] = bd[i + 1] = bd[i + 2] = clamp(bd[i] + bn, 0, 255);
    }
  }
  ctx.putImageData(img, 0, 0);
  bx.putImageData(bimg, 0, 0);

  return { map: tex(cv, true), bump: tex(bc, false) };
}

export function petalTextures(shape, kind, rnd, size = 512) {
  const TW = size, TH = size / 2;
  return {
    front: paintPetal(shape, kind, rnd, TW, TH),
    back: paintPetal(shape, kind + 'Back', rnd, TW / 2, TH / 2),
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
  ctx.fillStyle = '#9a3410';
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
