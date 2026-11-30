// Small helpers shared by every file. Everything lives on window.F.
(function () {
  const F = (window.F = {});

  // Seeded random numbers (mulberry32) so the bouquet looks the same every load.
  F.rng = function (seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  F.reducedMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  F.lerp = (a, b, t) => a + (b - a) * t;
  F.clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  F.smooth = (t) => t * t * (3 - 2 * t);
  F.TAU = Math.PI * 2;
  F.deg = (d) => (d * Math.PI) / 180;

  // 1D value noise in [0,1], smooth.
  const perm = new Float32Array(512);
  const r = F.rng(1234);
  for (let i = 0; i < 512; i++) perm[i] = r();
  F.noise1 = function (x) {
    const i = Math.floor(x);
    const f = x - i;
    const a = perm[i & 511];
    const b = perm[(i + 1) & 511];
    return a + (b - a) * F.smooth(f);
  };

  // Soft clamp a 2D vector to a max length (feels like a rubber band).
  F.softClamp = function (x, y, max) {
    const m = Math.hypot(x, y);
    if (m < 1e-6) return [0, 0];
    const k = (max * Math.tanh(m / max)) / m;
    return [x * k, y * k];
  };
})();
