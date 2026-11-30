// A swaying 3D object (flower, bud, leaf) with springs for wind, drag and bloom.
import * as THREE from 'three';
import { rng, deg, clamp, noise1, reducedMotion } from './util.js';
import { petalShape, petalGeometry, fiberGeometry, fiberMaterial } from './petal.js';
import { petalTextures, antherTexture } from './textures.js';

const Z = new THREE.Vector3(0, 0, 1);
const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const tmpV = new THREE.Vector3();

// Base class: position/rotation springs around a pivot.
export class Swayer {
  constructor(o) {
    Object.assign(this, { sway: 1, stiff: 1, z: 0 }, o);
    if (reducedMotion) this.sway *= 0.35;
    this.rnd = rng(this.seed * 7919 + 3);
    this.group = new THREE.Group();
    this.center = new THREE.Vector3(o.pos[0], -o.pos[1], o.pos[2] || 0);
    this.pivot = o.pivot ? new THREE.Vector2(o.pivot[0], -o.pivot[1]) : new THREE.Vector2(this.center.x, this.center.y);
    this.baseQ = new THREE.Quaternion();
    this.ang = 0; this.av = 0;
    this.dx = 0; this.dy = 0; this.vx = 0; this.vy = 0;
    this.tx = 0; this.ty = 0;
    this.open = 0; this.ov = 0;
    this.glow = 0;
    this.grab = null;
    this.phase = this.rnd() * 100;
    this.pickables = [];
    this.anchor = null; // optional function returning a Vector3 the object rides on
  }

  push(torque, fx, fy) {
    this.av += torque / this.stiff;
    this.vx += fx / this.stiff;
    this.vy += fy / this.stiff;
  }

  bloom() {
    this.ov += 3;
    this.glow = 1;
  }

  physics(dt, t, wind) {
    const w = (noise1(t * 0.35 + this.phase) * 2 - 1) * 0.8 + Math.sin(t * 0.8 + this.phase) * 0.35 + wind;
    const targetAng = w * 0.03 * this.sway;
    let tx = w * 2.5 * this.sway, ty = 0, k = 26, c = 3.2;
    if (this.grab != null) { tx = this.tx; ty = this.ty; k = 110; c = 14; }
    const k2 = k / this.stiff;
    this.av += ((-22 * (this.ang - targetAng)) / this.stiff - 2.6 * this.av) * dt;
    this.ang = clamp(this.ang + this.av * dt, -0.6, 0.6);
    this.vx += (-k2 * (this.dx - tx) - c * this.vx) * dt;
    this.vy += (-k2 * (this.dy - ty) - c * this.vy) * dt;
    this.dx += this.vx * dt;
    this.dy += this.vy * dt;
    this.ov += (-55 * this.open - 6 * this.ov) * dt;
    this.open += this.ov * dt;
    this.glow *= Math.exp(-dt * 1.6);
  }

  // Place the group in the world.
  pose(t) {
    if (this.anchor) {
      const a = this.anchor();
      this.group.position.set(a.x + this.dx, a.y + this.dy, a.z);
    } else {
      const ox = this.center.x - this.pivot.x, oy = this.center.y - this.pivot.y;
      const c = Math.cos(this.ang), s = Math.sin(this.ang);
      this.group.position.set(this.pivot.x + ox * c - oy * s + this.dx, this.pivot.y + ox * s + oy * c + this.dy, this.center.z);
    }
    // Dragging turns the object a little in 3D so its shape and lighting change.
    const amb = Math.sin(t * 0.5 + this.phase) * 0.04 * this.sway;
    tmpE.set(clamp(-this.dy * 0.004, -0.55, 0.55) + amb * 0.5, clamp(this.dx * 0.004, -0.55, 0.55) + amb, this.ang);
    tmpQ.setFromEuler(tmpE);
    this.group.quaternion.multiplyQuaternions(tmpQ, this.baseQ);
  }

  get worldCenter() {
    return this.group.position;
  }
}

function facingQuat(facing, roll) {
  const f = new THREE.Vector3().fromArray(facing).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(Z, f);
  const r = new THREE.Quaternion().setFromAxisAngle(f, deg(roll || 0));
  return r.multiply(q);
}

let antherTex = null;
const filamentMat = new THREE.MeshStandardMaterial({ color: '#d2dc50', roughness: 0.42, emissive: '#4a5200', emissiveIntensity: 0.35 });
const pistilMat = new THREE.MeshStandardMaterial({ color: '#86ac3e', roughness: 0.38, emissive: '#1a3000', emissiveIntensity: 0.3 });
const stigmaMat = new THREE.MeshStandardMaterial({ color: '#557f26', roughness: 0.5 });
const throatMat = new THREE.MeshStandardMaterial({ color: '#7c9a2c', roughness: 0.7 });

// A flower made of curved 3D petals (also used for the wilted flower and leaves).
export class Flower extends Swayer {
  // o: { pos, pivot, facing, roll, kind, petals:[{phi, lift, ...shape}], stamens, fibers, seed }
  constructor(o, quality) {
    super(o);
    this.kind = o.kind || 'lily';
    this.baseQ.copy(facingQuat(o.facing || [0, 0, 1], o.roll));
    const texSize = quality.texSize;
    this.petals = [];
    this.maxL = 0;
    o.petals.forEach((pd, i) => {
      const shape = petalShape(Object.assign({ seed: o.seed * 10 + i * 1.37 }, pd));
      const geo = petalGeometry(shape, quality.segU, quality.segV);
      const t = petalTextures(shape, this.kind, this.rnd, this.kind === 'leaf' ? texSize / 2 : texSize);
      const common = { roughness: 0.6, metalness: 0, sheen: 0.4, sheenRoughness: 0.5, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.03 };
      const sheenColor = new THREE.Color(this.kind === 'lily' ? '#ff6f9f' : this.kind === 'wilted' ? '#e8c060' : '#90d080');
      const front = new THREE.MeshPhysicalMaterial(Object.assign({}, common, {
        map: t.front.map, emissiveMap: t.front.map, bumpMap: t.front.bump, bumpScale: 2.2, sheenColor, side: THREE.FrontSide, shadowSide: THREE.DoubleSide,
      }));
      const back = new THREE.MeshPhysicalMaterial(Object.assign({}, common, {
        map: t.back.map, emissiveMap: t.back.map, bumpMap: t.back.bump, bumpScale: 1.4, sheenColor, side: THREE.BackSide,
      }));
      const mFront = new THREE.Mesh(geo, front);
      const mBack = new THREE.Mesh(geo, back);
      mFront.castShadow = true;
      mFront.receiveShadow = mBack.receiveShadow = true;
      mFront.userData.owner = mBack.userData.owner = this;
      const fib = new THREE.LineSegments(fiberGeometry(shape, this.rnd, o.fibers || {}), fiberMaterial);
      fib.frustumCulled = false;
      const spin = new THREE.Group();
      spin.rotation.z = deg(pd.phi);
      const hinge = new THREE.Group();
      hinge.add(mFront, mBack, fib);
      spin.add(hinge);
      this.group.add(spin);
      this.pickables.push(mFront, mBack);
      this.petals.push({
        spin, hinge, front, back, shape, phi: deg(pd.phi), lift: deg(pd.lift || 0),
        fl: 0, fv: 0, ph: this.rnd() * 6.28, tip: new THREE.Vector3(),
      });
      this.maxL = Math.max(this.maxL, shape.L);
    });
    if (o.stamens) this.buildStamens(o.stamens);
    if (this.kind === 'lily') {
      const throat = new THREE.Mesh(new THREE.SphereGeometry(10, 16, 10), throatMat);
      throat.scale.set(1, 1, 0.5);
      throat.position.z = -4;
      this.group.add(throat);
    }
  }

  buildStamens(s) {
    if (!antherTex) antherTex = antherTexture(rng(99));
    const antherMat = new THREE.MeshStandardMaterial({ map: antherTex.map, bumpMap: antherTex.bump, bumpScale: 3, roughness: 0.95 });
    this.antherMat = antherMat;
    // gravity in the flower's local frame
    const down = new THREE.Vector3(0, -1, 0).applyQuaternion(this.baseQ.clone().invert());
    const side = new THREE.Vector3().fromArray(s.lean || [0, 0, 0]).applyQuaternion(this.baseQ.clone().invert());
    this.stamens = [];
    const n = s.n || 6;
    const make = (dir, len, radius, isPistil) => {
      const g = new THREE.Group();
      const p0 = new THREE.Vector3(0, 0, 4);
      const p1 = dir.clone().multiplyScalar(len * 0.55);
      const p2 = dir.clone().multiplyScalar(len).addScaledVector(down, len * (s.droop || 0.2) * 0.5);
      const curve = new THREE.QuadraticBezierCurve3(p0, p1, p2);
      const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 18, radius, 7, false), isPistil ? pistilMat : filamentMat);
      tube.castShadow = true;
      g.add(tube);
      const tan = curve.getTangent(1);
      if (isPistil) {
        for (let k = 0; k < 3; k++) {
          const st = new THREE.Mesh(new THREE.SphereGeometry(4.2, 10, 8), stigmaMat);
          const a = (k / 3) * Math.PI * 2;
          const perp = new THREE.Vector3(Math.cos(a), Math.sin(a), 0).cross(tan).normalize();
          st.position.copy(p2).addScaledVector(perp, 3.2).addScaledVector(tan, 2);
          g.add(st);
        }
      } else {
        const an = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), antherMat);
        let perp = new THREE.Vector3(this.rnd() - 0.5, this.rnd() - 0.5, this.rnd() - 0.5).cross(tan).normalize();
        const third = new THREE.Vector3().crossVectors(tan, perp).normalize();
        an.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(perp, third, tan));
        an.scale.set(14 * (s.size || 1), 5.2 * (s.size || 1), 5.2 * (s.size || 1));
        an.position.copy(p2);
        an.castShadow = true;
        g.add(an);
        g.userData.tip = p2.clone();
      }
      this.group.add(g);
      return { g, w: 0, wv: 0, ax: this.rnd() - 0.5, ay: this.rnd() - 0.5 };
    };
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (this.rnd() - 0.5) * 0.5;
      const dir = new THREE.Vector3(Math.cos(a), Math.sin(a), 0).multiplyScalar(s.spread || 0.35)
        .add(new THREE.Vector3(0, 0, 1)).add(side).normalize();
      this.stamens.push(make(dir, s.len * (0.85 + this.rnd() * 0.2), 2.6, false));
    }
    const pdir = new THREE.Vector3(0, 0, 1).add(side).normalize();
    this.stamens.push(make(pdir, s.len * 1.08, 3.6, true));
  }

  bloom() {
    super.bloom();
    for (const p of this.petals) p.fv += (this.rnd() - 0.5) * 8;
    if (this.stamens) for (const s of this.stamens) s.wv += (this.rnd() - 0.5) * 14;
  }

  get radius() {
    return this.maxL * 0.7;
  }

  // World positions of the anthers (for pollen).
  antherPoints() {
    if (!this.stamens) return [];
    return this.stamens.filter((s) => s.g.userData.tip).map((s) => s.g.localToWorld(s.g.userData.tip.clone()));
  }

  petalTip(p) {
    p.tip.set(p.shape.L * 0.8, 0, 0);
    return p.hinge.localToWorld(p.tip);
  }

  update(dt, t, wind) {
    if (dt > 0) {
      this.physics(dt, t, wind);
      for (const p of this.petals) {
        const n = (noise1(t * 0.9 + p.ph * 10) - 0.5) * 3;
        p.fv += (-70 * p.fl - 4.5 * p.fv + n) * dt;
        p.fl = clamp(p.fl + p.fv * dt, -0.5, 0.5);
      }
      if (this.stamens) {
        for (const s of this.stamens) {
          s.wv += (-60 * s.w - 3.5 * s.wv - this.av * 0.8) * dt;
          s.w = clamp(s.w + s.wv * dt, -0.5, 0.5);
        }
      }
    }
    this.pose(t);
    const open = this.open;
    for (const p of this.petals) {
      const breathe = Math.sin(t * 1.1 + p.ph) * 0.015;
      p.hinge.rotation.y = -(p.lift + p.fl * 0.8 + breathe - open * 0.25);
      p.spin.rotation.z = p.phi + p.fl * 0.25;
      const sc = 1 + open * 0.06;
      p.hinge.scale.setScalar(sc);
      const e = (this.kind === 'wilted' ? 0.12 : 0.03) + this.glow * 0.45;
      p.front.emissiveIntensity = e;
      p.back.emissiveIntensity = e;
    }
    if (this.stamens) for (const s of this.stamens) { s.g.rotation.x = s.w * s.ax; s.g.rotation.y = s.w * s.ay; }
  }
}
