// Start-up: renderer, lights, camera, post effects and the animation loop.
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';

// Photographic finish: fine film grain on lit areas only (black stays black)
// and a gentle vignette.
const FinishShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uGrain: { value: 0.035 }, uVig: { value: 0.35 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uTime; uniform float uGrain; uniform float uVig; varying vec2 vUv;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.299, 0.587, 0.114));
      float n = hash(gl_FragCoord.xy + fract(uTime * 7.0) * 113.0) - 0.5;
      c.rgb += n * uGrain * smoothstep(0.02, 0.35, l);
      vec2 d = vUv - 0.5;
      c.rgb *= 1.0 - uVig * dot(d, d) * 1.4;
      gl_FragColor = c;
    }`,
};
import { Bouquet, DESIGN } from './bouquet.js';
import { Input } from './input.js';
import { clamp, smooth } from './util.js';

const canvas = document.getElementById('scene');
const hint = document.getElementById('hint');
const fade = document.getElementById('fade');

const mobile = (navigator.maxTouchPoints || 0) > 0 && Math.min(screen.width, screen.height) < 900;
const params = new URLSearchParams(location.search);

// Home Screen app ("Add to Home Screen" in Safari): opened full screen without browser bars.
const standalone = navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
// Keep an offline copy on the phone (only possible on https / localhost, not file://).
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
const quality = {
  texSize: mobile ? 512 : 768,
  segU: mobile ? 36 : 44,
  segV: mobile ? 12 : 14,
  shadow: mobile ? 1024 : 2048,
  maxDpr: params.has('dpr') ? +params.get('dpr') : 2,
  bloom: params.get('bloom') !== '0',
  shadows: params.get('shadows') !== '0',
  msaa: params.has('msaa') ? +params.get('msaa') : 4,
  adaptive: params.get('adaptive') !== '0',
};

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
} catch (err) {
  hint.textContent = 'this page needs WebGL — please update your browser';
  hint.classList.add('show');
  fade.classList.add('gone');
  throw err;
}
renderer.setClearColor(0x000000, 1);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.18;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = quality.shadows;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x000000);

const B = DESIGN.box;
const centre = new THREE.Vector3(B.x + B.w / 2, -(B.y + B.h / 2), 0);
const camera = new THREE.PerspectiveCamera(28, 1, 10, 10000);

// ---- Lights: warm key from upper left, pink rim from behind, soft fill ----
scene.add(new THREE.HemisphereLight('#ffd9e6', '#12000a', 0.16));
const key = new THREE.DirectionalLight('#fff8fb', 3.6);
key.position.copy(centre).add(new THREE.Vector3(-900, 700, 720));
key.target.position.copy(centre);
key.castShadow = true;
key.shadow.mapSize.set(quality.shadow, quality.shadow);
Object.assign(key.shadow.camera, { left: -720, right: 720, top: 760, bottom: -760, near: 200, far: 3600 });
key.shadow.bias = -0.0006;
key.shadow.normalBias = 1.6;
key.shadow.radius = 3;
scene.add(key, key.target);
const rim = new THREE.DirectionalLight('#ffc4da', 2.6);
rim.position.copy(centre).add(new THREE.Vector3(380, 520, -900));
rim.target.position.copy(centre);
scene.add(rim, rim.target);
const fill = new THREE.DirectionalLight('#ff86ad', 0.35);
fill.position.copy(centre).add(new THREE.Vector3(700, -600, 700));
fill.target.position.copy(centre);
scene.add(fill, fill.target);

let bouquet, input; // built in start(), after the loading message has appeared

// ---- Post effects: MSAA render target + soft bloom for the glowing fibers ----
let composer, bloom, finish;
function buildComposer(w, h, pr) {
  const rt = new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: quality.msaa });
  composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(pr);
  composer.setSize(w, h);
  composer.addPass(new RenderPass(scene, camera));
  bloom = new UnrealBloomPass(new THREE.Vector2(w, h), 0.26, 0.35, 0.92);
  bloom.enabled = quality.bloom;
  composer.addPass(bloom);
  composer.addPass(new OutputPass());
  finish = new ShaderPass(FinishShader);
  composer.addPass(finish);
}

let pr = Math.min(window.devicePixelRatio || 1, quality.maxDpr);
if (params.has('dpr')) pr = quality.maxDpr;
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // fit the bouquet's content box to the screen
  let vh = Math.max(B.h, B.w / camera.aspect) / 0.95;
  let look = centre;
  const focus = params.get('focus'); // debug close-up, e.g. ?focus=A
  if (focus && bouquet && bouquet.f[focus]) { look = bouquet.f[focus].center.clone(); vh = 420; }
  // ?wallpaper=1 : sit the bouquet lower so the iPhone lock-screen clock fits above it
  if (params.has('wallpaper')) { look = centre.clone(); look.y += vh * (+params.get('wallpaper') > 0 && params.get('wallpaper') !== '1' ? +params.get('wallpaper') : 0.085); }
  const dist = vh / 2 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  camera.position.set(look.x, look.y, dist);
  camera.lookAt(look);
  camera.near = Math.max(10, dist - 1600);
  camera.far = dist + 1600;
  camera.updateProjectionMatrix();
  if (composer) composer.dispose?.();
  buildComposer(w, h, pr);
}
// ---- Loop ----
let last = performance.now(), t = 0;
const STEP = 1 / 60;
let perfFrames = 0, perfTime = 0, perfLevel = 0;

function frame(now) {
  const dt = clamp((now - last) / 1000, 0, 0.05);
  last = now;
  let left = dt;
  while (left > 1e-4) {
    const h = Math.min(STEP, left);
    t += h;
    input.step(h, t);
    bouquet.update(h, t, 0, input.activePoints());
    left -= h;
  }
  finish.uniforms.uTime.value = t;
  composer.render();

  // If the device struggles, step down quality (twice at most).
  if (quality.adaptive && perfLevel < 2 && t > 1.5) {
    perfFrames++;
    perfTime += dt;
    if (perfFrames >= 90) {
      const avg = perfTime / perfFrames;
      perfFrames = 0;
      perfTime = 0;
      if (avg > 1 / 34) {
        perfLevel++;
        if (perfLevel === 1) { pr = Math.max(1, pr * 0.75); quality.bloom = false; }
        else { pr = Math.max(0.75, pr * 0.8); quality.msaa = 0; key.shadow.mapSize.set(512, 512); key.shadow.map?.dispose(); key.shadow.map = null; }
        resize();
      } else perfLevel = 2; // fast enough, stop checking
    }
  }
  requestAnimationFrame(frame);
}

// ---- Start: show "blooming…", then build the bouquet (painting textures takes a moment) ----
const loading = document.getElementById('loading');
function start() {
  bouquet = new Bouquet(scene, quality);
  input = new Input(canvas, camera, bouquet);
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  resize();
  composer.render(); // compile shaders before the fade-in
  window.app = makeDebugApi();
  if (params.has('capture')) {
    // Capture mode (used to make wallpapers/videos): no live loop, no text;
    // frames are advanced exactly with app.advance(seconds).
    for (const el of [loading, fade, hint]) el.style.display = 'none';
    return;
  }
  last = performance.now();
  requestAnimationFrame(frame);
  loading.classList.remove('show');
  requestAnimationFrame(() => fade.classList.add('gone'));
  // Hint: show once, hide after a few seconds or on first touch.
  const hideHint = () => hint.classList.remove('show');
  // As a Home Screen app, show the hint only on the very first launch.
  let skipHint = false;
  if (standalone) {
    try { skipHint = localStorage.getItem('lilies-hint') === '1'; localStorage.setItem('lilies-hint', '1'); } catch (_) {}
  }
  if (!skipHint) setTimeout(() => hint.classList.add('show'), 2000);
  setTimeout(hideHint, 7000);
  input.onFirst = hideHint;
}
resize();
loading.classList.add('show');
// wait for the page to load and paint the message, then build
if (document.readyState === 'complete') setTimeout(start, 50);
else window.addEventListener('load', () => setTimeout(start, 50));

// Handy for tests / debugging.
const makeDebugApi = () => ({
  bouquet, input, camera, renderer, scene, quality, smooth,
  render: () => composer.render(),
  // step the animation by exactly `sec` seconds, then draw one frame
  advance(sec) {
    let left = sec;
    while (left > 1e-6) {
      const h = Math.min(STEP, left);
      t += h;
      input.step(h, t);
      bouquet.update(h, t, 0, []);
      left -= h;
    }
    finish.uniforms.uTime.value = t;
    composer.render();
    return t;
  },
  gust: (x, y) => input.gustAt(x, y),
  // fraction of non-black pixels (renders a frame and reads it back)
  litFraction() {
    composer.render();
    const c = document.createElement('canvas');
    c.width = 200; c.height = Math.round((200 * canvas.height) / canvas.width);
    const x = c.getContext('2d');
    x.drawImage(canvas, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 60) n++;
    return n / (d.length / 4);
  },
});
