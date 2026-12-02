// Layout of the whole bouquet (matches the reference video).
// Positions use "design" units: 1050 x 1200 with y pointing DOWN (like the
// screen). They are turned into 3D world units (y up) when the parts are built.
import * as THREE from 'three';
import { Flower } from './flower.js';
import { Bud, Stem, Threads, Pollen } from './parts.js';

export const DESIGN = { w: 1050, h: 1200, box: { x: 125, y: 15, w: 895, h: 1185 } };
const V = (x, y, z = 0) => new THREE.Vector3(x, -y, z);

// Lily petal. phi = direction around the flower (deg, counter-clockwise).
const lilyPetal = (phi, L, W, x) => Object.assign({
  phi, L: L * 1.2, W: W * 1.3, lift: 8, rise: 0.26, recurve: 0.48, tipCurl: 0.32, fold: 0.34, groove: 0.16, cup: 0.14,
  wave: 0.16, waveFreq: 2.3, irregular: 0.13, blunt: 0.9, wpos: 0.5, shape: 0.9, base: 0.16,
}, x || {});

function lily(seed, base, phiStart, Ls, Ws, extras) {
  return Ls.map((L, i) => lilyPetal(phiStart + i * 60 + (((seed * 7 + i * 13) % 11) - 5), L, Ws[i], Object.assign({
    twist: (i % 2 ? 1 : -1) * (0.1 + ((seed + i) % 3) * 0.08),
    sideBend: (((seed + i * 5) % 7) - 3) * 0.025,
    lift: i % 2 ? 4 : 12, // outer and inner petals sit at slightly different angles
  }, (extras && extras[i]) || {})));
}

export class Bouquet {
  constructor(scene, quality) {
    this.scene = scene;
    const f = (this.f = {});

    f.A = new Flower({
      seed: 11, pos: [430, 290, 0], pivot: [520, 600], facing: [-0.34, 0.2, 0.92], roll: 0, sway: 1,
      petals: lily(11, 0, 95, [250, 230, 245, 265, 255, 270], [156, 137, 158, 140, 161, 143]),
      stamens: { n: 6, len: 180, spread: 0.34, droop: 0.25, lean: [-0.55, 0.05, 0], size: 1.25 },
      fibers: { density: 1.7 },
    }, quality);

    f.B = new Flower({
      seed: 23, pos: [805, 480, 20], pivot: [690, 820], facing: [0.36, 0.06, 0.93], roll: 0, sway: 0.9,
      petals: lily(23, 0, 90, [300, 250, 270, 290, 240, 280], [174, 143, 161, 148, 164, 145]),
      stamens: { n: 6, len: 185, spread: 0.34, droop: 0.25, lean: [0.55, -0.05, 0], size: 1.3 },
      fibers: { density: 1.7 },
    }, quality);

    f.C = new Flower({
      seed: 37, pos: [395, 835, 10], pivot: [580, 1080], facing: [-0.32, -0.42, 0.85], roll: 0, sway: 1.1,
      petals: lily(37, 0, 100, [240, 300, 260, 280, 250, 290], [158, 127, 156, 137, 164, 132], [null, { recurve: 0.75, tipCurl: 0.6 }, null, { recurve: 0.7 }]),
      stamens: { n: 6, len: 190, spread: 0.34, droop: 0.4, lean: [-0.3, -0.45, 0], size: 1.3 },
      fibers: { density: 1.7 },
    }, quality);

    // Wilted flower: petals hang down and close into a crumpled bell.
    const wp = (phi, L, W) => ({
      phi, L, W, lift: 61, rise: 0.04, recurve: -0.08, tipCurl: -0.12, fold: 0.3, groove: 0.1, cup: 0.3,
      wave: 0.12, waveFreq: 3.4, irregular: 0.22, crumple: 0.28, blunt: 0, wpos: 0.42, shape: 1.3, twist: 0.3,
    });
    f.W = new Flower({
      kind: 'wilted', seed: 51, pos: [770, 745, -20], pivot: [745, 700], facing: [0.42, -0.85, 0.32], roll: 0, sway: 1.4, stiff: 0.8,
      petals: [wp(-40, 300, 106), wp(15, 330, 112), wp(70, 300, 108), wp(140, 315, 104), wp(200, 290, 100)],
      fibers: { density: 1.5, tint: [1, 0.92, 0.9] },
    }, quality);

    f.bud = new Bud({ seed: 63, pos: [668, 178, -40], axis: [0.24, 0.97, 0.05], length: 185, girth: 44, sway: 1.6, stiff: 0.9 });

    const leaf = (seed, phi, L, W) => new Flower({
      kind: 'leaf', seed, pos: [0, 0, -30], facing: [0, 0.15, 1], sway: 1.2,
      petals: [{ phi, L, W, lift: -5, rise: 0.08, recurve: 0.18, tipCurl: 0.1, fold: 0.45, groove: 0.2, cup: -0.1, wave: 0.04, irregular: 0.04, twist: 0.7, blunt: 0, wpos: 0.38, shape: 1, base: 0.2 }],
      fibers: { density: 0.35, len: 0.6, tint: [0.8, 1, 0.8] },
    }, quality);
    f.leaf1 = leaf(71, 158, 165, 44);
    f.leaf2 = leaf(79, 120, 135, 32);

    // Stems.
    const main = new Stem({ from: V(595, 1210, -60), to: f.bud, back: -6, c1: V(600, 900, -60), c2: V(640, 450, -55), r0: 12, r1: 8, repeat: 9 });
    const root = new Stem({ from: V(588, 2100, -60), to: V(595, 1210, -60), c1: V(590, 1800, -60), c2: V(593, 1500, -60), r0: 12.5, r1: 12, repeat: 7 });
    const sC = new Stem({ from: { stem: main, t: 0.12 }, to: f.C, back: -40, c1: V(560, 980, -55), c2: V(480, 900, -45), r0: 9.5, r1: 7.5, repeat: 4 });
    const sW = new Stem({ from: { stem: main, t: 0.2 }, to: f.W, back: 0, c1: V(640, 900, -55), c2: V(720, 800, -40), r0: 8, r1: 6, repeat: 3 });
    const sB = new Stem({ from: { stem: main, t: 0.28 }, to: f.B, back: -40, c1: V(660, 760, -55), c2: V(760, 640, -40), r0: 9.5, r1: 7.5, repeat: 4 });
    const sA = new Stem({ from: { stem: main, t: 0.55 }, to: f.A, back: -40, c1: V(560, 560, -55), c2: V(470, 420, -45), r0: 9.5, r1: 7.5, repeat: 4 });
    this.stems = [main, root, sC, sW, sB, sA];
    f.leaf1.anchor = () => sA.at(0.16);
    f.leaf2.anchor = () => main.at(0.1);

    this.threads = new Threads([
      [500, 730, 30, 560, 300, [50, 190]],
      [180, 720, 585, 775, 320, [120, 440]],
      [380, 720, 770, 1000, 140, [60, 260]],
      [140, 330, 790, 860, 30, [40, 140]],
      [560, 700, 300, 1000, 60, [30, 110]],
    ], -25, 4242);
    this.pollen = new Pollen();
    this.ripples = [];

    this.items = [f.B, f.A, f.C, f.W, f.bud, f.leaf1, f.leaf2]; // touch priority order
    for (const it of this.items) scene.add(it.group);
    for (const s of this.stems) scene.add(s.mesh);
    scene.add(this.threads.mesh, this.pollen.mesh);
    this.pickables = this.items.flatMap((it) => it.pickables);
    this.update(0, 0, 0, []);
  }

  update(dt, t, wind, pointers) {
    // Main stem first (others branch from it), leaves ride on stems.
    for (const it of this.items) if (!it.anchor) it.update(dt, t, wind);
    for (const s of this.stems) s.update();
    for (const it of this.items) if (it.anchor) it.update(dt, t, wind);
    this.ripples = this.ripples.filter((r) => t - r.t0 < 2.5);
    this.threads.update(t, pointers, this.ripples);
    this.pollen.update(dt);
  }
}
