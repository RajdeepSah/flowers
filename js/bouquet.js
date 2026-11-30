// The layout of the whole picture (matches the reference video).
// Design space is 1050 x 1200 units; main.js scales it to fit the screen.
(function (F) {
  F.DESIGN = { w: 1050, h: 1200, box: { x: 125, y: 15, w: 895, h: 1185 } };

  // Petal shorthand: angle (deg, 0 = right, 90 = down), length, width, extras.
  const WIDEN = { lily: 1.7, wilted: 1.3, bud: 1, leaf: 1 };
  const P = (a, L, W, x) => {
    const o = Object.assign({ a, L, W, bend: 0, hook: 0, wpos: 0.42, ruffle: 0.16, asym: 0, pal: 'lily', blunt: 0.75 }, x || {});
    if (o.pal === 'wilted') o.ruffle = Math.max(o.ruffle, 0.22);
    o.W = W * WIDEN[o.pal];
    return o;
  };

  function buildFlowers() {
    const f = {};

    // Top-left lily, stamens to the left.
    f.A = new F.Flower({
      seed: 11, x: 430, y: 290, pivot: { x: 520, y: 600 }, throat: 34, sway: 1,
      petals: [
        P(-142, 200, 74, { bend: 0.08, asym: 0.05 }),
        P(178, 185, 70, { bend: -0.1 }),
        P(-82, 245, 92, { bend: 0.1, hook: -0.03, asym: -0.06 }),
        P(112, 265, 84, { bend: 0.14, hook: 0.03 }),
        P(-6, 250, 88, { bend: 0.09, hook: 0.04, asym: 0.08 }),
        P(66, 265, 96, { bend: -0.08, asym: -0.05 }),
      ],
      stamens: { dir: 196, len: 160, spread: 50, pistil: -16, size: 1.25, curl: 0.05 },
    });

    // Right lily, stamens to the right.
    f.B = new F.Flower({
      seed: 23, x: 805, y: 480, pivot: { x: 690, y: 820 }, throat: 38, sway: 0.9,
      petals: [
        P(-96, 320, 100, { bend: -0.06, hook: -0.03, asym: 0.05 }),
        P(-35, 230, 86, { bend: 0.1, asym: -0.04 }),
        P(196, 270, 82, { bend: 0.1, hook: -0.04 }),
        P(28, 205, 86, { bend: -0.12 }),
        P(124, 300, 100, { bend: 0.06, asym: 0.07 }),
        P(83, 255, 94, { bend: -0.1, hook: 0.03 }),
      ],
      stamens: { dir: 8, len: 165, spread: 55, pistil: 10, size: 1.3, curl: -0.05 },
    });

    // Bottom-left lily, side view, stamens hanging down-left.
    f.C = new F.Flower({
      seed: 37, x: 395, y: 835, pivot: { x: 580, y: 1080 }, throat: 34, sway: 1.1,
      petals: [
        P(-148, 290, 52, { bend: 0.22, hook: 0.08, ruffle: 0.12, asym: 0.1 }),
        P(-62, 210, 92, { bend: 0.08, hook: -0.05, wpos: 0.5 }),
        P(176, 270, 66, { bend: -0.06, hook: -0.04 }),
        P(-8, 300, 76, { bend: 0.1, hook: 0.05 }),
        P(118, 235, 86, { bend: 0.1 }),
        P(68, 245, 100, { bend: -0.06, asym: 0.06 }),
      ],
      stamens: { dir: 112, len: 175, spread: 55, pistil: -6, size: 1.3, curl: -0.08 },
    });

    // Wilted yellow flower hanging lower right.
    f.W = new F.Flower({
      seed: 51, x: 760, y: 745, pivot: { x: 735, y: 700 }, sway: 1.4, stiff: 0.8,
      petals: [
        P(46, 300, 52, { pal: 'wilted', bend: 0.1, hook: 0.05, ruffle: 0.14, asym: 0.1, wpos: 0.5 }),
        P(100, 245, 70, { pal: 'wilted', bend: 0.05, ruffle: 0.12, wpos: 0.5 }),
        P(60, 228, 76, { pal: 'wilted', bend: -0.06, ruffle: 0.12, wpos: 0.5 }),
        P(80, 232, 80, { pal: 'wilted', bend: 0.04, ruffle: 0.14, asym: -0.1, wpos: 0.5 }),
      ],
    });

    // Green bud at the top.
    f.bud = new F.Flower({
      seed: 63, x: 668, y: 175, sway: 1.6, stiff: 0.9,
      petals: [P(-74, 175, 84, { pal: 'bud', wpos: 0.55, base: 0.38, shape: 1, ruffle: 0, bend: 0.03 })],
    });

    // Leaves.
    f.leaf1 = new F.Flower({
      seed: 71, x: 548, y: 572, sway: 1.2,
      petals: [P(200, 150, 34, { pal: 'leaf', bend: 0.12, ruffle: 0.03, shape: 1, wpos: 0.4 })],
    });
    f.leaf2 = new F.Flower({
      seed: 79, x: 600, y: 1090, sway: 0.8,
      petals: [P(-125, 120, 22, { pal: 'leaf', bend: -0.1, ruffle: 0.02, shape: 1 })],
    });
    return f;
  }

  // ---- Stems ----
  function cubic(p0, p1, p2, p3, t) {
    const u = 1 - t;
    return [
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ];
  }

  class Stem {
    // from: point or { stem, t }, to: flower, c1/c2: control points, w: width
    constructor(o, seed) {
      Object.assign(this, o);
      const rnd = F.rng(seed);
      this.dots = [];
      const n = Math.floor(this.w * 50);
      for (let i = 0; i < n; i++) {
        this.dots.push({ t: rnd(), u: rnd() * 2 - 1, s: 0.6 + rnd() * 1.3, dark: rnd() < 0.45 });
      }
      this.pts = [];
    }
    start() {
      return this.from.stem ? this.from.stem.at(this.from.t) : this.from;
    }
    at(t) {
      const i = t * (this.pts.length - 1);
      const a = this.pts[Math.floor(i)], b = this.pts[Math.min(this.pts.length - 1, Math.floor(i) + 1)];
      const f = i - Math.floor(i);
      return [F.lerp(a[0], b[0], f), F.lerp(a[1], b[1], f)];
    }
    update() {
      const p0 = this.start();
      const p3 = [this.to.cx, this.to.cy];
      const ddx = this.to.cx - this.to.x, ddy = this.to.cy - this.to.y;
      const p1 = [this.c1[0] + ddx * 0.15, this.c1[1] + ddy * 0.15];
      const p2 = [this.c2[0] + ddx * 0.55, this.c2[1] + ddy * 0.55];
      const N = 36;
      this.pts.length = 0;
      for (let i = 0; i <= N; i++) this.pts.push(cubic(p0, p1, p2, p3, i / N));
      // normals
      this.nrm = this.pts.map((p, i) => {
        const a = this.pts[Math.max(0, i - 1)], b = this.pts[Math.min(N, i + 1)];
        const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1;
        return [-dy / l, dx / l];
      });
    }
    width(t) { return this.w * (1 - 0.35 * t); }
    draw(ctx) {
      const pts = this.pts, nrm = this.nrm, N = pts.length - 1;
      ctx.beginPath();
      for (let i = 0; i <= N; i++) {
        const w = this.width(i / N) / 2;
        const x = pts[i][0] + nrm[i][0] * w, y = pts[i][1] + nrm[i][1] * w;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      for (let i = N; i >= 0; i--) {
        const w = this.width(i / N) / 2;
        ctx.lineTo(pts[i][0] - nrm[i][0] * w, pts[i][1] - nrm[i][1] * w);
      }
      ctx.closePath();
      ctx.fillStyle = 'rgba(28,72,26,0.92)';
      ctx.fill();
      // highlight
      ctx.beginPath();
      for (let i = 0; i <= N; i++) {
        const w = this.width(i / N) * 0.22;
        const x = pts[i][0] + nrm[i][0] * w, y = pts[i][1] + nrm[i][1] * w;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.strokeStyle = 'rgba(80,140,60,0.55)';
      ctx.lineWidth = this.width(0.5) * 0.25;
      ctx.stroke();
      // stipple
      const light = new Path2D(), dark = new Path2D();
      for (const d of this.dots) {
        const i = d.t * N, k = Math.floor(i), f = i - k, k2 = Math.min(N, k + 1);
        const x0 = F.lerp(pts[k][0], pts[k2][0], f), y0 = F.lerp(pts[k][1], pts[k2][1], f);
        const w = this.width(d.t) * 0.5 * d.u;
        const x = x0 + nrm[k][0] * w, y = y0 + nrm[k][1] * w;
        (d.dark ? dark : light).rect(x - d.s / 2, y - d.s / 2, d.s, d.s);
      }
      ctx.fillStyle = 'rgba(120,190,80,0.8)';
      ctx.fill(light);
      ctx.fillStyle = 'rgba(8,30,8,0.8)';
      ctx.fill(dark);
    }
  }

  // ---- Thread streaks ----
  function buildThreads() {
    const rnd = F.rng(4242);
    const regions = [
      // x0, x1, y0, y1, count, length range
      [500, 730, 30, 560, 260, [50, 190]],
      [180, 720, 585, 775, 280, [120, 440]],
      [380, 720, 770, 1000, 120, [60, 260]],
      [140, 330, 790, 860, 25, [40, 140]],
      [560, 700, 300, 1000, 50, [30, 110]],
    ];
    const threads = [];
    for (const [x0, x1, y0, y1, n, lr] of regions) {
      for (let i = 0; i < n; i++) {
        const len = lr[0] + rnd() * (lr[1] - lr[0]);
        const sx = x0 + rnd() * Math.max(1, x1 - x0 - len * 0.6);
        const sy = y0 + rnd() * (y1 - y0);
        threads.push({
          x: sx, y: sy, len: Math.min(len, x1 - sx + 40),
          tilt: (rnd() - 0.5) * 0.06,
          sag: (rnd() - 0.5) * 6,
          bucket: Math.floor(rnd() * 4),
          ph: rnd() * F.TAU,
        });
      }
    }
    return threads;
  }

  class Bouquet {
    constructor() {
      this.f = buildFlowers();
      const f = this.f;
      this.threads = buildThreads();
      this.ripples = [];
      this.pollen = [];
      const main = new Stem({ from: [595, 1210], to: f.bud, c1: [600, 900], c2: [640, 450], w: 16 }, 1);
      // Stem keeps going down off the bottom of the screen.
      const root = new Stem({ from: [590, 2000], to: { x: 595, y: 1210, cx: 595, cy: 1210 }, c1: [592, 1750], c2: [594, 1450], w: 17 }, 6);
      root.width = () => 17;
      root.dots = root.dots.concat(new Stem({ w: 17 * 1.5 }, 7).dots);
      this.stems = [
        root,
        main,
        new Stem({ from: { stem: main, t: 0.12 }, to: f.C, c1: [560, 980], c2: [480, 900], w: 13 }, 2),
        new Stem({ from: { stem: main, t: 0.2 }, to: f.W, c1: [640, 900], c2: [720, 800], w: 11 }, 3),
        new Stem({ from: { stem: main, t: 0.28 }, to: f.B, c1: [660, 760], c2: [760, 640], w: 13 }, 4),
        new Stem({ from: { stem: main, t: 0.55 }, to: f.A, c1: [560, 560], c2: [470, 420], w: 13 }, 5),
      ];
      this.stemA = this.stems[5];
      // Order matters: first drawn = furthest back.
      this.back = [f.leaf2, f.leaf1, f.bud];
      this.front = [f.W, f.C, f.A, f.B];
      this.flowers = [f.B, f.A, f.C, f.W, f.bud, f.leaf1, f.leaf2]; // hit-test order (front first)
      // Leaves ride on their stems.
      this.attach = [
        [f.leaf1, { stem: this.stemA, t: 0.15 }],
        [f.leaf2, { stem: main, t: 0.1 }],
      ];
    }

    bake(scale) {
      for (const k in this.f) this.f[k].bake(scale);
    }

    update(dt, t, input) {
      const wind = input ? input.gust : 0;
      for (const k in this.f) this.f[k].update(dt, t, wind);
      for (const s of this.stems) s.update();
      for (const [leaf, at] of this.attach) {
        const [x, y] = at.stem.at(at.t);
        leaf.cx = x + leaf.dx; leaf.cy = y + leaf.dy;
      }
      this.ripples = this.ripples.filter((r) => t - r.t0 < 2.5);
      for (const p of this.pollen) {
        p.vx *= Math.exp(-dt * 1.2);
        p.vy = p.vy * Math.exp(-dt * 1.2) + 40 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.life -= dt;
      }
      this.pollen = this.pollen.filter((p) => p.life > 0);
    }

    emitPollen(x, y, n) {
      for (let i = 0; i < n; i++) {
        const a = Math.random() * F.TAU, sp = 30 + Math.random() * 120;
        this.pollen.push({
          x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 40,
          life: 1.2 + Math.random() * 1.6, max: 2.8, r: 0.8 + Math.random() * 1.8,
          col: Math.random() < 0.6 ? '240,140,50' : '250,220,90',
        });
      }
    }

    drawThreads(ctx, t, pointers) {
      const paths = [new Path2D(), new Path2D(), new Path2D(), new Path2D()];
      const SEG = 8;
      for (const th of this.threads) {
        const path = paths[th.bucket];
        const drift = Math.sin(t * 0.6 + th.ph) * 4;
        for (let s = 0; s <= SEG; s++) {
          const f = s / SEG;
          let x = th.x + f * th.len + drift;
          let y = th.y + f * th.len * th.tilt + Math.sin(f * Math.PI) * th.sag + Math.sin(t * 1.1 + th.ph + f * 3) * 1.2;
          for (const p of pointers) {
            const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
            if (d < 110) {
              const k = 1 - d / 110;
              y += (dy >= 0 ? 1 : -1) * k * k * 38;
            }
          }
          for (const r of this.ripples) {
            const age = t - r.t0;
            const d = Math.hypot(x - r.x, y - r.y);
            const front = d - age * 420;
            if (front < 0 && front > -260) {
              y += Math.sin(front * 0.05) * 12 * Math.exp(-age * 1.4) * Math.exp(-d / 500);
            }
          }
          s ? path.lineTo(x, y) : path.moveTo(x, y);
        }
      }
      const base = [0.08, 0.15, 0.24, 0.36];
      ctx.lineWidth = 0.7;
      for (let i = 0; i < 4; i++) {
        const a = base[i] * (0.85 + 0.15 * Math.sin(t * 0.9 + i * 1.7));
        ctx.strokeStyle = `rgba(235,235,240,${a})`;
        ctx.stroke(paths[i]);
      }
    }

    drawPollen(ctx) {
      for (const p of this.pollen) {
        ctx.fillStyle = `rgba(${p.col},${Math.min(1, p.life / 0.6)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, F.TAU);
        ctx.fill();
      }
    }

    draw(ctx, t, pointers) {
      for (const s of this.stems) s.draw(ctx);
      for (const fl of this.back) fl.draw(ctx, t);
      this.drawThreads(ctx, t, pointers);
      for (const fl of this.front) fl.draw(ctx, t);
      this.drawPollen(ctx);
    }
  }

  F.Bouquet = Bouquet;
})(window.F);
