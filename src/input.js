// Mouse + touch via Pointer Events (Safari + Chrome).
// Drag a flower -> it follows like a rubber band, turns in 3D, springs back.
// Tap a flower -> bloom + pollen. Tap empty space -> gust + ripple.
// Moving across petals ruffles them.
import * as THREE from 'three';
import { clamp, lerp, softClamp } from './util.js';

export class Input {
  constructor(canvas, camera, bouquet) {
    this.canvas = canvas;
    this.camera = camera;
    this.bouquet = bouquet;
    this.pointers = new Map();
    this.time = 0;
    this.onFirst = null;
    this.ray = new THREE.Raycaster();
    this.plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    this.ndc = new THREE.Vector2();
    this.hit = new THREE.Vector3();

    const opts = { passive: false };
    canvas.addEventListener('pointerdown', (e) => this.down(e), opts);
    window.addEventListener('pointermove', (e) => this.move(e), opts);
    window.addEventListener('pointerup', (e) => this.up(e, false), opts);
    window.addEventListener('pointercancel', (e) => this.up(e, true), opts);
    canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') this.pointers.delete(e.pointerId); });
    // iOS Safari: no pinch-zoom, double-tap zoom or long-press menu.
    ['gesturestart', 'gesturechange', 'contextmenu', 'dblclick'].forEach((n) => document.addEventListener(n, (e) => e.preventDefault(), opts));
    document.addEventListener('touchmove', (e) => e.preventDefault(), opts);
  }

  setRay(cx, cy) {
    const r = this.canvas.getBoundingClientRect();
    this.ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(this.ndc, this.camera);
  }

  // Screen point -> world point on the z = 0 plane.
  toWorld(cx, cy) {
    this.setRay(cx, cy);
    this.ray.ray.intersectPlane(this.plane, this.hit);
    return [this.hit.x, this.hit.y];
  }

  getPointer(e) {
    const [x, y] = this.toWorld(e.clientX, e.clientY);
    let p = this.pointers.get(e.pointerId);
    if (!p) {
      p = { id: e.pointerId, x, y, vx: 0, vy: 0, lastT: performance.now(), down: false, flower: null };
      this.pointers.set(e.pointerId, p);
    }
    return [p, x, y];
  }

  pick(cx, cy) {
    this.setRay(cx, cy);
    const hits = this.ray.intersectObjects(this.bouquet.pickables, false);
    for (const h of hits) {
      const o = h.object.userData.owner;
      if (o && o.grab == null) return o;
    }
    // forgiving fallback: closest flower centre
    const [x, y] = this.toWorld(cx, cy);
    let best = null, bd = 1;
    for (const it of this.bouquet.items) {
      if (it.grab != null) continue;
      const c = it.worldCenter;
      const d = Math.hypot(x - c.x, y - c.y) / (it.radius * 0.8);
      if (d < bd) { bd = d; best = it; }
    }
    return best;
  }

  down(e) {
    e.preventDefault();
    if (this.onFirst) { this.onFirst(); this.onFirst = null; }
    try { this.canvas.setPointerCapture(e.pointerId); } catch (_) {}
    const [p, x, y] = this.getPointer(e);
    Object.assign(p, { x, y, vx: 0, vy: 0, down: true, downT: performance.now(), moved: 0 });
    const f = this.pick(e.clientX, e.clientY);
    if (f) {
      p.flower = f;
      f.grab = p.id;
      p.gx = x - f.dx;
      p.gy = y - f.dy;
      f.tx = f.dx;
      f.ty = f.dy;
      this.canvas.classList.add('grabbing');
    }
  }

  move(e) {
    if (e.pointerType !== 'mouse' && !this.pointers.has(e.pointerId)) return;
    if (e.cancelable && e.pointerType !== 'mouse') e.preventDefault();
    const [p, x, y] = this.getPointer(e);
    const now = performance.now();
    const dt = Math.max(1, now - p.lastT) / 1000;
    p.vx = lerp(p.vx, (x - p.x) / dt, 0.5);
    p.vy = lerp(p.vy, (y - p.y) / dt, 0.5);
    if (p.down) p.moved += Math.hypot(x - p.x, y - p.y);
    p.x = x; p.y = y; p.lastT = now;
    if (p.flower) {
      const [tx, ty] = softClamp(x - p.gx, y - p.gy, 120);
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
      else if (f.petals) for (const pt of f.petals) pt.fv += (Math.random() - 0.5) * Math.min(8, Math.hypot(f.dx, f.dy) * 0.08);
    } else if (!cancelled && quick && p.down) {
      this.gustAt(p.x, p.y);
    }
    if (e.pointerType === 'mouse') { p.down = false; p.flower = null; } else this.pointers.delete(e.pointerId);
    if (![...this.pointers.values()].some((q) => q.flower)) this.canvas.classList.remove('grabbing');
  }

  tap(f) {
    f.bloom();
    const pts = f.antherPoints ? f.antherPoints() : [];
    if (pts.length) for (const a of pts) this.bouquet.pollen.emit(a, 7);
    else this.bouquet.pollen.emit(f.worldCenter, 8);
  }

  gustAt(x, y) {
    const b = this.bouquet;
    b.ripples.push({ x, y, t0: this.time });
    for (const f of b.items) {
      const c = f.worldCenter;
      const dx = c.x - x, dy = c.y - y, d = Math.hypot(dx, dy) || 1;
      const fall = Math.exp(-d / 450);
      f.push((dx >= 0 ? -1 : 1) * 0.9 * fall, (dx / d) * 160 * fall, (dy / d) * 160 * fall);
      if (f.petals) for (const pt of f.petals) pt.fv += (Math.random() - 0.5) * 6 * fall;
    }
  }

  activePoints() {
    return [...this.pointers.values()];
  }

  // Every frame: moving pointers push flowers and ruffle petals.
  step(dt, t) {
    this.time = t;
    const now = performance.now();
    for (const p of this.pointers.values()) {
      if (now - p.lastT > 60) { p.vx *= Math.exp(-dt * 12); p.vy *= Math.exp(-dt * 12); }
      if (Math.hypot(p.vx, p.vy) < 15) continue;
      const vx = clamp(p.vx, -2500, 2500), vy = clamp(p.vy, -2500, 2500);
      const strength = p.down ? 1 : 0.55;
      for (const f of this.bouquet.items) {
        const c = f.worldCenter;
        const rx = p.x - c.x, ry = p.y - c.y, d = Math.hypot(rx, ry);
        const R = f.radius * 1.5 + 40;
        if (d < R && f.grab !== p.id) {
          const fall = (1 - d / R) * (1 - d / R) * strength;
          const torque = ((rx * vy - ry * vx) / (d * d + 4000)) * fall * dt * 3;
          f.push(clamp(torque, -0.3, 0.3), vx * fall * dt * 2, vy * fall * dt * 2);
        }
        if (!f.petals) continue;
        for (const pt of f.petals) {
          const tip = f.petalTip(pt);
          const pd = Math.hypot(p.x - tip.x, p.y - tip.y);
          if (pd < 100) {
            const fall = (1 - pd / 100) * strength;
            const a = Math.atan2(tip.y - c.y, tip.x - c.x);
            const perp = -vx * Math.sin(a) + vy * Math.cos(a);
            pt.fv += clamp(perp * 0.0025 * fall, -1.2, 1.2);
          }
        }
      }
    }
  }
}
