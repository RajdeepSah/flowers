// Bud, stems, thread streaks and pollen.
import * as THREE from 'three';
import { rng, lerp, TAU } from './util.js';
import { Swayer } from './flower.js';
import { budTexture, stemTexture } from './textures.js';
import { fiberMaterial } from './petal.js';

// ---------- Bud ----------
export class Bud extends Swayer {
  // o: { pos (base), axis:[x,y,z], length, girth, seed }
  constructor(o) {
    super(o);
    const H = o.length, R = o.girth;
    const pts = [];
    const N = 40;
    for (let i = 0; i <= N; i++) {
      const s = i / N;
      const r = R * Math.pow(Math.sin(Math.PI * Math.pow(s, 0.8)), 0.75) * (0.55 + 0.45 * Math.min(1, s * 3));
      pts.push(new THREE.Vector2(Math.max(0.01, r), s * H));
    }
    const geo = new THREE.LatheGeometry(pts, 40);
    // Three ridges + slight lumpiness, and swap uv so the texture runs along the bud.
    const pos = geo.attributes.position, uv = geo.attributes.uv;
    const rnd = this.rnd;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
      const a = Math.atan2(z, x);
      const k = 1 + 0.09 * Math.cos(3 * a) + 0.02 * Math.sin(7 * a + y * 0.05);
      pos.setXYZ(i, x * k, y, z * k);
      const u = uv.getX(i), v = uv.getY(i);
      uv.setXY(i, v, u);
    }
    geo.computeVertexNormals();
    const t = budTexture(rnd);
    const mat = new THREE.MeshPhysicalMaterial({
      map: t.map, bumpMap: t.bump, bumpScale: 2, roughness: 0.5, sheen: 0.6, sheenColor: new THREE.Color('#e8ffb0'), sheenRoughness: 0.4,
      emissive: new THREE.Color('#ffffff'), emissiveMap: t.map, emissiveIntensity: 0.05,
    });
    this.mat = mat;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.userData.owner = this;
    this.group.add(mesh);
    this.pickables.push(mesh);
    this.length = H;

    // short fibers standing off the surface
    const fp = [], fc = [];
    const nrm = geo.attributes.normal;
    for (let i = 0; i < 700; i++) {
      const vi = Math.floor(rnd() * pos.count);
      const p = new THREE.Vector3().fromBufferAttribute(pos, vi);
      const n = new THREE.Vector3().fromBufferAttribute(nrm, vi);
      n.x += (rnd() - 0.5) * 0.8; n.y += (rnd() - 0.2) * 0.8; n.z += (rnd() - 0.5) * 0.8;
      n.normalize();
      const len = 1.5 + rnd() * 5;
      const e = p.clone().addScaledVector(n, len);
      const b = 0.3 + rnd() * 0.5;
      fp.push(p.x, p.y, p.z, e.x, e.y, e.z);
      fc.push(b * 0.9, b, b * 0.8, b * 0.2, b * 0.25, b * 0.2);
    }
    const fg = new THREE.BufferGeometry();
    fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
    fg.setAttribute('color', new THREE.Float32BufferAttribute(fc, 3));
    const fib = new THREE.LineSegments(fg, fiberMaterial);
    fib.frustumCulled = false;
    this.group.add(fib);

    const axis = new THREE.Vector3().fromArray(o.axis).normalize();
    this.baseQ.setFromUnitVectors(new THREE.Vector3(0, 1, 0), axis);
  }

  get radius() { return this.length * 0.5; }

  update(dt, t, wind) {
    if (dt > 0) this.physics(dt, t, wind);
    this.pose(t);
    this.mat.emissiveIntensity = 0.05 + this.glow * 0.4;
  }
}

// ---------- Stems (tubes rebuilt every frame so they follow the flowers) ----------
let stemTex = null;
export class Stem {
  // o: { from: Vector3 | {stem, t}, to: Swayer | Vector3, back: z offset at the flower end, c1, c2, r0, r1 }
  constructor(o) {
    Object.assign(this, { r0: 7, r1: 5, back: -18, N: 40, R: 8 }, o);
    if (!stemTex) stemTex = stemTexture(rng(5));
    const N = this.N, R = this.R;
    this.pts = Array.from({ length: N + 1 }, () => new THREE.Vector3());
    const nv = (N + 1) * (R + 1);
    this.pos = new Float32Array(nv * 3);
    this.nrm = new Float32Array(nv * 3);
    const uv = new Float32Array(nv * 2);
    const idx = [];
    for (let i = 0; i <= N; i++) {
      for (let j = 0; j <= R; j++) {
        const k = i * (R + 1) + j;
        uv[k * 2] = (i / N) * (o.repeat || 4);
        uv[k * 2 + 1] = j / R;
        if (i < N && j < R) {
          const a = k, b = k + R + 1, c = k + 1, d = k + R + 2;
          idx.push(a, b, c, b, d, c);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nrm, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(idx);
    this.geo = g;
    const mat = new THREE.MeshStandardMaterial({ map: stemTex.map, bumpMap: stemTex.bump, bumpScale: 2, roughness: 0.62 });
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this._a = new THREE.Vector3(); this._b = new THREE.Vector3(); this._c = new THREE.Vector3(); this._d = new THREE.Vector3();
  }

  start(out) {
    if (this.from.stem) return out.copy(this.from.stem.at(this.from.t));
    return out.copy(this.from);
  }

  at(t) {
    const f = t * this.N, i = Math.min(this.N - 1, Math.floor(f));
    return this._d.copy(this.pts[i]).lerp(this.pts[i + 1], f - i);
  }

  update() {
    const p0 = this.start(this._a);
    const p3 = this._b;
    let ddx = 0, ddy = 0;
    if (this.to.group) {
      p3.copy(this.to.group.position);
      p3.z += this.back;
      ddx = p3.x - this.to.center.x;
      ddy = p3.y - this.to.center.y;
    } else p3.copy(this.to);
    const c1 = this.c1, c2 = this.c2;
    const N = this.N, R = this.R;
    for (let i = 0; i <= N; i++) {
      const t = i / N, u = 1 - t;
      const b0 = u * u * u, b1 = 3 * u * u * t, b2 = 3 * u * t * t, b3 = t * t * t;
      this.pts[i].set(
        b0 * p0.x + b1 * (c1.x + ddx * 0.15) + b2 * (c2.x + ddx * 0.55) + b3 * p3.x,
        b0 * p0.y + b1 * (c1.y + ddy * 0.15) + b2 * (c2.y + ddy * 0.55) + b3 * p3.y,
        b0 * p0.z + b1 * c1.z + b2 * c2.z + b3 * p3.z,
      );
    }
    const T = this._c, Nn = new THREE.Vector3(), Bn = new THREE.Vector3(), Zv = new THREE.Vector3(0, 0, 1);
    for (let i = 0; i <= N; i++) {
      const a = this.pts[Math.max(0, i - 1)], b = this.pts[Math.min(N, i + 1)];
      T.subVectors(b, a).normalize();
      Nn.crossVectors(T, Zv).normalize();
      Bn.crossVectors(Nn, T).normalize();
      const r = lerp(this.r0, this.r1, i / N);
      for (let j = 0; j <= R; j++) {
        const th = (j / R) * TAU;
        const cx = Math.cos(th), sx = Math.sin(th);
        const nx = Nn.x * cx + Bn.x * sx, ny = Nn.y * cx + Bn.y * sx, nz = Nn.z * cx + Bn.z * sx;
        const k = (i * (R + 1) + j) * 3;
        this.pos[k] = this.pts[i].x + nx * r;
        this.pos[k + 1] = this.pts[i].y + ny * r;
        this.pos[k + 2] = this.pts[i].z + nz * r;
        this.nrm[k] = nx; this.nrm[k + 1] = ny; this.nrm[k + 2] = nz;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.normal.needsUpdate = true;
  }
}

// ---------- Thread streaks ----------
export class Threads {
  constructor(regions, z, seed) {
    const rnd = rng(seed);
    this.list = [];
    for (const [x0, x1, y0, y1, n, lr] of regions) {
      for (let i = 0; i < n; i++) {
        const len = lr[0] + rnd() * (lr[1] - lr[0]);
        const sx = x0 + rnd() * Math.max(1, x1 - x0 - len * 0.6);
        this.list.push({
          x: sx, y: -(y0 + rnd() * (y1 - y0)), z: z + (rnd() - 0.5) * 60,
          len: Math.min(len, x1 - sx + 40), tilt: (rnd() - 0.5) * 0.06, sag: (rnd() - 0.5) * 6,
          b: 0.03 + Math.pow(rnd(), 1.6) * 0.2, ph: rnd() * TAU,
        });
      }
    }
    this.SEG = 8;
    const nv = this.list.length * this.SEG * 2;
    this.pos = new Float32Array(nv * 3);
    const col = new Float32Array(nv * 3);
    let k = 0;
    for (const th of this.list) {
      for (let s = 0; s < this.SEG * 2; s++) {
        const f = Math.floor((s + 1) / 2) / this.SEG;
        const fade = Math.sin(Math.PI * Math.min(1, Math.max(0, f))) * 0.7 + 0.3;
        col[k * 3] = col[k * 3 + 1] = th.b * fade;
        col[k * 3 + 2] = th.b * fade * 1.04;
        k++;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.geo = g;
    this.mesh = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.mesh.frustumCulled = false;
  }

  update(t, pointers, ripples) {
    let k = 0;
    const P = this.pos, SEG = this.SEG;
    for (const th of this.list) {
      const drift = Math.sin(t * 0.6 + th.ph) * 4;
      let px = 0, py = 0;
      for (let s = 0; s <= SEG; s++) {
        const f = s / SEG;
        const x = th.x + f * th.len + drift;
        let y = th.y - f * th.len * th.tilt - Math.sin(f * Math.PI) * th.sag + Math.sin(t * 1.1 + th.ph + f * 3) * 1.2;
        for (const p of pointers) {
          const dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy);
          if (d < 110) { const q = 1 - d / 110; y += (dy >= 0 ? 1 : -1) * q * q * 38; }
        }
        for (const r of ripples) {
          const age = t - r.t0, d = Math.hypot(x - r.x, y - r.y), front = d - age * 420;
          if (front < 0 && front > -260) y += Math.sin(front * 0.05) * 12 * Math.exp(-age * 1.4) * Math.exp(-d / 500);
        }
        if (s > 0) {
          P[k++] = px; P[k++] = py; P[k++] = th.z;
          P[k++] = x; P[k++] = y; P[k++] = th.z;
        }
        px = x; py = y;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
  }
}

// ---------- Pollen ----------
export class Pollen {
  constructor(max = 500) {
    this.max = max;
    this.items = [];
    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    this.geo = g;
    this.mesh = new THREE.Points(g, new THREE.PointsMaterial({ size: 4, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true }));
    this.mesh.frustumCulled = false;
  }

  emit(p, n) {
    for (let i = 0; i < n && this.items.length < this.max; i++) {
      const a = Math.random() * TAU, sp = 30 + Math.random() * 120;
      this.items.push({
        x: p.x, y: p.y, z: p.z + 10, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp + 40, vz: (Math.random() - 0.3) * 60,
        life: 1.2 + Math.random() * 1.6, c: Math.random() < 0.6 ? [1, 0.5, 0.15] : [1, 0.85, 0.3],
      });
    }
  }

  update(dt) {
    for (const p of this.items) {
      p.vx *= Math.exp(-dt * 1.2);
      p.vy = p.vy * Math.exp(-dt * 1.2) - 40 * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.life -= dt;
    }
    this.items = this.items.filter((p) => p.life > 0);
    for (let i = 0; i < this.max; i++) {
      const p = this.items[i];
      const k = i * 3;
      if (p) {
        const a = Math.min(1, p.life / 0.6);
        this.pos[k] = p.x; this.pos[k + 1] = p.y; this.pos[k + 2] = p.z;
        this.col[k] = p.c[0] * a; this.col[k + 1] = p.c[1] * a; this.col[k + 2] = p.c[2] * a;
      } else {
        this.col[k] = this.col[k + 1] = this.col[k + 2] = 0;
      }
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }
}
