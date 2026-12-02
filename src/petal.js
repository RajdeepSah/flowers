// 3D petal surface + edge fibers.
// A petal grows along +x from its base at the origin. +z is its inner (front)
// face, which points toward the flower's axis / the viewer.
import * as THREE from 'three';
import { TAU, lerp, smooth, noise1, noise2, fbm1 } from './util.js';

const DEFAULTS = {
  L: 250, W: 120, wpos: 0.42, shape: 1.3, blunt: 0.6, base: 0.12,
  rise: 0.28, recurve: 0.5, tipCurl: 0.25, // side profile (forward, then curving back)
  sideBend: 0, twist: 0,
  fold: 0, groove: 0.18, cup: 0.22, wave: 0.12, waveFreq: 2.2, // cross-section
  irregular: 0.12, crumple: 0, asym: 0, seed: 1,
};

export function petalShape(params) {
  const p = Object.assign({}, DEFAULTS, params);
  const { L, W } = p;
  const pw = Math.log(0.5) / Math.log(p.wpos);
  const sd = p.seed * 13.37;

  function profile(u) {
    let s = Math.pow(Math.sin(Math.PI * Math.pow(u, pw)), p.shape);
    if (p.blunt && u > 0.74) {
      const s8 = Math.pow(Math.sin(Math.PI * Math.pow(0.74, pw)), p.shape);
      const k = (u - 0.74) / 0.26;
      s = lerp(s, s8 * Math.sqrt(Math.max(0, 1 - k * k)), p.blunt);
    }
    return p.base * (1 - u) * (1 - u) + (1 - p.base) * s;
  }

  // Half width on one side (side = +1 / -1), with natural irregular edges.
  function halfWidth(u, side) {
    const big = (fbm1(u * 5 + sd + side * 21) - 0.5) * 2;
    const small = (noise1(u * 38 + sd * 2 + side * 9) - 0.5) * 2;
    const nick = Math.pow(noise1(u * 13 + sd + side * 5), 6) * -1.2; // occasional little notch
    const irr = 1 + p.irregular * (big * (0.35 + u) + small * 0.3 + nick * u);
    return (W / 2) * profile(u) * irr * (1 + side * p.asym);
  }

  function centre(u, out) {
    const hook = Math.max(0, (u - 0.68) / 0.32);
    out.x = L * u * (1 - 0.08 * u);
    out.y = p.sideBend * L * u * u;
    out.z = L * (p.rise * u - p.recurve * u * u) - p.tipCurl * L * hook * hook * 0.45;
    return out;
  }

  const c0 = new THREE.Vector3(), c1 = new THREE.Vector3(), c2 = new THREE.Vector3();
  const T = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3();
  const lat = new THREE.Vector3(), nrm = new THREE.Vector3();

  // Surface point at length u in [0,1], across v in [-1,1].
  function point(u, v, out) {
    const e = 0.004;
    centre(u, c0);
    centre(Math.min(1, u + e), c1);
    centre(Math.max(0, u - e), c2);
    T.subVectors(c1, c2).normalize();
    B.set(-T.y, T.x, 0);
    if (B.lengthSq() < 1e-8) B.set(0, 1, 0);
    B.normalize();
    N.crossVectors(T, B).normalize();
    const tw = p.twist * u;
    lat.copy(B).multiplyScalar(Math.cos(tw)).addScaledVector(N, Math.sin(tw));
    nrm.copy(N).multiplyScalar(Math.cos(tw)).addScaledVector(B, -Math.sin(tw));

    const side = v >= 0 ? 1 : -1;
    const hw = halfWidth(u, side);
    const av = Math.abs(v);
    const s = v * hw;
    // V-fold along the midrib: the two halves angle up from a soft crease
    let z = p.fold * hw * (Math.sqrt(v * v + 0.012) - 0.11) * (1 - u * 0.45);
    z -= p.groove * hw * Math.exp(-(v * v) / 0.05) * (1 - u * 0.6); // central groove
    z -= p.cup * hw * av * av; // margins roll back
    z += p.wave * hw * Math.pow(av, 2.2) * Math.sin(TAU * p.waveFreq * u + sd + side * 2.1) * smooth(Math.min(1, u * 1.6)); // ruffles
    if (p.crumple) z += p.crumple * hw * (noise2(u * 7 + sd, v * 2.2 + sd) - 0.5) * 2;
    out.copy(c0).addScaledVector(lat, s).addScaledVector(nrm, z);
    return out;
  }

  return { p, L, W, point, halfWidth, profile };
}

export function petalGeometry(shape, segU = 44, segV = 14) {
  const nU = segU + 1, nV = segV + 1;
  const pos = new Float32Array(nU * nV * 3);
  const uv = new Float32Array(nU * nV * 2);
  const v3 = new THREE.Vector3();
  for (let i = 0; i < nU; i++) {
    const u = i / segU;
    for (let j = 0; j < nV; j++) {
      const v = (j / segV) * 2 - 1;
      shape.point(u, v, v3);
      const k = i * nV + j;
      pos[k * 3] = v3.x; pos[k * 3 + 1] = v3.y; pos[k * 3 + 2] = v3.z;
      uv[k * 2] = u; uv[k * 2 + 1] = v * 0.5 + 0.5;
    }
  }
  const idx = [];
  for (let i = 0; i < segU; i++) {
    for (let j = 0; j < segV; j++) {
      const a = i * nV + j, b = (i + 1) * nV + j, c = i * nV + j + 1, d = (i + 1) * nV + j + 1;
      idx.push(a, b, c, b, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// Fine white fibers along the petal edge (and a little fuzz on the surface).
// Returns a LineSegments geometry with per-vertex brightness.
export function fiberGeometry(shape, rnd, opt = {}) {
  const density = opt.density ?? 1.6; // fibers per unit of length per side
  const lenScale = opt.len ?? 1;
  const tint = opt.tint || [1, 0.94, 0.97];
  const pos = [], col = [];
  const p0 = new THREE.Vector3(), pin = new THREE.Vector3(), pa = new THREE.Vector3(), pb = new THREE.Vector3();
  const out = new THREE.Vector3(), et = new THREE.Vector3(), nm = new THREE.Vector3(), dir = new THREE.Vector3();
  const s = new THREE.Vector3(), m = new THREE.Vector3(), e = new THREE.Vector3(), perp = new THREE.Vector3();

  const push = (a, b, ba, bb) => {
    pos.push(a.x, a.y, a.z, b.x, b.y, b.z);
    col.push(tint[0] * ba, tint[1] * ba, tint[2] * ba, tint[0] * bb, tint[1] * bb, tint[2] * bb);
  };

  const fiber = (u, vEdge, extraLen) => {
    shape.point(u, vEdge, p0);
    shape.point(u, vEdge * 0.86, pin);
    shape.point(Math.min(1, u + 0.01), vEdge, pa);
    shape.point(Math.max(0, u - 0.01), vEdge, pb);
    out.subVectors(p0, pin).normalize();
    et.subVectors(pa, pb).normalize();
    nm.crossVectors(et, out).normalize();
    // near the tip fibers point forward along the petal
    const tipK = Math.pow(u, 8) * 1.5;
    dir.copy(out).addScaledVector(et, (rnd() - 0.5) * 1.1 + tipK * Math.sign(vEdge || 1) * 0)
      .addScaledVector(nm, (rnd() - 0.45) * 1.2);
    if (tipK > 0.05) {
      shape.point(1, 0, pa);
      shape.point(0.9, 0, pb);
      dir.addScaledVector(pa.sub(pb).normalize(), tipK);
    }
    dir.normalize();
    let len = (1.6 + Math.pow(rnd(), 2.2) * 9) * lenScale;
    if (rnd() < 0.07) len = (11 + rnd() * 17) * lenScale;
    len *= extraLen;
    s.copy(p0).addScaledVector(out, -1.4);
    perp.crossVectors(dir, nm).normalize();
    const curl = (rnd() - 0.5) * len * 0.35;
    m.copy(s).addScaledVector(dir, len * 0.5).addScaledVector(perp, curl * 0.6);
    e.copy(s).addScaledVector(dir, len).addScaledVector(perp, curl);
    const b0 = 0.45 + rnd() * 0.55;
    push(s, m, b0, b0 * 0.75);
    push(m, e, b0 * 0.75, b0 * 0.25);
  };

  for (const side of [-1, 1]) {
    const n = Math.round(shape.L * density * (opt.edgeBoost || 1));
    for (let k = 0; k < n; k++) {
      const u = (k + rnd()) / n;
      if (u < 0.06) continue;
      fiber(u, side, 1);
    }
  }
  // Tuft at the tip.
  for (let k = 0; k < 22 * density; k++) fiber(0.93 + rnd() * 0.07, (rnd() * 2 - 1), 1.2);

  // Short fuzz standing up from the surface near the margins.
  const fuzz = Math.round(shape.L * density * 0.35);
  for (let k = 0; k < fuzz; k++) {
    const u = 0.1 + rnd() * 0.88;
    const v = (rnd() < 0.5 ? -1 : 1) * (0.72 + rnd() * 0.25);
    shape.point(u, v, p0);
    shape.point(u + 0.01, v, pa);
    shape.point(u, v * 0.98, pb);
    et.subVectors(pa, p0);
    out.subVectors(p0, pb);
    nm.crossVectors(et, out).normalize().multiplyScalar(Math.sign(v));
    dir.copy(nm).addScaledVector(out.normalize(), 0.8).normalize();
    const len = (1 + rnd() * 3.5) * lenScale;
    e.copy(p0).addScaledVector(dir, len);
    const b0 = 0.25 + rnd() * 0.35;
    push(p0, e, b0, b0 * 0.3);
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

export const fiberMaterial = new THREE.LineBasicMaterial({
  vertexColors: true,
  transparent: true,
  opacity: 0.85,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
