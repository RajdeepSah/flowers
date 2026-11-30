// One flower (or bud / leaf): a set of petal images around a centre, optional
// stamens, and springs that make it sway, flutter, bloom and bounce back.
(function (F) {
  // 2x2 matrix helpers: [a, b, c, d] maps (x,y) -> (a*x + c*y, b*x + d*y)
  function rot(t) { const c = Math.cos(t), s = Math.sin(t); return [c, s, -s, c]; }
  function mul(m, n) {
    return [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1], m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3]];
  }
  function apply(m, x, y) { return [m[0] * x + m[2] * y, m[1] * x + m[3] * y]; }

  class Flower {
    // o: { x, y, pivot:{x,y}, rot, tilt, tiltAxis, sway, petals:[...], stamens:{...}, seed, throat }
    constructor(o) {
      Object.assign(this, { rot: 0, tilt: 1, tiltAxis: 0, sway: 1, stiff: 1 }, o);
      if (F.reducedMotion) this.sway *= 0.35;
      const rnd = F.rng(this.seed * 7919 + 3);
      this.rnd = rnd;
      this.pivot = this.pivot || { x: this.x, y: this.y };
      this.ang = 0; this.av = 0;            // sway angle around pivot
      this.dx = 0; this.dy = 0; this.vx = 0; this.vy = 0; // positional offset
      this.tx = 0; this.ty = 0;             // grab target offset
      this.open = 0; this.ov = 0;           // bloom pulse
      this.glow = 0;
      this.grab = null;
      this.phase = rnd() * 100;
      this.petals = this.petals.map((p, i) => ({
        def: Object.assign({ seed: this.seed * 13 + i * 1.7, pal: 'lily' }, p),
        a: F.deg(p.a),
        fl: 0, fv: 0,
        ph: rnd() * F.TAU,
        sprite: null,
      }));
      if (this.stamens) {
        const s = this.stamens;
        const n = s.n || 6;
        this.stamenList = [];
        for (let i = 0; i < n; i++) {
          const f = n === 1 ? 0 : i / (n - 1) - 0.5;
          this.stamenList.push({
            a: F.deg(s.dir + f * s.spread + (rnd() - 0.5) * 8),
            len: s.len * (0.82 + rnd() * 0.22),
            curl: (rnd() - 0.5) * 0.35 + (s.curl || 0),
            ar: (rnd() - 0.5) * 1.2,
            w: 0, wv: 0,
            dots: Array.from({ length: 6 }, () => [(rnd() - 0.5) * 1.6, (rnd() - 0.5) * 0.6, 0.5 + rnd() * 0.8]),
          });
        }
        this.pistil = { a: F.deg(s.dir + (s.pistil || 0)), len: s.len * 1.08, curl: 0.12, w: 0, wv: 0 };
      }
      // Base squash matrix (lets a flower look tilted away from us).
      this.S = mul(mul(rot(F.deg(this.tiltAxis)), [1, 0, 0, this.tilt]), rot(-F.deg(this.tiltAxis)));
      this.update(0, 0, 0);
    }

    bake(scale) {
      for (const p of this.petals) p.sprite = F.paintPetal(p.def, scale, p.def.pal);
    }

    // Current centre and transform.
    pose() {
      const px = this.pivot.x, py = this.pivot.y;
      const [rx, ry] = apply(rot(this.ang), this.x - px, this.y - py);
      this.cx = px + rx + this.dx;
      this.cy = py + ry + this.dy;
      this.M = mul(rot(F.deg(this.rot) + this.ang), this.S);
    }

    // Approximate radius used for touch hit tests.
    get radius() {
      if (this._r) return this._r;
      let m = 0;
      for (const p of this.petals) m = Math.max(m, p.def.L);
      return (this._r = m * 0.7);
    }

    petalTip(p) {
      const s = 1 + this.open * 0.12;
      const [x, y] = apply(this.M, Math.cos(p.a + p.fl) * p.def.L * 0.8 * s, Math.sin(p.a + p.fl) * p.def.L * 0.8 * s);
      return [this.cx + x, this.cy + y];
    }

    // Distance to a touch point, relative to the hit radius (< 1 means hit).
    hitDist(x, y) {
      if (this.petals.length === 1) {
        const p = this.petals[0];
        const [mx, my] = apply(this.M, Math.cos(p.a) * p.def.L * 0.5, Math.sin(p.a) * p.def.L * 0.5);
        return Math.hypot(x - this.cx - mx, y - this.cy - my) / (p.def.L * 0.5);
      }
      return Math.hypot(x - this.cx, y - this.cy) / this.radius;
    }

    // ---- interaction hooks ----
    push(torque, fx, fy) {
      this.av += torque / this.stiff;
      this.vx += fx / this.stiff;
      this.vy += fy / this.stiff;
    }

    bloom() {
      this.ov += 3.2;
      this.glow = 1;
      for (const p of this.petals) p.fv += (this.rnd() - 0.5) * 9;
      if (this.stamenList) for (const s of this.stamenList) s.wv += (this.rnd() - 0.5) * 16;
      if (this.pistil) this.pistil.wv += (this.rnd() - 0.5) * 10;
    }

    antherPoints() {
      if (!this.stamenList) return [];
      return this.stamenList.map((s) => {
        const a = s.a + this.ang + s.w;
        return [this.cx + Math.cos(a) * s.len, this.cy + Math.sin(a) * s.len];
      });
    }

    update(dt, t, wind) {
      if (dt > 0) {
        // Wind target: slow noisy sway.
        const w = (F.noise1(t * 0.35 + this.phase) * 2 - 1) * 0.8 + Math.sin(t * 0.8 + this.phase) * 0.35 + wind;
        const targetAng = w * 0.03 * this.sway;
        let tx = w * 2.5 * this.sway, ty = 0;
        let k = 26, c = 3.2;
        if (this.grab) { tx = this.tx; ty = this.ty; k = 110; c = 14; }
        const k2 = k / this.stiff;
        this.av += (-22 * (this.ang - targetAng) / this.stiff - 2.6 * this.av) * dt;
        this.ang += this.av * dt;
        this.vx += (-k2 * (this.dx - tx) - c * this.vx) * dt;
        this.vy += (-k2 * (this.dy - ty) - c * this.vy) * dt;
        this.dx += this.vx * dt;
        this.dy += this.vy * dt;
        this.ang = F.clamp(this.ang, -0.6, 0.6);

        this.ov += (-55 * this.open - 6 * this.ov) * dt;
        this.open += this.ov * dt;
        this.glow *= Math.exp(-dt * 1.6);

        for (const p of this.petals) {
          const n = (F.noise1(t * 0.9 + p.ph * 10) - 0.5) * 3;
          p.fv += (-70 * p.fl - 4.5 * p.fv + n) * dt;
          p.fl += p.fv * dt;
          p.fl = F.clamp(p.fl, -0.5, 0.5);
        }
        if (this.stamenList) {
          for (const s of this.stamenList.concat([this.pistil])) {
            s.wv += (-60 * s.w - 3.5 * s.wv - this.av * 0.8) * dt;
            s.w += s.wv * dt;
            s.w = F.clamp(s.w, -0.6, 0.6);
          }
        }
      }
      this.pose();
    }

    drawPetals(ctx, t) {
      const M = this.M;
      ctx.save();
      ctx.transform(M[0], M[1], M[2], M[3], this.cx, this.cy);
      const s = 1 + this.open * 0.12;
      const passes = this.glow > 0.02 ? 2 : 1;
      for (let pass = 0; pass < passes; pass++) {
        if (pass === 1) {
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = this.glow * 0.45;
        }
        for (const p of this.petals) {
          const sp = p.sprite;
          if (!sp) continue;
          const breathe = 1 + Math.sin(t * 1.2 + p.ph) * 0.012;
          ctx.save();
          ctx.rotate(p.a + p.fl);
          ctx.scale(s * breathe, s * (2 - breathe));
          ctx.drawImage(sp.canvas, sp.ox, sp.oy, sp.w, sp.h);
          ctx.restore();
        }
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      if (this.throat) {
        const r = this.throat;
        const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
        g.addColorStop(0, 'rgba(225,235,110,0.95)');
        g.addColorStop(0.45, 'rgba(240,170,50,0.55)');
        g.addColorStop(1, 'rgba(230,60,60,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, F.TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    drawStamens(ctx) {
      if (!this.stamenList) return;
      const sz = this.stamens.size || 1;
      ctx.save();
      ctx.translate(this.cx, this.cy);
      ctx.lineCap = 'round';
      const curve = (s, w1, col) => {
        const a = s.a + this.ang + s.w;
        const ex = Math.cos(a) * s.len, ey = Math.sin(a) * s.len;
        const mx = ex * 0.5 - ey * s.curl, my = ey * 0.5 + ex * s.curl;
        ctx.strokeStyle = col;
        ctx.lineWidth = w1;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(mx, my, ex, ey);
        ctx.stroke();
        return [ex, ey, Math.atan2(ey - my, ex - mx)];
      };
      // Pistil (behind the stamens).
      const pe = curve(this.pistil, 5 * sz, '#6f9a32');
      curve(this.pistil, 2 * sz, 'rgba(200,230,110,0.8)');
      ctx.fillStyle = '#5c8a2a';
      for (let k = 0; k < 3; k++) {
        const a = pe[2] + (k - 1) * 1.1;
        ctx.beginPath();
        ctx.arc(pe[0] + Math.cos(a) * 3.5 * sz, pe[1] + Math.sin(a) * 3.5 * sz, 3.6 * sz, 0, F.TAU);
        ctx.fill();
      }
      // Stamens.
      for (const s of this.stamenList) {
        const [ex, ey, ang] = curve(s, 5.6 * sz, '#a6c43a');
        curve(s, 2.6 * sz, 'rgba(244,240,96,0.95)');
        ctx.save();
        ctx.translate(ex, ey);
        ctx.rotate(ang + Math.PI / 2 + s.ar);
        ctx.fillStyle = '#9c3612';
        ctx.beginPath();
        ctx.ellipse(0, 0, 14 * sz, 5.4 * sz, 0, 0, F.TAU);
        ctx.fill();
        ctx.fillStyle = '#d8661f';
        ctx.beginPath();
        ctx.ellipse(-0.5 * sz, -1 * sz, 11 * sz, 3.4 * sz, 0, 0, F.TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(250,170,70,0.9)';
        for (const d of s.dots) {
          ctx.beginPath();
          ctx.arc(d[0] * 6.5 * sz, d[1] * 5 * sz, d[2] * sz, 0, F.TAU);
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.restore();
    }

    draw(ctx, t) {
      this.drawPetals(ctx, t);
      this.drawStamens(ctx);
    }
  }

  F.Flower = Flower;
})(window.F);
