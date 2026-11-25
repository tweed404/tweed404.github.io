// Твид — 3D-сайт-переходник. Тот же движок, что у сайта Фантома: сфера из твидовых «лоскутов» → кольцо вокруг головы в балаклаве,
// цепи на физике (латунь), смена цвета по скроллу, лента «роликов», карманные часы 13:37 на цепочке.
// Всё локально: three.js лежит в js/vendor, внешних запросов нет, счётчиков нет.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

// Куда ведёт дверь. Метка площадки: адрес сайта + ?s=yt | tt | th | ig → бот видит, откуда пришёл человек (/stats).
// Без метки — «pk» («Переходник» в боте). Адрес бота — единственное, что тут надо менять.
const BOT = 'tweed404door_bot';
const SRC_KEYS = ['yt', 'tt', 'th', 'ig', 'pk'];
const srcRaw = (new URLSearchParams(location.search).get('s') || '').toLowerCase();
const DOOR = `https://t.me/${BOT}?start=${SRC_KEYS.includes(srcRaw) ? srcRaw : 'pk'}`;
const YT = 'https://www.youtube.com/@tweed404';
document.querySelectorAll('[data-door]').forEach(a => { a.href = DOOR; });

const TOTAL = 8.2;                       // длина сайта в экранах
const SECTIONS = [[0, 'досье'], [1.0, 'нить'], [2.25, 'схемы'], [3.75, 'ролики'], [6.85, 'дверь']];

const $ = (q, el = document) => el.querySelector(q);
const $$ = (q, el = document) => [...el.querySelectorAll(q)];
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const sstep = (a, b, x) => smooth(clamp((x - a) / (b - a), 0, 1));

const IS_TOUCH = matchMedia('(pointer: coarse)').matches;
const LOW = IS_TOUCH || Math.min(innerWidth, innerHeight) < 700 || (navigator.hardwareConcurrency || 8) <= 4;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ───────────────────────────── UI: скролл, слои, дешифровка ─────────────────────────────
const boot = $('#boot');
const scrollEl = $('#scroll');
let VH = Math.max(1, innerHeight), lastW = innerWidth;
const setScrollHeight = () => { scrollEl.style.height = (TOTAL + 1) * VH + 'px'; };
setScrollHeight();
let sTarget = scrollY / VH, sCur = sTarget;
addEventListener('scroll', () => { sTarget = scrollY / VH; }, { passive: true });

const GLYPHS = '#%&*+/<>=_0123456789ABCDEF№₽';
function decrypt(el, dur = 760) {
  if (REDUCED) return;
  if (!el._nodes) {
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); el._nodes = [];
    while (w.nextNode()) el._nodes.push({ n: w.currentNode, t: w.currentNode.nodeValue });
  }
  const nodes = el._nodes, total = nodes.reduce((s, o) => s + o.t.length, 0) || 1;
  const t0 = performance.now(); el._run = t0;
  const tick = (now) => {
    if (el._run !== t0) return;
    const k = Math.min(1, (now - t0) / dur); let idx = 0;
    for (const o of nodes) {
      let out = '';
      for (let j = 0; j < o.t.length; j++, idx++) {
        const ch = o.t[j];
        if (ch === ' ' || ch === '\n' || ch === ' ') { out += ch; continue; }
        out += k >= idx / total * 0.75 + 0.25 ? ch : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }
      o.n.nodeValue = out;
    }
    if (k < 1) requestAnimationFrame(tick); else nodes.forEach(o => { o.n.nodeValue = o.t; });
  };
  requestAnimationFrame(tick);
}
$$('[data-decrypt]', boot).forEach(e => decrypt(e, 900));

const layers = $$('.layer').map(el => ({ el, a: +el.dataset.in, b: +el.dataset.out, vis: false, dec: $$('[data-decrypt]', el) }));
function updateLayers(s) {
  const f = 0.22;
  for (const L of layers) {
    const inK = sstep(L.a, L.a + f, s), outK = sstep(L.b - f, L.b, s);
    const o = Math.min(inK, 1 - outK);
    L.el.style.opacity = o.toFixed(3);
    L.el.style.transform = `translate3d(0,${((1 - inK) * 46 - outK * 46).toFixed(1)}px,0)`;
    const on = o > 0.5;
    if (on !== L.vis) {
      L.vis = on; L.el.classList.toggle('live', on);
      if (on) L.dec.forEach((e, i) => setTimeout(() => decrypt(e), 80 + i * 90));
    }
  }
}

const pix = $('#pix'), pnm = $('#pnm'), pbar = $('#pbar'), hint = $('#hint');
const navBtns = $$('.links button');
let lastIdx = -1;
function updateProgress(s) {
  let idx = 0;
  for (let i = 0; i < SECTIONS.length; i++) if (s >= SECTIONS[i][0] - 0.02) idx = i;
  if (idx !== lastIdx) {
    lastIdx = idx;
    pix.textContent = `${String(idx + 1).padStart(2, '0')} / ${String(SECTIONS.length).padStart(2, '0')}`;
    pnm.textContent = SECTIONS[idx][1];
    navBtns.forEach((b, i) => b.classList.toggle('on', i === idx - 1));
  }
  pbar.style.transform = `scaleX(${clamp(s / TOTAL, 0, 1).toFixed(4)})`;
  hint.style.opacity = (1 - sstep(0.25, 0.6, s)).toFixed(2);
}

$$('[data-go]').forEach(b => b.addEventListener('click', (e) => {
  e.preventDefault();
  scrollTo({ top: +b.dataset.go * VH, behavior: 'smooth' });
}));
$$('.item').forEach(it => {
  const open = () => { $$('.item').forEach(x => x.classList.toggle('open', x === it)); };
  it.addEventListener('mouseenter', open);
  it.addEventListener('click', open);
});

// ───────────────────────────── WebGL ─────────────────────────────
function hasGL() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); }
  catch (e) { return false; }
}
if (!hasGL()) {
  document.documentElement.classList.add('no-gl');
  boot.classList.add('done');
  layers.forEach(L => { L.el.style.opacity = 1; L.el.classList.add('live'); });
} else {
  init3D().catch(err => {
    console.error(err);
    document.documentElement.classList.add('no-gl');
    boot.classList.add('done');
    layers.forEach(L => { L.el.style.opacity = 1; L.el.style.transform = 'none'; L.el.classList.add('live'); });
  });
}

// линейные (рабочее пространство) цвета для дорожек
const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
// дорожка ключевых кадров по скроллу: [[s, значение], ...], значение — число или массив
function track(points) {
  return (s) => {
    if (s <= points[0][0]) return points[0][1];
    for (let i = 1; i < points.length; i++) {
      const [s1, v1] = points[i];
      if (s <= s1) {
        const [s0, v0] = points[i - 1];
        const t = smooth((s - s0) / (s1 - s0 || 1));
        return Array.isArray(v0) ? v0.map((a, k) => lerp(a, v1[k], t)) : lerp(v0, v1, t);
      }
    }
    return points[points.length - 1][1];
  };
}
function rng(seed) {
  return () => {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function rr(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function wrap(g, text, maxW) {
  const words = text.split(' '), lines = []; let cur = '';
  for (const w of words) { const t = cur ? cur + ' ' + w : w; if (g.measureText(t).width > maxW && cur) { lines.push(cur); cur = w; } else cur = t; }
  if (cur) lines.push(cur); return lines;
}
function fitFont(g, text, weight, family, maxW, maxPx) {
  let px = maxPx; g.font = `${weight} ${px}px ${family}`;
  while (g.measureText(text).width > maxW && px > 10) { px -= 4; g.font = `${weight} ${px}px ${family}`; }
  return px;
}

// твидовая клетка (рисуем сами): основа + широкие полосы + тонкие красная и кремовая нити + рубчик «ёлочкой»
function plaid(g, x, y, w, h, base, seed = 3) {
  const q = rng(seed);
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  g.fillStyle = base; g.fillRect(x, y, w, h);
  const S = 256;                                           // шаг клетки
  const band = (pos, wd, col) => { g.fillStyle = col;
    for (let ox = x - (x % S); ox < x + w + S; ox += S) g.fillRect(ox + pos * S, y, wd * S, h);
    for (let oy = y - (y % S); oy < y + h + S; oy += S) g.fillRect(x, oy + pos * S, w, wd * S); };
  band(0.10, 0.26, 'rgba(20,10,4,.42)');                   // тёмная широкая
  band(0.56, 0.12, 'rgba(190,140,80,.30)');                // песочная
  band(0.40, 0.012, 'rgba(150,40,28,.75)');                // красная нить
  band(0.78, 0.010, 'rgba(225,205,160,.55)');              // кремовая нить
  band(0.84, 0.010, 'rgba(225,205,160,.35)');
  g.strokeStyle = 'rgba(255,240,210,.045)'; g.lineWidth = 1;   // рубчик
  for (let i = -h; i < w; i += 5) { g.beginPath(); g.moveTo(x + i, y); g.lineTo(x + i + h, y + h); g.stroke(); }
  g.strokeStyle = 'rgba(0,0,0,.07)';
  for (let i = -h; i < w; i += 5) { g.beginPath(); g.moveTo(x + i + 2, y + h); g.lineTo(x + i + 2 + h, y); g.stroke(); }
  for (let i = 0; i < w * h / 700; i++) { g.fillStyle = q() < 0.5 ? 'rgba(255,230,190,.05)' : 'rgba(0,0,0,.07)'; g.fillRect(x + q() * w, y + q() * h, 2, 2); }
  g.restore();
}

async function init3D() {
  const canvas = $('#gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !LOW, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, LOW ? 1.5 : 2));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.05;
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, innerWidth / innerHeight, 0.1, 120);
  camera.position.set(0, 0, 14);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 1.0;

  scene.add(new THREE.AmbientLight(0xffe6c8, 0.2));
  const key = new THREE.DirectionalLight(0xfff0dc, 1.3); key.position.set(-5, 6, 8); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffc77a, 0.6); rim.position.set(6, -2, -6); scene.add(rim);

  const composer = new EffectComposer(renderer);
  composer.setPixelRatio(Math.min(devicePixelRatio, LOW ? 1 : 1.5));
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.7, 0.55, 0.82);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // фон: градиент + свечение + вспышка (рисуется первым, на весь экран)
  const bgMat = new THREE.ShaderMaterial({
    uniforms: {
      cTop: { value: new THREE.Color() }, cBot: { value: new THREE.Color() }, cGlow: { value: new THREE.Color() },
      glow: { value: 0 }, glowPos: { value: new THREE.Vector2(0.5, 0.55) }, aspect: { value: 1 }, flash: { value: 0 },
    },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }',
    fragmentShader: `uniform vec3 cTop,cBot,cGlow; uniform float glow,aspect,flash; uniform vec2 glowPos; varying vec2 vUv;
      void main(){
        vec3 c = mix(cBot, cTop, smoothstep(0.0, 1.0, vUv.y));
        vec2 p = vUv - glowPos; p.x *= aspect;
        c += cGlow * glow * exp(-dot(p, p) * 3.2);
        c += vec3(0.95, 0.62, 0.12) * flash * 0.5;
        vec2 q = vUv - 0.5; q.x *= min(aspect, 1.8) * 0.6;
        c *= 1.0 - dot(q, q) * 0.9;
        gl_FragColor = vec4(max(c, 0.0), 1.0);
      }`,
    depthWrite: false, depthTest: false,
  });
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bgMat);
  bg.frustumCulled = false; bg.renderOrder = -10; scene.add(bg);

  const visAt = (z) => { const d = camera.position.z - z; const h = 2 * d * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)); return { h, w: h * camera.aspect }; };
  let VIS = visAt(0);
  const portrait = () => camera.aspect < 0.9;

  // ── шрифты (нужны для текстур)
  await Promise.all([
    document.fonts.load('400 80px Spectral', 'ТВИДОСТАЛОСЬМЕСТАВЫПУСК0123456789'),
    document.fonts.load('500 26px "JetBrains Mono"', 'ВЫПУСК 13:37'),
  ]).catch(() => {});
  const canvasTex = (c, repeat) => {
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = Math.min(8, maxAniso);
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
    return t;
  };
  const plaidTex = (base, seed, repeat, size = 512) => {
    const c = document.createElement('canvas'); c.width = c.height = size; plaid(c.getContext('2d'), 0, 0, size, size, base, seed);
    return canvasTex(c, repeat);
  };

  // ───────── указатель
  const ptr = { nx: 0, ny: 0, has: false, sx: 0, sy: 0, downX: 0, downY: 0 };
  const PW = new THREE.Vector3(), PWprev = new THREE.Vector3(), PV = new THREE.Vector3();
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  const plane0 = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  addEventListener('pointermove', (e) => {
    ptr.sx = e.clientX; ptr.sy = e.clientY; ptr.nx = e.clientX / innerWidth * 2 - 1; ptr.ny = -(e.clientY / innerHeight) * 2 + 1; ptr.has = true;
  }, { passive: true });
  document.addEventListener('pointerleave', () => { ptr.has = false; });
  addEventListener('blur', () => { ptr.has = false; });

  // ───────────────────────────── цепи (verlet) ─────────────────────────────
  class StadiumCurve extends THREE.Curve {
    constructor(a, rc) { super(); this.a = a; this.rc = rc; this.per = 4 * a + 2 * Math.PI * rc; }
    getPoint(t, out = new THREE.Vector3()) {
      const { a, rc, per } = this; let d = t * per; const arc = Math.PI * rc;
      if (d < 2 * a) return out.set(rc, -a + d, 0); d -= 2 * a;
      if (d < arc) { const g = d / rc; return out.set(rc * Math.cos(g), a + rc * Math.sin(g), 0); } d -= arc;
      if (d < 2 * a) return out.set(-rc, a - d, 0); d -= 2 * a;
      const g = Math.PI + d / rc; return out.set(rc * Math.cos(g), -a + rc * Math.sin(g), 0);
    }
  }
  function linkGeo(pitch) {
    const r = pitch * 0.13, L = pitch * 1.62, W = L * 0.62, rc = W / 2 - r, a = L / 2 - r - rc;
    return new THREE.TubeGeometry(new StadiumCurve(a, rc), LOW ? 30 : 48, r, LOW ? 6 : 9, true);
  }
  // нить: тонкий золотой шнур (светится сам, чтобы цвет читался на тёмном и ловил блум)
  const chainMat = new THREE.MeshStandardMaterial({ color: 0xc99a42, metalness: 0.4, roughness: 0.45, emissive: 0xc99a42, emissiveIntensity: 0.55 });
  const threadGeo = (pitch, r) => new THREE.CylinderGeometry(r, r, pitch, 5, 1, true);
  const _Y = new THREE.Vector3(0, 1, 0), _rot90 = new THREE.Quaternion().setFromAxisAngle(_Y, Math.PI / 2);
  const _v1 = new THREE.Vector3(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
  let ptrActive = false;

  class Rope {
    constructor(n, pitch, { pinB = true, geo = null, endW = 1 } = {}) {
      this.n = n; this.base = pitch; this.rest = pitch; this.hasB = pinB; this.brk = -1;
      this.P = new Float32Array(n * 3); this.O = new Float32Array(n * 3); this.W = new Float32Array(n).fill(1);
      this.W[0] = 0; if (pinB) this.W[n - 1] = 0; else this.W[n - 1] = endW;
      this.pinA = new THREE.Vector3(); this.pinB = new THREE.Vector3();
      this.grav = 11; this.damp = 0.986; this.iters = LOW ? 8 : 12; this.collide = null; this.push = 1;
      this.mesh = new THREE.InstancedMesh(geo || linkGeo(pitch), chainMat, n - 1);
      this.mesh.frustumCulled = false; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      scene.add(this.mesh);
    }
    reset(a, b) {
      for (let i = 0; i < this.n; i++) {
        const t = i / (this.n - 1), k = i * 3;
        const x = b ? lerp(a.x, b.x, t) : a.x, y = b ? lerp(a.y, b.y, t) : a.y - i * this.rest, z = b ? lerp(a.z, b.z, t) : a.z;
        this.P[k] = this.O[k] = x; this.P[k + 1] = this.O[k + 1] = y; this.P[k + 2] = this.O[k + 2] = z;
      }
    }
    step(h) {
      const P = this.P, O = this.O, n = this.n, W = this.W, g = this.grav * h * h, d = this.damp;
      for (let i = 0; i < n; i++) {
        if (W[i] === 0) continue; const k = i * 3;
        const vx = (P[k] - O[k]) * d, vy = (P[k + 1] - O[k + 1]) * d, vz = (P[k + 2] - O[k + 2]) * d;
        O[k] = P[k]; O[k + 1] = P[k + 1]; O[k + 2] = P[k + 2];
        P[k] += vx; P[k + 1] += vy - g; P[k + 2] += vz;
      }
      if (ptrActive && this.push) {
        const R = 1.15, R2 = R * R;
        for (let i = 0; i < n; i++) {
          if (W[i] === 0) continue; const k = i * 3;
          const dx = P[k] - PW.x, dy = P[k + 1] - PW.y, d2 = dx * dx + dy * dy;
          if (d2 < R2) {
            const dd = Math.sqrt(d2) + 1e-5, f = 1 - dd / R;
            P[k] += (dx / dd * 0.05 + PV.x * h * 0.9) * f * this.push;
            P[k + 1] += (dy / dd * 0.05 + PV.y * h * 0.9) * f * this.push;
          }
        }
      }
      for (let it = 0; it < this.iters; it++) {
        P[0] = this.pinA.x; P[1] = this.pinA.y; P[2] = this.pinA.z;
        if (this.hasB) { const k = (n - 1) * 3; P[k] = this.pinB.x; P[k + 1] = this.pinB.y; P[k + 2] = this.pinB.z; }
        for (let i = 0; i < n - 1; i++) {
          if (i === this.brk) continue;
          const a = i * 3, b = a + 3, wa = W[i], wb = W[i + 1], ws = wa + wb; if (ws === 0) continue;
          const dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2];
          const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) + 1e-6, df = (dist - this.rest) / (dist * ws);
          P[a] += dx * df * wa; P[a + 1] += dy * df * wa; P[a + 2] += dz * df * wa;
          P[b] -= dx * df * wb; P[b + 1] -= dy * df * wb; P[b + 2] -= dz * df * wb;
        }
        if (this.collide) this.collide(P, n);
      }
    }
    updateMesh() {
      const P = this.P;
      for (let i = 0; i < this.n - 1; i++) {
        const a = i * 3, b = a + 3;
        _v1.set(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]);
        const len = _v1.length() || 1e-5; _v1.divideScalar(len);
        _q.setFromUnitVectors(_Y, _v1); if (i & 1) _q.multiply(_rot90);
        _p.set((P[a] + P[b]) / 2, (P[a + 1] + P[b + 1]) / 2, (P[a + 2] + P[b + 2]) / 2);
        const sc = i === this.brk ? 1e-4 : 1;
        _s.set(sc, sc * clamp(len / this.base, 0.5, 1.8), sc);
        _m.compose(_p, _q, _s); this.mesh.setMatrixAt(i, _m);
      }
      this.mesh.instanceMatrix.needsUpdate = true;
    }
    at(i, out) { const k = i * 3; return out.set(this.P[k], this.P[k + 1], this.P[k + 2]); }
  }

  // ───────────────────────────── сфера из лоскутов + голова ─────────────────────────────
  const sphereGroup = new THREE.Group(); scene.add(sphereGroup);
  const tilesGroup = new THREE.Group(); sphereGroup.add(tilesGroup);
  const N = LOW ? 130 : 200;
  const RS = 1.95, RING_R = 2.2, RING_r = 0.38, ROWS = 4;
  const R = rng(7);
  const tileGeo = new THREE.BoxGeometry(0.4, 0.4, 0.1);        // лоскут: нормаль = +Z (как у шестигранников Фантома)

  const clothA = new THREE.MeshStandardMaterial({ map: plaidTex('#4d3524', 3, [1, 1]), roughness: 0.92, metalness: 0 });
  const clothB = new THREE.MeshStandardMaterial({ map: plaidTex('#6e5638', 5, [1, 1]), roughness: 0.92, metalness: 0 });
  const clothC = new THREE.MeshStandardMaterial({ map: plaidTex('#2a211b', 8, [1, 1]), roughness: 0.95, metalness: 0 });
  const mGold = new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 1, roughness: 0.3 });
  const SYMS = ['13:37', '404', '?', '№', '%', '✓'];
  const symTop = SYMS.map(ch => {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, 128, 128); g.fillStyle = '#e8b04b';
    g.font = `400 ${ch.length > 3 ? 40 : ch.length > 1 ? 54 : 86}px Spectral, "Segoe UI Symbol", serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(ch, 64, 68);
    const t = canvasTex(c);
    return new THREE.MeshStandardMaterial({ color: 0x14100c, metalness: 0.3, roughness: 0.5, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 2.2 });
  });
  const KINDS = [Array(6).fill(clothA), Array(6).fill(clothB), Array(6).fill(clothC), Array(6).fill(mGold),
    ...symTop.map(m => [clothC, clothC, clothC, clothC, m, clothC])];
  const kind = new Uint8Array(N), slot = new Uint16Array(N), counts = new Array(KINDS.length).fill(0);
  for (let i = 0; i < N; i++) {
    const r = R(); const k = r < 0.34 ? 0 : r < 0.58 ? 1 : r < 0.74 ? 2 : r < 0.82 ? 3 : 4 + ((R() * SYMS.length) | 0);
    kind[i] = k; slot[i] = counts[k]++;
  }
  const tileMeshes = KINDS.map((mats, k) => {
    const m = new THREE.InstancedMesh(tileGeo, mats, Math.max(1, counts[k])); m.count = counts[k];
    m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); tilesGroup.add(m); return m;
  });
  const HS = new Float32Array(N * 3), HR = new Float32Array(N * 3), NS = new Float32Array(N * 3), NR = new Float32Array(N * 3);
  const P = new Float32Array(N * 3), V = new Float32Array(N * 3), SP = new Float32Array(N * 3), DL = new Float32Array(N);
  const QS = [], QR = [];
  const Z = new THREE.Vector3(0, 0, 1), golden = Math.PI * (3 - Math.sqrt(5)), perRow = Math.ceil(N / ROWS);
  for (let i = 0; i < N; i++) {
    const k = i * 3;
    const y = 1 - (i + 0.5) / N * 2, r = Math.sqrt(1 - y * y), ph = i * golden;
    NS[k] = Math.cos(ph) * r; NS[k + 1] = y; NS[k + 2] = Math.sin(ph) * r;
    HS[k] = NS[k] * RS; HS[k + 1] = NS[k + 1] * RS; HS[k + 2] = NS[k + 2] * RS;
    const row = i % ROWS, j = Math.floor(i / ROWS);
    const th = j / perRow * Math.PI * 2 + (row % 2) * (Math.PI / perRow), fi = row / ROWS * Math.PI * 2 + 0.4;
    NR[k] = Math.cos(fi) * Math.cos(th); NR[k + 1] = Math.cos(fi) * Math.sin(th); NR[k + 2] = Math.sin(fi);
    HR[k] = (RING_R + RING_r * Math.cos(fi)) * Math.cos(th); HR[k + 1] = (RING_R + RING_r * Math.cos(fi)) * Math.sin(th); HR[k + 2] = RING_r * Math.sin(fi);
    const tw = new THREE.Quaternion().setFromAxisAngle(Z, R() * Math.PI);
    QS.push(new THREE.Quaternion().setFromUnitVectors(Z, _v1.set(NS[k], NS[k + 1], NS[k + 2])).multiply(tw));
    QR.push(new THREE.Quaternion().setFromUnitVectors(Z, _v1.set(NR[k], NR[k + 1], NR[k + 2])).multiply(tw));
    if (REDUCED) { P[k] = HS[k]; P[k + 1] = HS[k + 1]; P[k + 2] = HS[k + 2]; DL[i] = 0; }
    else {
      const f = 3.5 + R() * 4;
      P[k] = HS[k] * f + (R() - 0.5) * 9; P[k + 1] = HS[k + 1] * f + (R() - 0.5) * 7; P[k + 2] = HS[k + 2] * f + (R() - 0.5) * 4;
      DL[i] = 0.1 + R() * 1.1;
    }
  }

  // голова Твида: розово-красная вязаная балаклава с прорезью, клетчатая кепка, плечи в клетке, золотые блики глаз
  const core = new THREE.Group(); sphereGroup.add(core);
  const knitC = document.createElement('canvas'); knitC.width = knitC.height = 256;
  { const g = knitC.getContext('2d'), q = rng(21);
    g.fillStyle = '#b8405c'; g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 10) for (let x = (y / 10 % 2) * 6; x < 256; x += 12) {
      g.strokeStyle = q() < 0.5 ? 'rgba(255,170,190,.55)' : 'rgba(110,20,40,.6)'; g.lineWidth = 2.4;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + 3, y + 8); g.lineTo(x + 6, y); g.stroke();
    }
    for (let i = 0; i < 600; i++) { g.strokeStyle = 'rgba(255,190,205,.28)'; g.lineWidth = 1; const x = q() * 256, y = q() * 256, a = q() * 6.28; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 7, y + Math.sin(a) * 7); g.stroke(); } }
  const knitMap = canvasTex(knitC, [5, 4]);
  const head = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 48),
    new THREE.MeshStandardMaterial({ map: knitMap, bumpMap: knitMap, bumpScale: 1.6, roughness: 1, metalness: 0, envMapIntensity: 0.4 }));
  head.scale.set(0.8, 1.06, 0.74); core.add(head);
  const slit = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.6, 6, 18), new THREE.MeshStandardMaterial({ color: 0x070405, roughness: 0.9 }));
  slit.geometry.rotateZ(Math.PI / 2); slit.position.set(0, 0.16, 0.66); slit.scale.set(1, 1, 0.55); core.add(slit);
  const eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.0, 0.72, 0.25).multiplyScalar(4) });
  const eyeGeo = new THREE.CapsuleGeometry(0.04, 0.12, 4, 10); eyeGeo.rotateZ(Math.PI / 2);
  const eyes = [-1, 1].map(sg => {
    const e = new THREE.Mesh(eyeGeo, eyeMat);
    e.position.set(0.2 * sg, 0.16, 0.755); e.rotation.set(0, 0.35 * sg, 0.12 * sg); e.scale.set(1, 1, 0.7);
    core.add(e); return e;
  });
  const capMat = new THREE.MeshStandardMaterial({ map: plaidTex('#5b4129', 11, [1.4, 1.4]), roughness: 0.95, metalness: 0 });
  const cap = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2), capMat);
  cap.scale.set(0.84, 0.4, 0.82); cap.position.set(0.02, 0.74, 0.04); cap.rotation.set(0.14, 0, -0.06); core.add(cap);
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.05, 28, 1, false, -Math.PI / 2, Math.PI), capMat);
  brim.scale.set(1, 1, 0.8); brim.position.set(0.02, 0.8, 0.3); brim.rotation.set(0.2, 0, -0.06); core.add(brim);
  const shoulders = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.MeshStandardMaterial({ map: plaidTex('#4d3524', 3, [2, 1]), roughness: 0.95, metalness: 0 }));
  shoulders.scale.set(1.12, 0.8, 0.66); shoulders.position.set(0, -1.5, -0.08); core.add(shoulders);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.42, 0.7, 24), new THREE.MeshStandardMaterial({ map: knitMap, bumpMap: knitMap, bumpScale: 1.2, roughness: 1 }));
  neck.position.set(0, -0.92, 0); core.add(neck);
  const eyeLight = new THREE.PointLight(0xffc27a, 0.7, 3, 2); eyeLight.position.set(0, 0.2, 1.6); core.add(eyeLight);

  // ───────────────────────────── надпись ТВИД (позади цепей) ─────────────────────────────
  const wordC = document.createElement('canvas'); wordC.width = 2048; wordC.height = 440;
  { const g = wordC.getContext('2d'); g.letterSpacing = '40px'; fitFont(g, 'ТВИД', 400, 'Spectral', 1960, 440);
    g.fillStyle = '#c9b793'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText('ТВИД', 1044, 392); }
  const word = new THREE.Mesh(new THREE.PlaneGeometry(1, 440 / 2048), new THREE.MeshBasicMaterial({ map: canvasTex(wordC), transparent: true, depthWrite: false, opacity: 0.9 }));
  word.position.z = -2.2; scene.add(word);

  // ───────────────────────────── ярлыки (средние разделы): бирки на нитке ─────────────────────────────
  function tagTex(top, big, sub) {
    const W = 640, H = 330, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    rr(g, 0, 0, W, H, 22); g.save(); g.clip(); plaid(g, 0, 0, W, H, '#4d3524', 14);
    const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.45)'); g.fillStyle = gr; g.fillRect(0, 0, W, H); g.restore();
    g.setLineDash([12, 9]); g.strokeStyle = 'rgba(232,176,75,.7)'; g.lineWidth = 3; rr(g, 14, 14, W - 28, H - 28, 16); g.stroke(); g.setLineDash([]);
    g.beginPath(); g.arc(46, H / 2, 14, 0, 7); g.fillStyle = '#0a0705'; g.fill(); g.strokeStyle = '#e8b04b'; g.lineWidth = 3; g.stroke();
    g.fillStyle = 'rgba(234,223,207,.85)'; g.font = '500 22px "JetBrains Mono"'; g.textBaseline = 'top'; g.fillText(top, 92, 40);
    g.fillStyle = '#e8b04b'; g.textBaseline = 'middle'; fitFont(g, big, 400, 'Spectral', W - 130, 120); g.fillText(big, 92, H / 2 + 8);
    g.fillStyle = 'rgba(234,223,207,.8)'; g.font = '500 22px "JetBrains Mono"'; g.textBaseline = 'alphabetic'; g.fillText(sub, 92, H - 42);
    return canvasTex(cv);
  }
  function tagCard(top, big, sub, h) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(h * 640 / 330, h), new THREE.MeshBasicMaterial({ map: tagTex(top, big, sub), transparent: true }));
    scene.add(m); return m;
  }
  const photoA = tagCard('ПРОГРЕВ · ДЕНЬ 19', 'ОСТАЛОСЬ 2', 'места. Их всегда два.', 1.35);
  const photoB = tagCard('СКРИН · ЭТАП 3', '+340%', 'плечо и сумму обрезали', 1.35);
  const photoC = tagCard('ВЕБИНАР · 100-Я МИН.', 'ТОЛЬКО СЕГОДНЯ', 'завтра цена другая', 1.35);
  const trA = track([[0.9, [10, 2.0, -1.6]], [1.55, [-1.2, 2.15, -1.6]], [2.2, [-12, 2.3, -1.6]]]);
  const trB = track([[1.0, [13, -2.25, 0.4]], [1.7, [-3.4, -2.35, 0.4]], [2.35, [-14, -2.45, 0.4]]]);
  const trC = track([[2.2, [12, 0.6, -1.4]], [2.85, [4.2, 0.65, -1.4]], [3.5, [-13, 1.2, -1.4]]]);

  // ───────────────────────────── «ролики»: лента карточек ─────────────────────────────
  const REELS = [
    { no: '00', t: 'Новая фигура на доске', big: 'ХОД', sub: 'ходишь сам или тобой', type: 'tweed' },
    { no: '01', t: 'Осталось два места', big: '2', sub: 'их всегда два', type: 'gold' },
    { no: '02', t: 'Скрин с прибылью', big: '+340%', sub: 'плечо и сумму обрезали', type: 'rose' },
    { no: '04', t: 'Прогрев', big: '21', sub: 'день до покупки', type: 'dark' },
    { no: 'L01', t: 'Анатомия прогрева', big: '9', sub: 'этапов до оплаты', type: 'tweed' },
    { no: 'L02', t: 'Вебинар по минутам', big: '100', sub: 'минута закрытия', type: 'rose' },
    { no: 'ДАР', t: 'Таблица прогрева — 21 день', big: 'PDF', sub: 'подарок за дверью', type: 'gold' },
    { no: '13:37', t: 'Время вышло', big: '13:37', sub: 'не объясняю', type: 'dark' },
  ];
  function reelTex(c) {
    const W = 640, H = 800, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d');
    const pal = {
      tweed: { big: '#e8b04b', meta: 'rgba(234,223,207,.9)', title: '#f4ead8', line: 'rgba(232,176,75,.75)' },
      gold: { a: '#f3cf7a', b: '#8d5f16', big: '#1a0f04', meta: 'rgba(26,15,4,.85)', title: '#1a0f04', line: 'rgba(26,15,4,.5)' },
      rose: { a: '#e8607f', b: '#4e0f22', big: '#fff0e4', meta: 'rgba(255,236,226,.9)', title: '#fff4ec', line: 'rgba(255,236,226,.6)' },
      dark: { a: '#1d1611', b: '#080504', big: '#e8b04b', meta: 'rgba(190,175,150,.9)', title: '#eadfcf', line: 'rgba(232,176,75,.55)' },
    }[c.type];
    rr(g, 0, 0, W, H, 34); g.save(); g.clip();
    if (c.type === 'tweed') { plaid(g, 0, 0, W, H, '#4d3524', 17); const sh = g.createLinearGradient(0, H * 0.4, 0, H); sh.addColorStop(0, 'rgba(8,4,2,0)'); sh.addColorStop(1, 'rgba(8,4,2,.8)'); g.fillStyle = sh; g.fillRect(0, 0, W, H); }
    else {
      const gr = g.createLinearGradient(0, 0, W, H); gr.addColorStop(0, pal.a); gr.addColorStop(1, pal.b); g.fillStyle = gr; g.fillRect(0, 0, W, H);
      g.strokeStyle = c.type === 'gold' ? 'rgba(26,15,4,.09)' : 'rgba(255,255,255,.05)'; g.lineWidth = 2;       // тонкая клетка поверх
      for (let x = 0; x < W; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
      for (let y = 0; y < H; y += 64) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    }
    g.restore();
    g.fillStyle = pal.meta; g.font = '500 24px "JetBrains Mono"'; g.textBaseline = 'top'; g.fillText('ТВИД · ВЫПУСК', 44, 46);
    g.font = '400 52px Spectral'; g.textAlign = 'right'; g.fillText('#' + c.no, W - 40, 34); g.textAlign = 'left';
    g.fillStyle = pal.big; g.textBaseline = 'middle'; g.textAlign = 'center';
    fitFont(g, c.big, 400, 'Spectral', W - 90, 250); g.fillText(c.big, W / 2, 330);
    g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = pal.title; g.font = '400 46px Spectral';
    const lines = wrap(g, c.t, W - 88).slice(0, 3); lines.forEach((l, i) => g.fillText(l, 44, H - 150 - (lines.length - 1 - i) * 52));
    g.fillStyle = pal.meta; g.font = '500 23px "JetBrains Mono"'; g.fillText(c.sub.toUpperCase(), 44, H - 60);
    g.setLineDash([12, 9]); g.strokeStyle = pal.line; g.lineWidth = 3; rr(g, 16, 16, W - 32, H - 32, 24); g.stroke(); g.setLineDash([]);   // «строчка»
    return canvasTex(cv);
  }
  const gallery = new THREE.Group(); scene.add(gallery);
  const cards = [];
  const GAP = 2.75, Rg = rng(11);
  REELS.forEach((c, i) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 2.3125), new THREE.MeshBasicMaterial({ map: reelTex(c), transparent: true }));
    const up = i % 2 === 0;
    mesh.userData = { home: new THREE.Vector3(i * GAP, (up ? 1.7 : -1.8) + (Rg() - 0.5) * 0.4, -1.4 + Rg() * 2.0), rz: (Rg() - 0.5) * 0.08, ry: (Rg() - 0.5) * 0.3, hov: 0, ph: Rg() * 6 };
    mesh.position.copy(mesh.userData.home); gallery.add(mesh); cards.push(mesh);
  });
  const galleryLen = (REELS.length - 1) * GAP;

  // пешки-марионетки на нитях (висят между карточками): тобой ходят
  const pawnProfile = (() => {
    const pts = [[0, 0], [0.36, 0], [0.38, 0.05], [0.33, 0.11], [0.22, 0.22], [0.15, 0.42], [0.17, 0.52], [0.27, 0.57], [0.27, 0.63], [0.17, 0.67], [0.17, 0.72]];
    for (let a = -50; a <= 90; a += 14) { const t = a * Math.PI / 180; pts.push([Math.cos(t) * 0.23, 0.93 + Math.sin(t) * 0.23]); }
    return pts.map(([x, y]) => new THREE.Vector2(x, y - 1.16));      // вершина головы = начало координат (сюда привязана нить)
  })();
  const pawnGeo = new THREE.LatheGeometry(pawnProfile, 40);
  const pawnMats = [
    new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 1, roughness: 0.28 }),                 // золото
    new THREE.MeshStandardMaterial({ color: 0x1a120d, metalness: 0.5, roughness: 0.3 }),                // чёрный лак
    new THREE.MeshStandardMaterial({ map: knitMap, bumpMap: knitMap, bumpScale: 1.4, roughness: 1 }),   // вязаная, как балаклава
  ];
  function makePawn(i) { const m = new THREE.Mesh(pawnGeo, pawnMats[i % 3]); m.scale.setScalar(1.1); scene.add(m); return m; }
  const keys = [[1.5, 9, -0.7], [4.5, 11, -0.2], [7.5, 8, -0.9]].map(([ix, n, z], i) => {
    const rope = new Rope(n, 0.32, { pinB: false, endW: 0.4, geo: threadGeo(0.32, 0.013) }); rope.push = 1.4;
    return { ix, z, rope, mace: makePawn(i), live: false };
  });

  // нити, за которые дёргают голову: от верхнего края экрана к кепке (видны только на первом экране)
  const strings = [-1.5, 0, 1.5].map((x, i) => {
    const rope = new Rope(26, 0.34, { pinB: true, geo: threadGeo(0.34, 0.012) }); rope.push = 1.2;
    rope.top = new THREE.Vector3(x * 1.6, 9, -0.6 + i * 0.3); rope.ax = x * 0.2; rope.reset(rope.top, new THREE.Vector3(x * 0.2, 1.2, 0));
    rope.mesh.visible = false; return rope;
  });

  // ───────────────────────────── главные нити ─────────────────────────────
  const ropeA = new Rope(65, 0.36, { geo: threadGeo(0.36, 0.016) }), ropeB = new Rope(65, 0.36, { geo: threadGeo(0.36, 0.016) });
  const A_a = track([[0, [-10.5, -3.9, 0.6]], [0.4, [-10.5, -3.9, 0.6]], [1.4, [-12, 0.35, 0.6]], [2.15, [-12, 0.35, 0.6]], [2.75, [-11, -4.3, 4.6]], [3.35, [-11, -4.3, 4.6]], [3.95, [-13, 0.55, 0]], [6.45, [-13, 0.55, 0]], [7.2, [-13, 4.3, 0]]]);
  const A_b = track([[0, [10.5, 2.4, 1.6]], [0.4, [10.5, 2.4, 1.6]], [1.4, [12, -0.15, 0.6]], [2.15, [12, -0.15, 0.6]], [2.75, [11, 3.5, -3.4]], [3.35, [11, 3.5, -3.4]], [3.95, [13, -0.35, 0]], [6.45, [13, -0.35, 0]], [7.2, [13, 4.15, 0]]]);
  const B_a = track([[0, [-10.5, 2.6, -1.5]], [0.4, [-10.5, 2.6, -1.5]], [1.3, [-11, 8, -2]]]);
  const B_b = track([[0, [10.5, -1.6, -1.3]], [0.4, [10.5, -1.6, -1.3]], [1.3, [11, 9, -2]]]);
  const slackA = track([[0, 1.005], [0.4, 1.005], [1.4, 1.01], [6.45, 1.01], [7.2, 1.004]]);
  const t3 = new THREE.Vector3();
  ropeA.pinA.fromArray(A_a(sCur)); ropeA.pinB.fromArray(A_b(sCur)); ropeA.reset(ropeA.pinA, ropeA.pinB);
  ropeB.pinA.fromArray(B_a(sCur)); ropeB.pinB.fromArray(B_b(sCur)); ropeB.reset(ropeB.pinA, ropeB.pinB);

  // столкновение цепей со сферой/кольцом и головой (в локальных координатах сферы)
  const _inv = new THREE.Matrix4(); let morph = 0, collOn = true;
  function heroCollide(Pp, n) {
    if (!collOn) return;
    const e = _inv.elements, f = sphereGroup.matrixWorld.elements;
    for (let i = 1; i < n - 1; i++) {
      const k = i * 3, x = Pp[k], y = Pp[k + 1], z = Pp[k + 2];
      const lx = e[0] * x + e[4] * y + e[8] * z + e[12], ly = e[1] * x + e[5] * y + e[9] * z + e[13], lz = e[2] * x + e[6] * y + e[10] * z + e[14];
      let ox = lx, oy = ly, oz = lz, moved = false;
      if (morph < 0.5) {
        const r = RS + 0.22, d = Math.hypot(lx, ly, lz);
        if (d < r) { const s = r / (d || 1); ox *= s; oy *= s; oz *= s; moved = true; }
      } else {
        const rc = 1.3, d = Math.hypot(lx, ly * 0.82, lz);
        if (d < rc) { const s = rc / (d || 1); ox *= s; oy *= s; oz *= s; moved = true; }
        const rxy = Math.hypot(ox, oy) || 1e-5, cx = ox / rxy * RING_R, cy = oy / rxy * RING_R;
        const dx = ox - cx, dy = oy - cy, dz = oz, dd = Math.hypot(dx, dy, dz), rr2 = RING_r + 0.24;
        if (dd < rr2) { const s = rr2 / (dd || 1); ox = cx + dx * s; oy = cy + dy * s; oz = dz * s; moved = true; }
      }
      if (moved) {
        Pp[k] = f[0] * ox + f[4] * oy + f[8] * oz + f[12]; Pp[k + 1] = f[1] * ox + f[5] * oy + f[9] * oz + f[13]; Pp[k + 2] = f[2] * ox + f[6] * oy + f[10] * oz + f[14];
      }
    }
  }
  ropeA.collide = heroCollide; ropeB.collide = heroCollide;

  // ───────────────────────────── карманные часы на цепочке: всегда 13:37 ─────────────────────────────
  const WR = 0.95;                                         // радиус корпуса
  const watchC = document.createElement('canvas'); watchC.width = watchC.height = 640;
  {
    const g = watchC.getContext('2d'), C = 320;
    const bgd = g.createRadialGradient(C, C - 60, 40, C, C, C); bgd.addColorStop(0, '#1b1714'); bgd.addColorStop(1, '#070504');
    g.fillStyle = bgd; g.fillRect(0, 0, 640, 640);
    for (let i = 0; i < 60; i++) {
      const a = i / 60 * Math.PI * 2 - Math.PI / 2, q = i % 15 === 0, five = i % 5 === 0;
      g.strokeStyle = q ? '#e8b04b' : five ? '#eadfcf' : 'rgba(234,223,207,.45)'; g.lineWidth = q ? 12 : five ? 6 : 2.5;
      const r1 = 292, r2 = q ? 232 : five ? 252 : 270;
      g.beginPath(); g.moveTo(C + Math.cos(a) * r1, C + Math.sin(a) * r1); g.lineTo(C + Math.cos(a) * r2, C + Math.sin(a) * r2); g.stroke();
    }
    g.fillStyle = 'rgba(234,223,207,.55)'; g.font = '500 24px "JetBrains Mono"'; g.textAlign = 'center'; g.fillText('ТВИД', C, C - 110);
    g.font = '500 17px "JetBrains Mono"'; g.fillText('ЛИЧНОСТЬ: НЕ НАЙДЕНА', C, C + 150);
    const hand = (ang, len, wd, tail) => {          // стрелка-«копьё»
      g.save(); g.translate(C, C); g.rotate(ang); g.fillStyle = '#e8b04b';
      g.beginPath(); g.moveTo(-wd * 0.5, tail); g.lineTo(-wd, 0); g.lineTo(0, -len); g.lineTo(wd, 0); g.lineTo(wd * 0.5, tail); g.closePath(); g.fill(); g.restore();
    };
    hand((1 + 37 / 60) * Math.PI / 6, 150, 17, 34);     // часовая — 13:37
    hand(37 * Math.PI / 30, 238, 8, 40);                // минутная
    g.fillStyle = '#e8b04b'; g.beginPath(); g.arc(C, C, 15, 0, 7); g.fill(); g.fillStyle = '#0a0705'; g.beginPath(); g.arc(C, C, 6, 0, 7); g.fill();
    const gl = g.createLinearGradient(0, 0, 640, 640); gl.addColorStop(0, 'rgba(255,255,255,.13)'); gl.addColorStop(0.45, 'rgba(255,255,255,0)'); g.fillStyle = gl;
    g.beginPath(); g.arc(C, C, 312, 0, 7); g.fill();
  }
  const faceTex = canvasTex(watchC);
  const goldBody = new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 1, roughness: 0.26 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xb9bcc0, metalness: 1, roughness: 0.22 });
  const watch = new THREE.Group();                         // начало координат группы — верхняя точка кольца-ушка
  const body = new THREE.Mesh(new THREE.CylinderGeometry(WR, WR, 0.2, 64), goldBody); body.rotation.x = Math.PI / 2; body.position.y = -(WR + 0.42);
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(WR - 0.04, 0.075, 16, 64), steel); bezel.position.set(0, -(WR + 0.42), 0.1);
  const face = new THREE.Mesh(new THREE.CircleGeometry(WR - 0.1, 64), new THREE.MeshStandardMaterial({ map: faceTex, emissiveMap: faceTex, emissive: 0xffffff, emissiveIntensity: 0.5, roughness: 0.45, metalness: 0.1 }));
  face.position.set(0, -(WR + 0.42), 0.106);
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.22, 20), goldBody); crown.position.y = -0.31;
  const ear = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 12, 28), goldBody); ear.position.y = -0.04;
  watch.add(body, bezel, face, crown, ear); scene.add(watch);
  const watchRope = new Rope(12, 0.22, { pinB: false, endW: 0.35, geo: threadGeo(0.22, 0.014) });
  watchRope.push = 0.6;
  let watchLive = false, watchTw = 0, watchTwV = 0, drag = null;
  const watchX = () => (portrait() ? 0.4 : Math.min(4.6, VIS.w * 0.27));

  // ───────────────────────────── дорожки по скроллу ─────────────────────────────
  const bgTop = track([[0, lin('#1d130d')], [1.2, lin('#150e09')], [2.4, lin('#0b0806')], [3.5, lin('#0b0806')], [3.95, lin('#3a1118')], [6.4, lin('#290b11')], [7.0, lin('#21140a')]]);
  const bgBot = track([[0, lin('#0b0806')], [2.4, lin('#050302')], [3.5, lin('#050302')], [3.95, lin('#14050a')], [6.4, lin('#0d0407')], [7.0, lin('#070402')]]);
  const bgGlowC = track([[0, lin('#c98a30')], [3.5, lin('#c98a30')], [3.95, lin('#e0597c')], [6.4, lin('#e0597c')], [7.0, lin('#e8b04b')]]);
  const bgGlow = track([[0, 0.026], [1.2, 0.012], [2.4, 0.006], [3.5, 0.006], [3.95, 0.09], [6.4, 0.07], [7.0, 0.04]]);
  const bgGlowPos = track([[0, [0.5, 0.55]], [1.2, [0.5, 0.5]], [3.95, [0.55, 0.42]], [7.0, [0.74, 0.58]]]);
  const chainCol = track([[0, lin('#8a6a30')], [0.4, lin('#8a6a30')], [1.4, lin('#b8914a')], [3.5, lin('#b8914a')], [3.95, lin('#e0bb68')]]);
  const rimI = track([[0, 0.7], [3.5, 0.7], [3.95, 2.0], [6.4, 2.0], [7.0, 1.4]]);
  const bloomS = track([[0, 0.72], [0.5, 0.72], [1.4, 0.38], [3.5, 0.38], [3.95, 0.45], [7.0, 0.7]]);
  const heroTr = track([[0, [0, 0, 0, 1]], [0.35, [0, 0, 0, 1]], [1.35, [-9.5, 1.7, -1, 0.62]], [1.9, [-15, 2, -1, 0.5]]]);
  const wordX = track([[0, 0], [0.35, 0], [1.35, -1.15]]);

  // ───────────────────────────── ввод: клики, перетаскивание ─────────────────────────────
  let hovered = null, sphereHover = false;
  const _c = new THREE.Vector3(), _d = new THREE.Vector3();
  function sphereHit(out) {
    if (!sphereGroup.visible) return false;
    ndc.set(ptr.nx, ptr.ny); ray.setFromCamera(ndc, camera);
    const c = sphereGroup.getWorldPosition(_c), rw = (morph < 0.5 ? RS : RING_R + RING_r) * sphereGroup.scale.x;
    const o = ray.ray.origin, d = ray.ray.direction, tc = _d.subVectors(c, o).dot(d);
    out.copy(d).multiplyScalar(tc).add(o); const dist = out.distanceTo(c);
    if (dist < rw) { out.copy(d).multiplyScalar(tc - Math.sqrt(rw * rw - dist * dist)).add(o); return true; }
    return false;
  }
  if (IS_TOUCH) hint.lastChild.nodeValue = 'тапни по сфере — разнести и собрать';
  const explode = () => {
    for (let i = 0; i < N; i++) {
      const k = i * 3, m = morph, nx = lerp(NS[k], NR[k], m), ny = lerp(NS[k + 1], NR[k + 1], m), nz = lerp(NS[k + 2], NR[k + 2], m), f = 5 + R() * 7;
      V[k] += nx * f + (R() - 0.5) * 4; V[k + 1] += ny * f + (R() - 0.5) * 4; V[k + 2] += nz * f + (R() - 0.5) * 3;
      SP[k] += (R() - 0.5) * 8; SP[k + 1] += (R() - 0.5) * 8; SP[k + 2] += (R() - 0.5) * 8;
    }
    shake = Math.max(shake, 0.12);
  };
  addEventListener('pointerdown', (e) => {
    if (e.target.closest('a,button,.item,.nav')) return;
    ptr.downX = e.clientX; ptr.downY = e.clientY;
    ptr.sx = e.clientX; ptr.sy = e.clientY; ptr.nx = e.clientX / innerWidth * 2 - 1; ptr.ny = -(e.clientY / innerHeight) * 2 + 1; ptr.has = true;
    if (watchLive) {
      ndc.set(ptr.nx, ptr.ny); ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObject(watch, true)[0];
      if (hit) {
        const end = watchRope.at(watchRope.n - 1, t3);
        drag = { off: new THREE.Vector3(end.x - hit.point.x, end.y - hit.point.y, 0) };
        watchRope.W[watchRope.n - 1] = 0; document.body.style.cursor = 'grabbing';
        try { e.target.setPointerCapture?.(e.pointerId); } catch (_) {}
        return;
      }
    }
    if (sCur < 0.6 && sphereHit(hitTmp)) explode();
  });
  addEventListener('pointerup', (e) => {
    if (drag) { drag = null; watchRope.W[watchRope.n - 1] = 0.35; document.body.style.cursor = ''; }
    else if (hovered && Math.hypot(e.clientX - ptr.downX, e.clientY - ptr.downY) < 8 && !e.target.closest('a,button,.item,.nav')) {
      window.open(YT, '_blank', 'noopener');
    }
    if (e.pointerType === 'touch') ptr.has = false;
  });

  // ───────────────────────────── размер ─────────────────────────────
  function resize() {
    const w = innerWidth, h = innerHeight;
    if (!w || !h) return;                       // свёрнутое/скрытое окно: не трогаем буферы
    renderer.setSize(w, h, false); composer.setSize(w, h);
    camera.aspect = w / h; camera.updateProjectionMatrix();
    bgMat.uniforms.aspect.value = w / h; VIS = visAt(0);
    const wv = visAt(word.position.z).w * 0.96; word.scale.set(wv, wv, 1);
    if (h > 0 && (w !== lastW || Math.abs(h - VH) > 140)) { lastW = w; VH = h; setScrollHeight(); sTarget = scrollY / VH; }
  }
  addEventListener('resize', resize); resize();

  // ───────────────────────────── кадр ─────────────────────────────
  let last = performance.now(), T = 0, acc = 0, shake = 0, flash = 0, wasBroken = false, introT = 0, camX = 0, camY = 0;
  const H = 1 / 120;
  const qTmp = new THREE.Quaternion(), qSpin = new THREE.Quaternion(), eTmp = new THREE.Euler(), vTmp = new THREE.Vector3(), sTmp = new THREE.Vector3();
  const hitTmp = new THREE.Vector3();
  const cs0 = () => core.scale.x;

  function frame(now) { tick(now); requestAnimationFrame(frame); }
  function tick(now) {
    const dt = Math.min(0.033, (now - last) / 1000); last = now; T += dt; introT += dt;
    if (!Number.isFinite(sTarget)) sTarget = 0;
    if (!Number.isFinite(sCur)) sCur = sTarget;
    sCur += (sTarget - sCur) * (1 - Math.exp(-dt * 7));
    const s = sCur;
    updateLayers(s); updateProgress(s);

    // камера: лёгкий параллакс + тряска
    camX = lerp(camX, (ptr.has ? ptr.nx : 0) * 0.22, 1 - Math.exp(-dt * 3));
    camY = lerp(camY, (ptr.has ? ptr.ny : 0) * 0.14, 1 - Math.exp(-dt * 3));
    shake *= Math.exp(-dt * 6);
    camera.position.set(camX + (Math.random() - 0.5) * shake, camY + (Math.random() - 0.5) * shake, 14);
    camera.lookAt(0, 0, 0); camera.updateMatrixWorld();

    // указатель в мире (плоскость z=0)
    ndc.set(ptr.nx, ptr.ny); ray.setFromCamera(ndc, camera);
    PWprev.copy(PW); ray.ray.intersectPlane(plane0, PW);
    PV.subVectors(PW, PWprev).divideScalar(Math.max(dt, 1e-3)).clampLength(0, 30);
    ptrActive = ptr.has && !drag;

    // фон и свет
    bgMat.uniforms.cTop.value.fromArray(bgTop(s)); bgMat.uniforms.cBot.value.fromArray(bgBot(s));
    bgMat.uniforms.cGlow.value.fromArray(bgGlowC(s)); bgMat.uniforms.glow.value = bgGlow(s);
    bgMat.uniforms.glowPos.value.fromArray(bgGlowPos(s));
    flash *= Math.exp(-dt * 3.5); bgMat.uniforms.flash.value = flash;
    chainMat.color.fromArray(chainCol(s)); chainMat.emissive.copy(chainMat.color); rim.intensity = rimI(s); bloom.strength = bloomS(s);

    // ── сфера / кольцо / голова
    const ht = heroTr(s), K = clamp(VIS.w / 14.5, 0.48, 1.05);
    const heroOn = s < 1.95;
    sphereGroup.visible = heroOn; word.visible = s < 1.5;
    if (heroOn) {
      morph = REDUCED ? 1 : sstep(2.4, 3.6, introT);
      const yOff = portrait() ? -0.75 : 0.12;
      sphereGroup.position.set(ht[0] * Math.max(K, 0.7), ht[1] + yOff, ht[2]);
      const sc = K * ht[3]; sphereGroup.scale.setScalar(sc);
      sphereGroup.rotation.x = lerp(sphereGroup.rotation.x, -0.22 - camY * 0.8 + (ptr.has ? -ptr.ny * 0.12 : 0), 1 - Math.exp(-dt * 2));
      sphereGroup.rotation.y = lerp(sphereGroup.rotation.y, (ptr.has ? ptr.nx * 0.25 : 0), 1 - Math.exp(-dt * 2));
      tilesGroup.rotation.z += dt * (0.1 + morph * 0.08);
      tilesGroup.rotation.y = (1 - morph) * T * 0.25;
      sphereGroup.updateMatrixWorld(true);
      _inv.copy(sphereGroup.matrixWorld).invert();
      collOn = s < 1.0;

      // нити марионетки: сверху вниз к кепке (якорь — в локальных координатах головы)
      const showStr = s < 1.2 && cs0() > 0.05;
      strings.forEach(r => {
        r.mesh.visible = showStr; if (!showStr) return;
        r.pinA.copy(r.top); core.localToWorld(r.pinB.set(r.ax, 1.12, 0.05));
        r.rest = r.pinA.distanceTo(r.pinB) * 1.035 / (r.n - 1);
      });

      // указатель → точка на поверхности сферы (в локальных координатах лоскутов)
      let plx = 1e9, ply = 1e9, plz = 1e9; sphereHover = false;
      if (ptr.has && s < 0.6) {
        sphereHover = sphereHit(hitTmp);
        tilesGroup.worldToLocal(hitTmp); plx = hitTmp.x; ply = hitTmp.y; plz = hitTmp.z;
      }
      for (let i = 0; i < N; i++) {
        const k = i * 3, m = morph;
        const hx = lerp(HS[k], HR[k], m), hy = lerp(HS[k + 1], HR[k + 1], m), hz = lerp(HS[k + 2], HR[k + 2], m);
        const nx = lerp(NS[k], NR[k], m), ny = lerp(NS[k + 1], NR[k + 1], m), nz = lerp(NS[k + 2], NR[k + 2], m);
        const dx = hx - plx, dy = hy - ply, dz = hz - plz, push = Math.exp(-(dx * dx + dy * dy + dz * dz) / 0.6) * 1.2;
        const on = introT > DL[i] ? 1 : 0, kk = 48 * on, cc = 7 * on + 0.4;
        V[k] += ((hx + nx * push - P[k]) * kk - V[k] * cc) * dt;
        V[k + 1] += ((hy + ny * push - P[k + 1]) * kk - V[k + 1] * cc) * dt;
        V[k + 2] += ((hz + nz * push - P[k + 2]) * kk - V[k + 2] * cc) * dt;
        P[k] += V[k] * dt; P[k + 1] += V[k + 1] * dt; P[k + 2] += V[k + 2] * dt;
        const dec = Math.exp(-dt * 2.4); SP[k] *= dec; SP[k + 1] *= dec; SP[k + 2] *= dec;
        qTmp.slerpQuaternions(QS[i], QR[i], m);
        eTmp.set(SP[k] + push * 0.5, SP[k + 1], SP[k + 2]); qSpin.setFromEuler(eTmp); qTmp.multiply(qSpin);
        const scl = REDUCED ? 1 : 0.3 + 0.7 * clamp((introT - DL[i] * 0.6) * 2.2, 0, 1);
        _m.compose(vTmp.set(P[k], P[k + 1], P[k + 2]), qTmp, sTmp.setScalar(scl));
        tileMeshes[kind[i]].setMatrixAt(slot[i], _m);
      }
      tileMeshes.forEach(m => { m.instanceMatrix.needsUpdate = true; });
      // голова смотрит на указатель, блики глаз дышат и моргают
      const cs = REDUCED ? 1 : sstep(0.3, 1.3, introT); core.scale.setScalar(Math.max(cs, 1e-3));
      core.rotation.y = lerp(core.rotation.y, (ptr.has ? ptr.nx * 0.5 : Math.sin(T * 0.4) * 0.15), 1 - Math.exp(-dt * 3));
      core.rotation.x = lerp(core.rotation.x, (ptr.has ? -ptr.ny * 0.3 : 0), 1 - Math.exp(-dt * 3));
      const blink = (T % 5.3) < 0.13 ? 0.12 : 1;
      eyes.forEach(e => { e.scale.y = lerp(e.scale.y, blink, 1 - Math.exp(-dt * 30)); });
      eyeMat.color.setRGB(1.0, 0.72, 0.25).multiplyScalar(3.6 + Math.sin(T * 2.1) * 0.7 + (sphereHover ? 1.5 : 0));
    } else { collOn = false; sphereHover = false; strings.forEach(r => { r.mesh.visible = false; }); }
    word.position.x = wordX(s) * VIS.w; word.position.y = -visAt(word.position.z).h / 2 + word.scale.y * 440 / 2048 * 0.5 + 0.05;
    word.material.opacity = 0.9 * (1 - sstep(0.6, 1.3, s));

    // ── бирки
    const KX = clamp(VIS.w / 15.7, 0.32, 1);
    [[photoA, trA, 1.0, 2.3], [photoB, trB, 1.0, 2.4], [photoC, trC, 2.15, 3.55]].forEach(([g, tr, a, b], j) => {
      g.visible = s > a - 0.15 && s < b + 0.1;
      if (!g.visible) return;
      const p = tr(s); g.position.set(p[0] * KX, p[1] + Math.sin(T * 0.8 + j) * 0.06, p[2]);
      g.rotation.y = -0.18 + camX * 0.3; g.rotation.z = Math.sin(T * 0.5 + j) * 0.03 + (j - 1) * 0.04;
      g.scale.setScalar(portrait() ? 0.7 : 1);
    });

    // ── лента «роликов»
    const galOn = s > 3.55 && s < 6.7;
    gallery.visible = galOn;
    const GK = portrait() ? 0.72 : 1;
    const gx = lerp(VIS.w / 2 + 1.6, -galleryLen * GK - VIS.w / 2 - 1.2, sstep(3.75, 6.45, s));
    gallery.position.set(gx, 0, 0); gallery.scale.setScalar(GK);
    hovered = null;
    if (galOn && ptr.has && !drag) {
      const hit = ray.intersectObjects(cards, false)[0]; if (hit) hovered = hit.object;
    }
    cards.forEach(c => {
      const u = c.userData; u.hov = lerp(u.hov, c === hovered ? 1 : 0, 1 - Math.exp(-dt * 10));
      c.position.set(u.home.x, u.home.y + Math.sin(T * 0.9 + u.ph) * 0.07, u.home.z + u.hov * 0.5);
      c.rotation.set(0, u.ry + (c === hovered ? ptr.nx * 0.25 : 0), u.rz);
      c.scale.setScalar(1 + u.hov * 0.07);
    });
    keys.forEach(M => {
      const vis = galOn; M.mace.visible = vis; M.rope.mesh.visible = vis;
      M.rope.pinA.set(gx + M.ix * GAP * GK, VIS.h / 2 + 0.9, M.z);
      if (vis && !M.live) { M.rope.reset(M.rope.pinA); M.live = true; } else if (!vis) M.live = false;
    });

    // ── главные цепи: пины по скроллу
    ropeA.pinA.fromArray(A_a(s)); ropeA.pinB.fromArray(A_b(s));
    ropeB.pinA.fromArray(B_a(s)); ropeB.pinB.fromArray(B_b(s));
    ropeB.mesh.visible = s < 1.35;
    const sl = slackA(s);
    ropeA.rest = ropeA.pinA.distanceTo(ropeA.pinB) * sl / (ropeA.n - 1);
    ropeB.rest = ropeB.pinA.distanceTo(ropeB.pinB) * 1.005 / (ropeB.n - 1);
    // звено лопается посреди «роликов» — щелчок замка, золотая вспышка
    const broken = s > 5.55 && s < 6.5;
    ropeA.brk = broken ? 31 : -1;
    if (broken && !wasBroken) { flash = 1; shake = 0.3; }
    wasBroken = broken;

    // ── карманные часы
    const bLive = s > 6.55;
    if (bLive && !watchLive) {
      const idx = Math.round((watchX() + 13) / 26 * (ropeA.n - 1));
      watchRope.idx = clamp(idx, 1, ropeA.n - 2);
      ropeA.at(watchRope.idx, watchRope.pinA); watchRope.reset(watchRope.pinA);
    }
    watchLive = bLive; watch.visible = bLive; watchRope.mesh.visible = bLive;
    if (bLive) {
      ropeA.at(watchRope.idx, watchRope.pinA); watchRope.pinA.y -= 0.04;
      if (drag) {
        const k = (watchRope.n - 1) * 3, tx = PW.x + drag.off.x, ty = PW.y + drag.off.y;
        const P2 = watchRope.P; P2[k] = lerp(P2[k], tx, 0.5); P2[k + 1] = lerp(P2[k + 1], ty, 0.5);
      }
    }

    // ── физика с фиксированным шагом
    acc += dt; let steps = 0;
    while (acc >= H && steps < 4) {
      ropeA.step(H); if (ropeB.mesh.visible) ropeB.step(H);
      if (strings[0].mesh.visible) strings.forEach(r => r.step(H));
      if (galOn) keys.forEach(M => M.rope.step(H));
      if (bLive) watchRope.step(H);
      acc -= H; steps++;
    }
    if (steps === 4) acc = 0;
    ropeA.updateMesh(); if (ropeB.mesh.visible) ropeB.updateMesh();
    if (strings[0].mesh.visible) strings.forEach(r => r.updateMesh());
    if (galOn) keys.forEach(M => {
      M.rope.updateMesh();
      const r = M.rope, n = r.n, end = r.at(n - 1, vTmp), prev = r.at(n - 2, sTmp);
      _v1.subVectors(end, prev).normalize();
      _v1.subVectors(prev, end).normalize();                       // от пешки вверх, к нити
      M.mace.position.copy(end);
      M.mace.quaternion.setFromUnitVectors(_Y, _v1); M.mace.rotateY(T * 0.8);
    });
    if (bLive) {
      watchRope.updateMesh();
      const n = watchRope.n, end = watchRope.at(n - 1, vTmp), prev = watchRope.at(n - 2, sTmp);
      const up = _v1.subVectors(prev, end).normalize();
      const vx = (watchRope.P[(n - 1) * 3] - watchRope.O[(n - 1) * 3]) / H;
      watchTwV += (-watchTw * 9 - watchTwV * 1.6 + vx * 0.9) * dt; watchTw += watchTwV * dt;
      const zA = vTmp.set(0, 0, 1), xA = new THREE.Vector3().crossVectors(up, zA).normalize(), zB = new THREE.Vector3().crossVectors(xA, up);
      _m.makeBasis(xA, up, zB); watch.quaternion.setFromRotationMatrix(_m); watch.rotateY(clamp(watchTw, -1.1, 1.1));
      const bs = portrait() ? 0.78 : 1; watch.scale.setScalar(bs);
      watch.position.copy(watchRope.at(n - 1, sTmp)).addScaledVector(up, 0.02);
    }

    // курсор
    if (!drag) document.body.style.cursor = (hovered || (sphereHover && s < 0.6)) ? 'pointer' : '';

    composer.render();
  }

  // отладка: #debug → window.__F, __F.sim(сек, s) прогоняет кадры без requestAnimationFrame
  if (location.hash === '#debug') window.__F = {
    ropeA, watchRope, watch, keys, get s() { return sCur; },
    sim(sec, s) {
      boot.style.display = 'none'; canvas.style.transition = 'none'; canvas.style.opacity = 1;
      if (s !== undefined) { sTarget = s; scrollTo(0, s * VH); }
      let t = last; for (let i = 0; i < sec * 60; i++) { t += 1000 / 60; tick(t); } return sCur;
    },
    snap() {   // кадр WebGL → <img> поверх страницы (холст в скрытой панели не обновляется)
      tick(last + 1000 / 60);
      let im = document.getElementById('__snap');
      if (!im) { im = document.createElement('img'); im.id = '__snap'; im.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;z-index:5;pointer-events:none'; document.body.appendChild(im); }
      im.src = canvas.toDataURL('image/jpeg', 0.85); return sCur;
    },
  };
  // первый кадр → убираем загрузку
  requestAnimationFrame((t) => { last = t; frame(t); canvas.classList.add('ready'); boot.classList.add('done'); introT = 0; });
}
