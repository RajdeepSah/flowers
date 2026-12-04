// Sunflowers — a real (generated) sunflower bouquet video, drawn through
// WebGL so it can react to touch:
//  * drag through the flowers  -> they bend along your finger and spring back,
//                                 the whole bouquet sways from the twine
//  * tap a flower              -> warm light blooms there, pollen rises,
//                                 a few real petals tumble down
//  * tap empty space           -> a soft breeze sways the bouquet
//  * hover (desktop)           -> a gentle warm light follows the pointer
// Plain WebGL 1, no libraries. If WebGL is missing, the video is shown as is.
(function () {
  'use strict';

  const canvas = document.getElementById('scene');
  const video = document.getElementById('bouquet');
  const hint = document.getElementById('hint');
  const veil = document.getElementById('veil');
  const params = new URLSearchParams(location.search);
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let VW = 1076, VH = 1928; // video size (updated from the file)
  const PIVOT_Y = 0.73; // where the twine ties the stems (fraction of video height)
  const MAXP = 24; // touch "pushes" kept at once

  // ---------------------------------------------------------------- WebGL
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
  if (!gl) return fallback();

  const HIGHP = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT).precision > 0;
  const PREC = `precision ${HIGHP ? 'highp' : 'mediump'} float;\n`;

  function shader(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function program(vs, fs) {
    const p = gl.createProgram();
    gl.attachShader(p, shader(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, shader(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const loc = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(p, i).name.replace(/\[0\]$/, '');
      loc[name] = gl.getUniformLocation(p, name);
    }
    const an = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES);
    for (let i = 0; i < an; i++) {
      const name = gl.getActiveAttrib(p, i).name;
      loc[name] = gl.getAttribLocation(p, name);
    }
    return { p, loc };
  }

  // The bouquet: video texture + touch bending + warm light + reveal.
  let bouquetProg, petalProg, pollenProg;
  try {
    bouquetProg = program(`
      attribute vec2 aUv;
      uniform vec4 uRect; // video rectangle in clip space: x, y, w, h
      varying vec2 vUv;
      void main() {
        vUv = aUv;
        gl_Position = vec4(uRect.x + aUv.x * uRect.z, uRect.y - aUv.y * uRect.w, 0.0, 1.0);
      }`, PREC + `
      #define MAXP ${MAXP}
      uniform sampler2D uTex;
      uniform vec4 uP[MAXP];   // push: x, y, dx, dy (video uv)
      uniform vec2 uR[MAXP];   // push: weight, radius
      uniform int uN;
      uniform float uAspect;   // video width / height
      uniform float uSway;     // bouquet sway (bend from the twine)
      uniform vec4 uGlow;      // tap light: x, y, strength, radius
      uniform vec4 uLight;     // pointer light: x, y, strength, radius
      uniform float uReveal;   // 0..1 intro
      varying vec2 vUv;
      void main() {
        vec2 uv = vUv;
        // bend around the twine: blooms move most, stems below it stay put
        float lever = max(0.0, ${PIVOT_Y.toFixed(3)} - uv.y) / ${PIVOT_Y.toFixed(3)};
        uv.x -= uSway * lever * lever;
        uv.y += abs(uSway) * lever * lever * lever * 0.12;
        // local bending where the finger went
        vec2 d = vec2(0.0);
        for (int i = 0; i < MAXP; i++) {
          if (i >= uN) break;
          vec2 q = uv - uP[i].xy;
          q.x *= uAspect;
          float r = uR[i].y;
          d += uP[i].zw * (uR[i].x * exp(-dot(q, q) / (r * r)));
        }
        float dl = length(d);
        if (dl > 0.06) d *= 0.06 / dl;
        uv -= d;
        vec3 col = texture2D(uTex, clamp(uv, 0.0, 1.0)).rgb;
        // fade the frame's left, right and top edges into black (stems run off the bottom)
        col *= smoothstep(0.0, 0.03, uv.x) * smoothstep(1.0, 0.97, uv.x) * smoothstep(0.0, 0.03, uv.y) * step(uv.y, 1.002);
        // warm light that only lifts the flowers (black stays black)
        float lum = dot(col, vec3(0.299, 0.587, 0.114));
        vec2 gq = vUv - uGlow.xy; gq.x *= uAspect;
        float g = uGlow.z * exp(-dot(gq, gq) / (uGlow.w * uGlow.w));
        vec2 lq = vUv - uLight.xy; lq.x *= uAspect;
        float l = uLight.z * exp(-dot(lq, lq) / (uLight.w * uLight.w));
        vec3 warm = vec3(1.0, 0.84, 0.56);
        col += col * warm * (g * 0.6 + l * 0.2);
        col += warm * g * 0.05 * smoothstep(0.04, 0.3, lum);
        // intro: light rises from the stems up to the blooms
        float rv = clamp((uReveal * 1.4 - (1.0 - vUv.y)) / 0.4, 0.0, 1.0);
        col *= rv * rv * (3.0 - 2.0 * rv);
        gl_FragColor = vec4(col, 1.0);
      }`);

    // Falling petals (real petal photos), premultiplied alpha.
    petalProg = program(`
      attribute vec2 aPos;
      attribute vec2 aUv;
      attribute vec2 aAS; // alpha, shade
      varying vec2 vUv;
      varying vec2 vAS;
      void main() { vUv = aUv; vAS = aAS; gl_Position = vec4(aPos, 0.0, 1.0); }`, PREC + `
      uniform sampler2D uTex;
      varying vec2 vUv;
      varying vec2 vAS;
      void main() {
        vec4 t = texture2D(uTex, vUv);
        gl_FragColor = vec4(t.rgb * vAS.y, t.a) * vAS.x;
      }`);

    // Golden pollen motes, additive.
    pollenProg = program(`
      attribute vec2 aPos;
      attribute vec2 aSA; // size (px), alpha
      varying float vA;
      void main() { vA = aSA.y; gl_PointSize = aSA.x; gl_Position = vec4(aPos, 0.0, 1.0); }`, PREC + `
      varying float vA;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float a = (1.0 - smoothstep(0.0, 1.0, r)) * vA;
        gl_FragColor = vec4(vec3(1.0, 0.8, 0.4) * a, a);
      }`);
  } catch (err) {
    console.warn(err);
    return fallback();
  }

  // Geometry for the bouquet quad (a little bigger than the video, so pushed
  // petals near the edge can move out of the frame).
  const M = 0.06;
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-M, -M, 1 + M, -M, -M, 1 + M, -M, 1 + M, 1 + M, -M, 1 + M, 1 + M]), gl.STATIC_DRAW);
  const dynBuf = gl.createBuffer();

  function makeTexture() {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0]));
    return t;
  }
  const videoTex = makeTexture();
  const petalTex = makeTexture();
  let haveImage = false, haveVideoFrame = false, petalsReady = false;

  function upload(tex, src, premultiply) {
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !!premultiply);
    gl.texImage2D(gl.TEXTURE_2D, 0, premultiply ? gl.RGBA : gl.RGB, premultiply ? gl.RGBA : gl.RGB, gl.UNSIGNED_BYTE, src);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  }

  // Poster first (instant), then live video frames.
  const poster = new Image();
  const mask = { w: 54, h: 96, data: null };
  let gaveUp = false;
  poster.onload = () => {
    try {
      upload(videoTex, poster, false);
    } catch (e) {
      // e.g. opened from file:// where the browser blocks pixel access -> plain video
      gaveUp = true;
      return fallback();
    }
    haveImage = true;
    VW = poster.naturalWidth; VH = poster.naturalHeight;
    // small brightness map: tells whether a touch is on the flowers or on black
    const c = document.createElement('canvas');
    c.width = mask.w; c.height = mask.h;
    const x = c.getContext('2d');
    x.drawImage(poster, 0, 0, mask.w, mask.h);
    mask.data = x.getImageData(0, 0, mask.w, mask.h).data;
  };
  poster.src = 'assets/poster.jpg';

  const petalImg = new Image();
  petalImg.onload = () => { upload(petalTex, petalImg, true); petalsReady = true; };
  petalImg.src = 'assets/petals.png';

  let newFrame = false;
  const hasRVFC = 'requestVideoFrameCallback' in HTMLVideoElement.prototype;
  if (hasRVFC) {
    const onFrame = () => { newFrame = true; video.requestVideoFrameCallback(onFrame); };
    video.requestVideoFrameCallback(onFrame);
  }
  let lastVideoTime = -1;
  function updateVideoTexture() {
    if (gaveUp || video.readyState < 2) return;
    const fresh = hasRVFC ? newFrame : video.currentTime !== lastVideoTime;
    if (!fresh) return;
    newFrame = false;
    lastVideoTime = video.currentTime;
    try {
      upload(videoTex, video, false);
      haveVideoFrame = true;
      if (video.videoWidth) { VW = video.videoWidth; VH = video.videoHeight; }
    } catch (e) {
      if (e && e.name === 'SecurityError') { gaveUp = true; fallback(); }
    }
  }

  let needsTapToPlay = false;
  function tryPlay() {
    const p = video.play();
    if (p && p.catch) p.catch(() => { needsTapToPlay = true; });
  }
  video.muted = true;
  tryPlay();

  // --------------------------------------------------------------- layout
  const view = { W: 1, H: 1, dpr: 1, x: 0, y: 0, w: 1, h: 1 };
  function resize() {
    view.W = window.innerWidth;
    view.H = window.innerHeight;
    view.dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(view.W * view.dpr);
    canvas.height = Math.round(view.H * view.dpr);
    // fit the whole video, bottom-aligned so the stems run off the screen
    const s = Math.min(view.W / VW, view.H / VH);
    view.w = VW * s;
    view.h = VH * s;
    view.x = (view.W - view.w) / 2;
    view.y = view.H - view.h;
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));

  // screen px <-> video uv
  const toUv = (x, y) => [(x - view.x) / view.w, (y - view.y) / view.h];
  const toScreen = (u, v) => [view.x + u * view.w, view.y + v * view.h];
  const clipX = (x) => (x / view.W) * 2 - 1;
  const clipY = (y) => 1 - (y / view.H) * 2;

  function onFlower(u, v) {
    if (!mask.data || u < 0 || u > 1 || v < 0 || v > 1) return false;
    let best = 0;
    // look in a small neighbourhood so taps near an edge still count
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const x = Math.min(mask.w - 1, Math.max(0, Math.round(u * (mask.w - 1)) + dx));
        const y = Math.min(mask.h - 1, Math.max(0, Math.round(v * (mask.h - 1)) + dy));
        const i = (y * mask.w + x) * 4;
        best = Math.max(best, mask.data[i] * 0.3 + mask.data[i + 1] * 0.59 + mask.data[i + 2] * 0.11);
      }
    }
    return best > 28;
  }

  // ---------------------------------------------------------------- state
  let t = 0;
  const pushes = []; // {x, y, dx, dy, born, r, k}
  const petals = [];
  const pollen = [];
  const sway = { a: 0, v: 0 };
  const glow = { x: 0.5, y: 0.4, born: -10 };
  const light = { x: 0.5, y: 0.4, s: 0, target: 0 };
  let reveal = 0, revealStart = -1;

  function addPush(u, v, du, dv, radius, strength) {
    pushes.push({ x: u, y: v, dx: du, dy: dv, born: t, r: radius || 0.09, k: strength || 1 });
    while (pushes.length > MAXP) pushes.shift();
  }
  // spring-back of a push: starts bent, swings back with a soft wobble
  const pushWeight = (p) => {
    const age = t - p.born;
    return p.k * Math.exp(-age * 3.0) * Math.cos(age * 6.2);
  };

  // A few petals let go near (u, v) and drift down.
  function releasePetals(u, v, n, wind) {
    if (!petalsReady) return;
    const unit = view.h / 1000; // petal sizes follow the bouquet's size on screen
    for (let i = 0; i < n; i++) {
      // petals come loose from the rim of the flower, not its centre
      const a = Math.random() * Math.PI * 2, rim = 0.055 + Math.random() * 0.03;
      const [x, y] = toScreen(u + Math.cos(a) * rim, v + Math.sin(a) * rim * (VW / VH));
      petals.push({
        x, y,
        vx: (Math.random() - 0.5) * 50 * unit + (wind || 0),
        vy: -(20 + Math.random() * 50) * unit,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 2.2,
        tumble: 0,
        rock: 0.5 + Math.random() * 0.5,          // how far it rocks side to side (rad)
        rockSpeed: 1.6 + Math.random() * 1.4,      // like a leaf gliding down
        flipAt: Math.random() < 0.35 ? 1 + Math.random() * 2 : 1e9, // some flip over once
        size: (64 + Math.random() * 20) * unit, // same size as the petals on the bouquet
        idx: Math.floor(Math.random() * 4),
        ph: Math.random() * 10,
        born: t,
        unit,
      });
    }
  }

  function releasePollen(u, v, n, spread) {
    const unit = view.h / 1000;
    for (let i = 0; i < n; i++) {
      const [x, y] = toScreen(u + (Math.random() - 0.5) * (spread || 0.08), v + (Math.random() - 0.5) * (spread || 0.08) * 0.6);
      const a = Math.random() * Math.PI * 2, sp = (8 + Math.random() * 40) * unit;
      pollen.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 18 * unit,
        born: t, life: 2.2 + Math.random() * 2.8, size: 1.4 + Math.random() * 2.6, tw: Math.random() * 6, ambient: false,
      });
    }
  }

  // Tap on a flower: warm light, the flowers around "breathe", pollen and petals.
  function bloomAt(u, v) {
    glow.x = u; glow.y = v; glow.born = t;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      addPush(u + Math.cos(a) * 0.03, v + Math.sin(a) * 0.017, Math.cos(a) * 0.012, Math.sin(a) * 0.007, 0.06, 1);
    }
    releasePollen(u, v, reduced ? 12 : 34, 0.07);
    releasePetals(u, v, reduced ? 1 : 3 + Math.floor(Math.random() * 3), 0);
  }

  // Tap on empty space: a soft breeze from that side.
  function gustAt(u, v) {
    const side = u < 0.5 ? 1 : -1; // wind blows away from the tap
    sway.v += side * 0.32;
    for (let i = 0; i < 5; i++) {
      addPush(0.5 - side * 0.3, 0.2 + i * 0.1, side * 0.02, 0, 0.14, 1);
    }
    releasePetals(0.5 - side * 0.32, 0.35 + Math.random() * 0.15, reduced ? 0 : 1, side * 40 * (view.h / 1000));
    releasePollen(0.5 - side * 0.35, 0.3, 14, 0.1);
  }

  // ---------------------------------------------------------------- input
  const pointers = new Map();
  function down(e) {
    e.preventDefault();
    if (needsTapToPlay) { needsTapToPlay = false; tryPlay(); }
    hideHint();
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    const [u, v] = toUv(e.clientX, e.clientY);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, born: performance.now(), moved: 0, down: true, acc: [0, 0], lastPush: t });
    light.x = u; light.y = v; light.target = 1;
    canvas.classList.add('grabbing');
  }
  function move(e) {
    const isMouse = e.pointerType === 'mouse';
    let p = pointers.get(e.pointerId);
    const [u, v] = toUv(e.clientX, e.clientY);
    if (isMouse && !p) { // hover: only the soft light follows
      light.x = u; light.y = v; light.target = 0.8;
      return;
    }
    if (!p) return;
    if (e.cancelable) e.preventDefault();
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.moved += Math.hypot(dx, dy);
    p.x = e.clientX; p.y = e.clientY;
    light.x = u; light.y = v;
    // accumulate movement and turn it into a push every ~40 ms
    p.acc[0] += dx / view.w;
    p.acc[1] += dy / view.h;
    if (t - p.lastPush > 0.04) {
      const gain = 0.55;
      addPush(u, v, p.acc[0] * gain, p.acc[1] * gain, 0.085, 1);
      sway.v += p.acc[0] * (onFlower(u, v) ? 2.0 : 0.8) * (v < PIVOT_Y ? 1 : 0.3);
      p.acc = [0, 0];
      p.lastPush = t;
    }
  }
  function up(e) {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const quick = performance.now() - p.born < 320 && p.moved < 12;
    if (quick && e.type !== 'pointercancel') {
      const [u, v] = toUv(p.x, p.y);
      if (onFlower(u, v)) bloomAt(u, v); else gustAt(u, v);
    }
    pointers.delete(e.pointerId);
    if (e.pointerType !== 'mouse') light.target = 0;
    if (!pointers.size) canvas.classList.remove('grabbing');
  }
  const opts = { passive: false };
  canvas.addEventListener('pointerdown', down, opts);
  window.addEventListener('pointermove', move, opts);
  window.addEventListener('pointerup', up, opts);
  window.addEventListener('pointercancel', up, opts);
  canvas.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !pointers.size) light.target = 0; });
  ['gesturestart', 'gesturechange', 'contextmenu', 'dblclick'].forEach((n) => document.addEventListener(n, (e) => e.preventDefault(), opts));
  document.addEventListener('touchmove', (e) => e.preventDefault(), opts);

  let hintTimer = 0;
  function hideHint() { hint.classList.remove('show'); clearTimeout(hintTimer); }

  // --------------------------------------------------------------- update
  let nextAmbientPetal = 9 + Math.random() * 6;
  function step(dt) {
    t += dt;
    if (revealStart < 0 && haveImage) {
      revealStart = t;
      veil.classList.add('gone');
      hintTimer = setTimeout(() => { hint.classList.add('show'); hintTimer = setTimeout(hideHint, 6000); }, 3200);
    }
    if (revealStart >= 0) reveal = Math.min(1, (t - revealStart) / 2.8);

    // bouquet sway spring
    sway.v += (-26 * sway.a - 3.0 * sway.v) * dt;
    sway.a = Math.max(-0.07, Math.min(0.07, sway.a + sway.v * dt));
    // drop pushes that have settled
    for (let i = pushes.length - 1; i >= 0; i--) if (t - pushes[i].born > 2.2) pushes.splice(i, 1);
    // light eases in/out
    light.s += (light.target - light.s) * Math.min(1, dt * 4);

    // petals: tumbling fall with flutter and drag
    for (const p of petals) {
      const u = p.unit;
      p.vx += Math.sin(t * 1.6 + p.ph) * 26 * u * dt;
      p.vx *= Math.exp(-dt * 0.9);
      p.vy += 46 * u * dt;
      p.vy = Math.min(p.vy, 78 * u);
      p.vx += sway.v * 30 * u * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt * 0.6;
      const age = t - p.born;
      // gentle rocking, plus an occasional full turn-over
      let flip = 0;
      if (age > p.flipAt) flip = Math.min(Math.PI, (age - p.flipAt) * 2.4);
      p.tumble = Math.sin(age * p.rockSpeed + p.ph) * p.rock + flip;
    }
    for (let i = petals.length - 1; i >= 0; i--) if (petals[i].y > view.H + 80) petals.splice(i, 1);

    // pollen
    for (const q of pollen) {
      q.vx += (Math.random() - 0.5) * 30 * dt;
      q.vy += (Math.random() - 0.5) * 30 * dt - 4 * dt;
      q.vx *= Math.exp(-dt * 0.8);
      q.vy *= Math.exp(-dt * 0.8);
      q.x += q.vx * dt;
      q.y += q.vy * dt;
    }
    for (let i = pollen.length - 1; i >= 0; i--) if (t - pollen[i].born > pollen[i].life) pollen.splice(i, 1);

    // ambient: a few motes in the light, and now and then one petal lets go
    if (!reduced && haveImage && reveal >= 1) {
      const ambient = pollen.reduce((n, q) => n + (q.ambient ? 1 : 0), 0);
      if (ambient < 16 && Math.random() < dt * 3) {
        const [x, y] = toScreen(0.15 + Math.random() * 0.7, 0.15 + Math.random() * 0.5);
        pollen.push({ x, y, vx: 0, vy: -4, born: t, life: 6 + Math.random() * 6, size: 1.2 + Math.random() * 1.8, tw: Math.random() * 6, ambient: true });
      }
      if (t > nextAmbientPetal) {
        nextAmbientPetal = t + 10 + Math.random() * 10;
        releasePetals(0.2 + Math.random() * 0.6, 0.25 + Math.random() * 0.3, 1, 0);
      }
    }
  }

  // ----------------------------------------------------------------- draw
  const P = new Float32Array(MAXP * 4);
  const R = new Float32Array(MAXP * 2);
  let dyn = new Float32Array(6 * 6 * 64);

  function draw() {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!haveImage) return;

    // bouquet
    const B = bouquetProg;
    gl.useProgram(B.p);
    gl.disable(gl.BLEND);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(B.loc.aUv);
    gl.vertexAttribPointer(B.loc.aUv, 2, gl.FLOAT, false, 0, 0);
    gl.uniform4f(B.loc.uRect, clipX(view.x), clipY(view.y), (view.w / view.W) * 2, (view.h / view.H) * 2);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, videoTex);
    gl.uniform1i(B.loc.uTex, 0);
    let n = 0;
    for (const p of pushes) {
      const w = pushWeight(p);
      if (Math.abs(w) < 0.004) continue;
      P[n * 4] = p.x; P[n * 4 + 1] = p.y; P[n * 4 + 2] = p.dx; P[n * 4 + 3] = p.dy;
      R[n * 2] = w; R[n * 2 + 1] = p.r;
      n++;
    }
    gl.uniform4fv(B.loc.uP, P);
    gl.uniform2fv(B.loc.uR, R);
    gl.uniform1i(B.loc.uN, n);
    gl.uniform1f(B.loc.uAspect, VW / VH);
    gl.uniform1f(B.loc.uSway, sway.a);
    const ga = t - glow.born;
    const gs = ga < 0 ? 0 : Math.min(1, ga / 0.18) * Math.exp(-ga * 1.3);
    gl.uniform4f(B.loc.uGlow, glow.x, glow.y, gs, 0.15);
    gl.uniform4f(B.loc.uLight, light.x, light.y, light.s, 0.22);
    gl.uniform1f(B.loc.uReveal, reveal);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.disableVertexAttribArray(B.loc.aUv);

    const fade = reveal; // particles appear with the bouquet

    // petals
    if (petals.length && petalsReady) {
      const need = petals.length * 6 * 6;
      if (dyn.length < need) dyn = new Float32Array(need * 2);
      let k = 0;
      for (const p of petals) {
        const tumble = Math.cos(p.tumble);
        const sx = 0.3 + 0.7 * Math.abs(tumble); // a turning petal looks narrower
        const hw = p.size * 0.3 * sx, hh = p.size * 0.5;
        const c = Math.cos(p.rot), s = Math.sin(p.rot);
        const age = t - p.born;
        const alpha = Math.min(1, age / 0.25) * Math.min(1, Math.max(0, (view.H + 60 - p.y) / 120)) * fade;
        const shade = (0.82 + 0.18 * Math.abs(tumble)) * (tumble < 0 ? 0.94 : 1);
        const u0 = p.idx / 4, u1 = (p.idx + 1) / 4;
        const corners = [[-hw, -hh, u0, 0], [hw, -hh, u1, 0], [-hw, hh, u0, 1], [-hw, hh, u0, 1], [hw, -hh, u1, 0], [hw, hh, u1, 1]];
        for (const [cx, cy, uu, vv] of corners) {
          dyn[k++] = clipX(p.x + cx * c - cy * s);
          dyn[k++] = clipY(p.y + cx * s + cy * c);
          dyn[k++] = uu; dyn[k++] = vv;
          dyn[k++] = alpha; dyn[k++] = shade;
        }
      }
      const Pp = petalProg;
      gl.useProgram(Pp.p);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.bindBuffer(gl.ARRAY_BUFFER, dynBuf);
      gl.bufferData(gl.ARRAY_BUFFER, dyn.subarray(0, k), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(Pp.loc.aPos);
      gl.enableVertexAttribArray(Pp.loc.aUv);
      gl.enableVertexAttribArray(Pp.loc.aAS);
      gl.vertexAttribPointer(Pp.loc.aPos, 2, gl.FLOAT, false, 24, 0);
      gl.vertexAttribPointer(Pp.loc.aUv, 2, gl.FLOAT, false, 24, 8);
      gl.vertexAttribPointer(Pp.loc.aAS, 2, gl.FLOAT, false, 24, 16);
      gl.bindTexture(gl.TEXTURE_2D, petalTex);
      gl.uniform1i(Pp.loc.uTex, 0);
      gl.drawArrays(gl.TRIANGLES, 0, k / 6);
      gl.disableVertexAttribArray(Pp.loc.aPos);
      gl.disableVertexAttribArray(Pp.loc.aUv);
      gl.disableVertexAttribArray(Pp.loc.aAS);
    }

    // pollen
    if (pollen.length) {
      let k = 0;
      const need = pollen.length * 4;
      if (dyn.length < need) dyn = new Float32Array(need * 2);
      for (const q of pollen) {
        const age = t - q.born;
        const life = Math.min(1, age / 0.4) * Math.min(1, (q.life - age) / 1.2);
        const tw = 0.65 + 0.35 * Math.sin(t * 3 + q.tw);
        dyn[k++] = clipX(q.x);
        dyn[k++] = clipY(q.y);
        dyn[k++] = q.size * view.dpr * (q.ambient ? 1 : 1.25);
        dyn[k++] = Math.max(0, life * tw * (q.ambient ? 0.45 : 0.9) * fade);
      }
      const Q = pollenProg;
      gl.useProgram(Q.p);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.bindBuffer(gl.ARRAY_BUFFER, dynBuf);
      gl.bufferData(gl.ARRAY_BUFFER, dyn.subarray(0, k), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(Q.loc.aPos);
      gl.enableVertexAttribArray(Q.loc.aSA);
      gl.vertexAttribPointer(Q.loc.aPos, 2, gl.FLOAT, false, 16, 0);
      gl.vertexAttribPointer(Q.loc.aSA, 2, gl.FLOAT, false, 16, 8);
      gl.drawArrays(gl.POINTS, 0, k / 4);
      gl.disableVertexAttribArray(Q.loc.aPos);
      gl.disableVertexAttribArray(Q.loc.aSA);
    }
  }

  // ----------------------------------------------------------------- loop
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    updateVideoTexture();
    step(dt);
    draw();
    requestAnimationFrame(frame);
  }
  resize();
  video.addEventListener('loadedmetadata', resize);
  requestAnimationFrame(frame);

  // For automated tests / debugging.
  window.sun = {
    get state() {
      return { haveImage, haveVideoFrame, petalsReady, reveal, sway: sway.a, pushes: pushes.length, petals: petals.length, pollen: pollen.length, videoTime: video.currentTime, playing: !video.paused, needsTapToPlay };
    },
    toScreen, toUv, onFlower, bloomAt, gustAt,
  };

  function fallback() {
    document.body.classList.add('no-webgl');
    veil.classList.add('gone');
    const p = video.play();
    if (p && p.catch) p.catch(() => document.addEventListener('pointerdown', () => video.play(), { once: true }));
  }
})();
