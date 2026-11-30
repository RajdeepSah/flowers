// Small math helpers: seeded random, noise, easing.

export const TAU = Math.PI * 2;
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const smooth = (t) => t * t * (3 - 2 * t);
export const deg = (d) => (d * Math.PI) / 180;

// Seeded random numbers (mulberry32) so the bouquet looks the same every load.
export function rng(seed) {
  let s = (seed * 2654435761) >>> 0;
  return function () {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const perm = new Float32Array(1024);
{
  const r = rng(1234);
  for (let i = 0; i < 1024; i++) perm[i] = r();
}

// 1D value noise in [0,1].
export function noise1(x) {
  const i = Math.floor(x);
  const f = x - i;
  return lerp(perm[i & 1023], perm[(i + 1) & 1023], smooth(f));
}

// 2D value noise in [0,1].
function hash2(i, j) {
  return perm[(i + perm[j & 1023] * 1023) & 1023];
}
export function noise2(x, y) {
  const i = Math.floor(x), j = Math.floor(y);
  const fx = smooth(x - i), fy = smooth(y - j);
  const a = hash2(i, j), b = hash2(i + 1, j), c = hash2(i, j + 1), d = hash2(i + 1, j + 1);
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fy);
}

// Layered noise (more natural detail).
export function fbm1(x, oct = 3) {
  let v = 0, a = 0.5, f = 1, n = 0;
  for (let o = 0; o < oct; o++) { v += noise1(x * f + o * 17.3) * a; n += a; a *= 0.5; f *= 2.03; }
  return v / n;
}
export function fbm2(x, y, oct = 3) {
  let v = 0, a = 0.5, f = 1, n = 0;
  for (let o = 0; o < oct; o++) { v += noise2(x * f + o * 7.1, y * f - o * 3.7) * a; n += a; a *= 0.5; f *= 2.03; }
  return v / n;
}

// Soft clamp a 2D vector (feels like a rubber band).
export function softClamp(x, y, max) {
  const m = Math.hypot(x, y);
  if (m < 1e-6) return [0, 0];
  const k = (max * Math.tanh(m / max)) / m;
  return [x * k, y * k];
}

export const reducedMotion = typeof window !== 'undefined' && !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
