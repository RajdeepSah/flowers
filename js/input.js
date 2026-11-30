// Mouse + touch (Pointer Events work in Safari and Chrome).
// Drag a flower -> it follows like a rubber band and springs back.
// Tap a flower  -> bloom + pollen. Tap empty space -> gust + ripple.
// Moving across petals ruffles them.
(function (F) {
  class Input {
    constructor(canvas, bouquet, toDesign) {
      this.canvas = canvas;
      this.bouquet = bouquet;
      this.toDesign = toDesign;
      this.pointers = new Map();
      this.gust = 0;
      this.time = 0;
      this.onFirst = null;

      const opts = { passive: false };
      canvas.addEventListener('pointerdown', (e) => this.down(e), opts);
      window.addEventListener('pointermove', (e) => this.move(e), opts);
      window.addEventListener('pointerup', (e) => this.up(e, false), opts);
      window.addEventListener('pointercancel', (e) => this.up(e, true), opts);
      canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') this.pointers.delete(e.pointerId); });
      // iOS Safari: stop pinch-zoom, double-tap zoom and long-press menus.
      ['gesturestart', 'gesturechange', 'contextmenu'].forEach((n) => document.addEventListener(n, (e) => e.preventDefault(), opts));
      document.addEventListener('touchmove', (e) => e.preventDefault(), opts);
      document.addEventListener('dblclick', (e) => e.preventDefault(), opts);
    }

    getPointer(e) {
      let p = this.pointers.get(e.pointerId);
      const [x, y] = this.toDesign(e.clientX, e.clientY);
      if (!p) {
        p = { id: e.pointerId, x, y, vx: 0, vy: 0, lastT: performance.now(), down: false, flower: null };
        this.pointers.set(e.pointerId, p);
      }
      return [p, x, y];
    }

    down(e) {
      e.preventDefault();
      if (this.onFirst) { this.onFirst(); this.onFirst = null; }
      try { this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
      const [p, x, y] = this.getPointer(e);
      Object.assign(p, { x, y, vx: 0, vy: 0, down: true, downT: performance.now(), sx: x, sy: y, moved: 0 });
      // Grab the closest flower under the finger that nobody else holds.
      let best = null, bestD = 1;
      for (const f of this.bouquet.flowers) {
        if (f.grab != null) continue;
        const d = f.hitDist(x, y);
        if (d < bestD) { bestD = d; best = f; }
      }
      if (best) {
        p.flower = best;
        best.grab = p.id;
        p.gx = x - best.dx;
        p.gy = y - best.dy;
        best.tx = best.dx;
        best.ty = best.dy;
        this.canvas.classList.add('grabbing');
      }
    }

    move(e) {
      if (e.pointerType !== 'mouse' && !this.pointers.has(e.pointerId)) return;
      if (e.cancelable && e.pointerType !== 'mouse') e.preventDefault();
      const [p, x, y] = this.getPointer(e);
      const now = performance.now();
      const dt = Math.max(1, now - p.lastT) / 1000;
      const k = 0.5;
      p.vx = F.lerp(p.vx, (x - p.x) / dt, k);
      p.vy = F.lerp(p.vy, (y - p.y) / dt, k);
      if (p.down) p.moved += Math.hypot(x - p.x, y - p.y);
      p.x = x; p.y = y; p.lastT = now;
      if (p.flower) {
        const [tx, ty] = F.softClamp(x - p.gx, y - p.gy, 120);
        p.flower.tx = tx;
        p.flower.ty = ty;
      }
    }

    up(e, cancelled) {
      const p = this.pointers.get(e.pointerId);
      if (!p) return;
      const quick = performance.now() - (p.downT || 0) < 320 && p.moved < 14;
      if (p.flower) {
        const f = p.flower;
        f.grab = null;
        f.tx = 0; f.ty = 0;
        if (!cancelled && quick) this.tap(f);
        else for (const pt of f.petals) pt.fv += (Math.random() - 0.5) * Math.min(8, Math.hypot(f.dx, f.dy) * 0.08);
      } else if (!cancelled && quick && p.down) {
        this.gustAt(p.x, p.y);
      }
      if (e.pointerType === 'mouse') { p.down = false; p.flower = null; } else this.pointers.delete(e.pointerId);
      if (![...this.pointers.values()].some((q) => q.flower)) this.canvas.classList.remove('grabbing');
    }

    tap(f) {
      f.bloom();
      const b = this.bouquet;
      const anthers = f.antherPoints();
      if (anthers.length) for (const [x, y] of anthers) b.emitPollen(x, y, 7);
      else b.emitPollen(f.cx, f.cy, 6);
    }

    gustAt(x, y) {
      const b = this.bouquet;
      b.ripples.push({ x, y, t0: this.time });
      for (const f of b.flowers) {
        const dx = f.cx - x, dy = f.cy - y, d = Math.hypot(dx, dy) || 1;
        const fall = Math.exp(-d / 450);
        f.push((dx >= 0 ? 1 : -1) * 0.9 * fall, (dx / d) * 160 * fall, (dy / d) * 160 * fall);
        for (const pt of f.petals) pt.fv += (Math.random() - 0.5) * 6 * fall;
      }
    }

    // Points used to bend the thread streaks.
    activePoints() {
      return [...this.pointers.values()];
    }

    // Called every frame: moving pointers push flowers and ruffle petals.
    step(dt, t) {
      this.time = t;
      for (const p of this.pointers.values()) {
        // velocity fades when the pointer stops
        if (performance.now() - p.lastT > 60) { p.vx *= Math.exp(-dt * 12); p.vy *= Math.exp(-dt * 12); }
        const speed = Math.hypot(p.vx, p.vy);
        if (speed < 15) continue;
        const vx = F.clamp(p.vx, -2500, 2500), vy = F.clamp(p.vy, -2500, 2500);
        const strength = p.down ? 1 : 0.55;
        for (const f of this.bouquet.flowers) {
          const rx = p.x - f.cx, ry = p.y - f.cy;
          const d = Math.hypot(rx, ry);
          const R = f.radius * 1.5 + 40;
          if (d < R && f.grab !== p.id) {
            const fall = (1 - d / R) * (1 - d / R) * strength;
            const torque = ((rx * vy - ry * vx) / (d * d + 4000)) * fall * dt * 3;
            f.push(F.clamp(torque, -0.3, 0.3), vx * fall * dt * 2, vy * fall * dt * 2);
          }
          for (const pt of f.petals) {
            const [tx, ty] = f.petalTip(pt);
            const pd = Math.hypot(p.x - tx, p.y - ty);
            if (pd < 100) {
              const fall = (1 - pd / 100) * strength;
              const a = Math.atan2(ty - f.cy, tx - f.cx);
              const perp = -vx * Math.sin(a) + vy * Math.cos(a);
              pt.fv += F.clamp(perp * 0.0025 * fall, -1.2, 1.2);
            }
          }
        }
      }
    }
  }

  F.Input = Input;
})(window.F);
