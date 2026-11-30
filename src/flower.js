// A swaying 3D object (flower, bud, leaf) with springs for wind, drag and bloom.
import * as THREE from 'three';
import { rng, deg, clamp, noise1, reducedMotion } from './util.js';
import { petalShape, petalGeometry, fiberGeometry, fiberMaterial } from './petal.js';
import { petalTextures, antherTexture } from './textures.js';
import { petalShading, makePetalUniforms } from './shading.js';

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
const filamentMat = petalShading(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.32, sheen: 0.4, sheenColor: new THREE.Color('#f4ffb0'), emissive: '#3a4400', emissiveIntensity: 0.25 }),
  makePetalUniforms(1, 0.9, '#ffff99'), { flex: false });
const pistilMat = petalShading(new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, sheen: 0.3, sheenColor: new THREE.Color('#e0ffa0'), emissive: '#1a3000', emissiveIntensity: 0.25 }),
  makePetalUniforms(1, 0.7, '#ccff88'), { flex: false });
const stigmaMat = new THREE.MeshPhysicalMaterial({ color: '#4f6c22', roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.15 }); // sticky, wet look
const throatMat = new THREE.MeshStandardMaterial({ color: '#7c9a2c', roughness: 0.7 });
const pollenGrainMat = new THREE.PointsMaterial({ size: 1.7, vertexColors: true, sizeAttenuation: true });

// Tube whose radius and colour change along its length (filaments, pistil).
function taperTube(curve, segs, radial, r0, r1, cols) {
  const frames = curve.computeFrenetFrames(segs, false);
  const pos = [], nrm = [], col = [], idx = [];
  const c = new THREE.Color(), ca = new THREE.Color(), cb = new THREE.Color();
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const P = curve.getPointAt(t);
    const N = frames.normals[i], B = frames.binormals[i];
    const r = (r0 + (r1 - r0) * t) * (1 + 0.35 * Math.exp(-t * 18));
    let k = 0;
    while (k < cols.length - 2 && t > cols[k + 1][0]) k++;
    const f = Math.min(1, Math.max(0, (t - cols[k][0]) / (cols[k + 1][0] - cols[k][0])));
    c.copy(ca.set(cols[k][1])).lerp(cb.set(cols[k + 1][1]), f);
    for (let j = 0; j <= radial; j++) {
      const th = (j / radial) * Math.PI * 2;
      const nx = N.x * Math.cos(th) + B.x * Math.sin(th);
      const ny = N.y * Math.cos(th) + B.y * Math.sin(th);
      const nz = N.z * Math.cos(th) + B.z * Math.sin(th);
      pos.push(P.x + nx * r, P.y + ny * r, P.z + nz * r);
      nrm.push(nx, ny, nz);
      col.push(c.r, c.g, c.b);
      if (i < segs && j < radial) {
        const a = i * (radial + 1) + j;
        idx.push(a, a + radial + 1, a + 1, a + radial + 1, a + radial + 2, a + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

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
      const lily = this.kind === 'lily';
      const common = { roughness: 1, metalness: 0, sheen: 0.4, sheenRoughness: 0.5, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.03 };
      const sheenColor = new THREE.Color(lily ? '#ff6f9f' : this.kind === 'wilted' ? '#e8c060' : '#90d080');
      const uniforms = makePetalUniforms(shape.L, this.kind === 'leaf' ? 0.2 : 0.38, lily ? '#ff3c80' : this.kind === 'wilted' ? '#ffd070' : '#a0ff80');
      const front = petalShading(new THREE.MeshPhysicalMaterial(Object.assign({}, common, {
        map: t.front.map, emissiveMap: t.front.map, bumpMap: t.front.surf, roughnessMap: t.front.surf, bumpScale: 2.4,
        sheenColor, side: THREE.FrontSide, shadowSide: THREE.DoubleSide,
      })), uniforms);
      const back = petalShading(new THREE.MeshPhysicalMaterial(Object.assign({}, common, {
        map: t.back.map, emissiveMap: t.back.map, bumpMap: t.back.surf, roughnessMap: t.back.surf, bumpScale: 1.4, sheenColor, side: THREE.BackSide,
      })), uniforms);
      const mFront = new THREE.Mesh(geo, front);
      const mBack = new THREE.Mesh(geo, back);
      mFront.castShadow = true;
      mFront.receiveShadow = mBack.receiveShadow = true;
      mFront.userData.owner = mBack.userData.owner = this;
      const fibMat = petalShading(fiberMaterial.clone(), uniforms, { translucent: false });
      const fib = new THREE.LineSegments(fiberGeometry(shape, this.rnd, o.fibers || {}), fibMat);
      fib.frustumCulled = false;
      const spin = new THREE.Group();
      spin.rotation.z = deg(pd.phi);
      const hinge = new THREE.Group();
      hinge.add(mFront, mBack, fib);
      spin.add(hinge);
      this.group.add(spin);
      this.pickables.push(mFront, mBack);
      this.petals.push({
        spin, hinge, front, back, shape, uniforms, phi: deg(pd.phi), lift: deg(pd.lift || 0),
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
    const antherMat = new THREE.MeshStandardMaterial({ map: antherTex.map, bumpMap: antherTex.bump, bumpScale: 4, roughness: 0.92 });
    this.antherMat = antherMat;
    // gravity in the flower's local frame
    const down = new THREE.Vector3(0, -1, 0).applyQuaternion(this.baseQ.clone().invert());
    const side = new THREE.Vector3().fromArray(s.lean || [0, 0, 0]).applyQuaternion(this.baseQ.clone().invert());
    this.stamens = [];
    const n = s.n || 6;
    const up = down.clone().negate();
    const make = (dir, len, radius, isPistil) => {
      const g = new THREE.Group();
      const droop = len * (s.droop || 0.2) * 0.5;
      const p0 = new THREE.Vector3(0, 0, 4);
      const p1 = dir.clone().multiplyScalar(len * 0.4);
      const p2 = dir.clone().multiplyScalar(len * 0.8).addScaledVector(down, droop);
      // the very tip lifts a little (lily filaments curl upward at the end)
      const p3 = dir.clone().multiplyScalar(len).addScaledVector(down, droop * 0.7).addScaledVector(up, len * 0.04);
      const curve = new THREE.CubicBezierCurve3(p0, p1, p2, p3);
      const cols = isPistil
        ? [[0, '#d6e6a0'], [0.4, '#a6c450'], [1, '#86aa3a']]
        : [[0, '#f0f2cc'], [0.35, '#dce864'], [1, '#c8d444']];
      const tube = new THREE.Mesh(taperTube(curve, 22, 8, radius * 1.15, radius * 0.6, cols), isPistil ? pistilMat : filamentMat);
      tube.castShadow = true;
      g.add(tube);
      const tan = curve.getTangent(1);
      if (isPistil) {
        for (let k = 0; k < 3; k++) {
          const st = new THREE.Mesh(new THREE.SphereGeometry(4.6, 12, 10), stigmaMat);
          const a = (k / 3) * Math.PI * 2;
          const perp = new THREE.Vector3(Math.cos(a), Math.sin(a), 0).cross(tan).normalize();
          st.position.copy(p3).addScaledVector(perp, 3.4).addScaledVector(tan, 2);
          st.scale.set(1, 1, 0.8);
          g.add(st);
        }
      } else {
        // anther: long capsule with a groove, lying across the filament tip
        const ag = new THREE.SphereGeometry(1, 22, 14);
        const ap = ag.attributes.position;
        for (let k = 0; k < ap.count; k++) {
          const x = ap.getX(k), y = ap.getY(k), z = ap.getZ(k);
          const groove = 1 - 0.28 * Math.exp(-(z * z) / 0.04) * (y > 0 ? 1 : 0);
          ap.setXYZ(k, x * (1 - 0.15 * y * y), y * groove, z);
        }
        ag.computeVertexNormals();
        const an = new THREE.Mesh(ag, antherMat);
        const perp = new THREE.Vector3(this.rnd() - 0.5, this.rnd() - 0.5, this.rnd() - 0.5).cross(tan).normalize();
        const third = new THREE.Vector3().crossVectors(tan, perp).normalize();
        an.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(perp, third, tan));
        const sz = s.size || 1;
        an.scale.set(15 * sz, 5.6 * sz, 5.6 * sz);
        an.position.copy(p3);
        an.castShadow = true;
        g.add(an);
        // loose pollen grains clinging to the anther
        const gp = [], gc = [];
        for (let k = 0; k < 90; k++) {
          const v = new THREE.Vector3(this.rnd() * 2 - 1, this.rnd() * 2 - 1, this.rnd() * 2 - 1).normalize();
          v.multiplyScalar(1.05 + this.rnd() * 0.25).multiply(an.scale).applyQuaternion(an.quaternion).add(p3);
          gp.push(v.x, v.y, v.z);
          const o = 0.75 + this.rnd() * 0.25;
          gc.push(1 * o, (0.42 + this.rnd() * 0.25) * o, 0.08 * o);
        }
        const pg = new THREE.BufferGeometry();
        pg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
        pg.setAttribute('color', new THREE.Float32BufferAttribute(gc, 3));
        g.add(new THREE.Points(pg, pollenGrainMat));
        g.userData.tip = p3.clone();
      }
      this.group.add(g);
      return { g, w: 0, wv: 0, ax: this.rnd() - 0.5, ay: this.rnd() - 0.5 };
    };
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (this.rnd() - 0.5) * 0.5;
      const dir = new THREE.Vector3(Math.cos(a), Math.sin(a), 0).multiplyScalar(s.spread || 0.35)
        .add(new THREE.Vector3(0, 0, 1)).add(side).normalize();
      this.stamens.push(make(dir, s.len * (0.85 + this.rnd() * 0.2), 2.8, false));
    }
    const pdir = new THREE.Vector3(0, 0, 1).add(side).normalize();
    this.stamens.push(make(pdir, s.len * 1.08, 4, true));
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
      p.hinge.rotation.y = -(p.lift + p.fl * 0.45 + breathe * 0.5 - open * 0.22);
      p.uniforms.uFlex.value = p.fl * 0.55 + breathe * 2 - open * 0.12; // soft bend along the petal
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
