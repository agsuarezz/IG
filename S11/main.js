import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import * as TWEEN from "@tweenjs/tween.js";

// ============================================================================
// HORIZON — Cortometraje Cinematográfico 3D (Three.js + Shaders GLSL + Tween.js)
// ============================================================================

// 1. AUDIO AMBIENTAL OPCIONAL (WEB AUDIO API)
class CinemaAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = false;
    this.initialized = false;
    this.padGain = null;
  }

  toggle() {
    if (!this.initialized) this._init();
    this.enabled = !this.enabled;
    if (this.ctx && this.ctx.state === "suspended" && this.enabled) {
      this.ctx.resume();
    }
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.enabled ? 0.22 : 0.0, this.ctx.currentTime, 0.45);
    }
    return this.enabled;
  }

  _init() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.0;
    this.master.connect(this.ctx.destination);

    const freqs = [36.71, 55.0, 73.42, 110.0, 146.83, 174.61];
    const filter = this.ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    filter.Q.value = 1.8;

    this.padGain = this.ctx.createGain();
    this.padGain.gain.value = 0.32;
    filter.connect(this.padGain);
    this.padGain.connect(this.master);

    freqs.forEach((f, idx) => {
      const osc = this.ctx.createOscillator();
      osc.type = idx < 2 ? "sawtooth" : "triangle";
      osc.frequency.value = f;
      osc.detune.value = (idx % 2 === 0 ? 1 : -1) * (idx * 2.5);
      const g = this.ctx.createGain();
      g.gain.value = idx < 2 ? 0.16 : 0.09;
      osc.connect(g);
      g.connect(filter);
      osc.start();
    });

    this.filter = filter;
    this.initialized = true;
  }

  setIntensity(level) {
    if (!this.initialized || !this.enabled || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.filter.frequency.setTargetAtTime(320 + level * 1450, now, 0.35);
    this.padGain.gain.setTargetAtTime(0.24 + level * 0.26, now, 0.35);
  }
}

// ============================================================================
// 2. SHADERS GLSL (AGUJERO NEGRO GARGANTUA + PLUMA VOLUMÉTRICA DE MOTORES)
// ============================================================================

const ACCRETION_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ACCRETION_FRAG = `
  uniform float uTime;
  uniform float uIntensity;
  uniform float uInnerCut;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.05 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;
    float r = length(centered);
    if (r < uInnerCut || r > 1.0) discard;

    float rn = (r - uInnerCut) / (1.0 - uInnerCut);
    float angle = atan(centered.y, centered.x);
    float swirl = angle + uTime * (0.85 / max(r, 0.28)) + r * 5.6;

    float n1 = fbm(vec2(cos(swirl) * 2.4 + r * 6.5, sin(swirl) * 2.4 + uTime * 0.16));
    float n2 = fbm(vec2(r * 16.0 - uTime * 0.48, swirl * 2.0));
    float bands = 0.5 + 0.5 * sin(r * 44.0 - uTime * 1.6 + n1 * 4.2);

    float innerEdge = smoothstep(0.0, 0.09, rn);
    float outerEdge = 1.0 - smoothstep(0.42, 1.0, rn);
    float photonBoost = exp(-pow((rn - 0.05) * 16.0, 2.0)) * 0.95;
    float doppler = 0.72 + 0.42 * smoothstep(-0.85, 0.9, centered.x);

    float density = innerEdge * outerEdge * (0.38 + 0.72 * n1 * bands + 0.3 * n2);

    vec3 deepRed = vec3(0.42, 0.06, 0.01);
    vec3 moltenOrange = vec3(0.95, 0.34, 0.04);
    vec3 solarGold = vec3(1.22, 0.82, 0.36);
    vec3 hotWhite = vec3(1.55, 1.38, 1.12);

    vec3 col = mix(deepRed, moltenOrange, smoothstep(0.92, 0.32, rn));
    col = mix(col, solarGold, smoothstep(0.45, 0.06, rn) * (0.55 + 0.45 * n2));
    col += hotWhite * photonBoost;
    col *= doppler * uIntensity;

    float alpha = clamp(density * 1.05 + photonBoost * 0.45, 0.0, 1.0);
    gl_FragColor = vec4(col, alpha);
  }
`;

const HORIZON_RIM_VERT = `
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const HORIZON_RIM_FRAG = `
  uniform float uTime;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    float ndotv = clamp(dot(normalize(vNormal), normalize(vViewDir)), 0.0, 1.0);
    float fresnel = pow(1.0 - ndotv, 8.5);
    float shimmer = 0.92 + 0.08 * sin(uTime * 3.5);
    vec3 rimColor = vec3(1.65, 1.05, 0.42) * fresnel * 1.45 * shimmer;
    gl_FragColor = vec4(rimColor, 1.0);
  }
`;

// Shader suave para chorros de plasma iónico (sin bordes duros de cono)
const PLUME_VERT = `
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const PLUME_FRAG = `
  uniform float uTime;
  uniform float uPower;
  varying vec2 vUv;
  varying vec3 vNormal;
  varying vec3 vViewDir;
  void main() {
    // vUv.y = 1 en la tobera, 0 en la punta exterior
    float axial = pow(smoothstep(0.0, 1.0, vUv.y), 1.45);
    float edgeSoft = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 1.35);
    float machRings = 0.8 + 0.2 * sin(vUv.y * 26.0 - uTime * 32.0);
    float core = pow(vUv.y, 4.0) * 1.4;

    vec3 cyan = vec3(0.18, 0.72, 1.25);
    vec3 whiteCore = vec3(1.4, 1.5, 1.65);
    vec3 col = mix(cyan, whiteCore, clamp(core * 0.75, 0.0, 1.0)) * machRings * (0.65 + uPower * 0.45);
    float alpha = axial * edgeSoft * clamp(0.28 + uPower * 0.36, 0.0, 0.92);
    gl_FragColor = vec4(col, alpha);
  }
`;

// ============================================================================
// 3. TEXTURAS PROCEDURALES REALISTAS (CASCO NAVAL, PANELES SOLARES Y METEORITOS)
// ============================================================================

function createHullTextures() {
  const size = 512;
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext("2d");

  ctx.fillStyle = "#cfd6e0";
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = "#888888";
  bctx.fillRect(0, 0, size, size);

  // Paneles de titanio y cerámica térmica con variaciones sutiles
  let seed = 101;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  for (let gx = 0; gx < 8; gx++) {
    for (let gy = 0; gy < 8; gy++) {
      const px = gx * 64;
      const py = gy * 64;
      const tone = 192 + Math.floor(rand() * 34);
      ctx.fillStyle = `rgb(${tone},${tone + 4},${tone + 10})`;
      ctx.fillRect(px + 2, py + 2, 60, 60);

      // Grano metálico sutil
      for (let d = 0; d < 18; d++) {
        ctx.fillStyle = rand() > 0.5 ? "rgba(0,0,0,0.05)" : "rgba(255,255,255,0.06)";
        ctx.fillRect(px + 4 + rand() * 54, py + 4 + rand() * 54, 4, 2);
      }

      // Costuras hundidas en el bump map y remaches
      bctx.fillStyle = "#222222";
      bctx.fillRect(px, py, 64, 2);
      bctx.fillRect(px, py, 2, 64);

      bctx.fillStyle = "#cccccc";
      for (const rx of [px + 6, px + 56]) {
        for (const ry of [py + 6, py + 56]) {
          bctx.fillRect(rx, ry, 2, 2);
        }
      }
    }
  }

  // Franjas técnicas aeroespaciales (estilo NASA / exploración espacial)
  ctx.fillStyle = "#2b3445";
  ctx.fillRect(0, 124, size, 16);
  ctx.fillStyle = "#d9822b";
  ctx.fillRect(0, 144, size, 7);

  ctx.fillStyle = "#3a4559";
  ctx.fillRect(0, 380, size, 24);

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 8;
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap };
}

function createSolarPanelTextures() {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext("2d");

  ctx.fillStyle = "#0e1c36";
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = "#666666";
  bctx.fillRect(0, 0, size, size);

  // Celdas fotovoltaicas con líneas conductoras plateadas y doradas
  const cols = 16;
  const rows = 8;
  const cw = size / cols;
  const ch = size / rows;

  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      const x = c * cw;
      const y = r * ch;
      ctx.fillStyle = (c + r) % 2 === 0 ? "#13294d" : "#18335e";
      ctx.fillRect(x + 2, y + 2, cw - 4, ch - 4);

      // Micro-líneas de silicio
      ctx.fillStyle = "rgba(180, 215, 255, 0.2)";
      ctx.fillRect(x + cw * 0.5, y + 2, 1, ch - 4);

      bctx.fillStyle = "#1a1a1a";
      bctx.fillRect(x, y, cw, 2);
      bctx.fillRect(x, y, 2, ch);
    }
  }

  // Colectores de cobre/oro transversales
  ctx.fillStyle = "#c98f32";
  ctx.fillRect(0, size * 0.48, size, 10);

  const map = new THREE.CanvasTexture(canvas);
  map.anisotropy = 8;
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  return { map, bumpMap };
}

function createGoldFoilBumpTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, size, size);

  // Pliegues arrugados de manta térmica MLI espacial
  let s = 77;
  const rand = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  for (let i = 0; i < 420; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 10 + rand() * 34;
    const h = 8 + rand() * 26;
    const v = Math.floor(65 + rand() * 145);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y + (rand() - 0.5) * h);
    ctx.lineTo(x + w * 0.5, y + h);
    ctx.closePath();
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createAsteroidTextures() {
  const size = 512;
  const colorCanvas = document.createElement("canvas");
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext("2d");

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext("2d");

  ctx.fillStyle = "#48423d";
  ctx.fillRect(0, 0, size, size);
  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, size, size);

  let s = 909;
  const rand = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };

  // Grano basáltico y polvo férrico
  for (let i = 0; i < 6000; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 1 + rand() * 3.5;
    const g = Math.floor(38 + rand() * 58);
    ctx.fillStyle = `rgb(${g + 8},${g + 3},${g - 2})`;
    ctx.fillRect(x, y, rad, rad);

    const bv = Math.floor(50 + rand() * 150);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, rad, rad);
  }

  // Micro-cráteres de impacto con borde elevado
  for (let c = 0; c < 48; c++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const r = 6 + rand() * 26;

    const cg = ctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r);
    cg.addColorStop(0.0, "rgba(22, 18, 16, 0.72)");
    cg.addColorStop(0.7, "rgba(42, 36, 32, 0.45)");
    cg.addColorStop(0.88, "rgba(115, 102, 90, 0.42)");
    cg.addColorStop(1.0, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    const bg = bctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
    bg.addColorStop(0.0, "rgba(10, 10, 10, 0.9)");
    bg.addColorStop(0.75, "rgba(45, 45, 45, 0.7)");
    bg.addColorStop(0.9, "rgba(235, 235, 235, 0.75)");
    bg.addColorStop(1.0, "rgba(128, 128, 128, 0)");
    bctx.fillStyle = bg;
    bctx.beginPath();
    bctx.arc(cx, cy, r, 0, Math.PI * 2);
    bctx.fill();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap };
}

// Esculpe una geometría realista de meteorito con crestas y cráteres 3D reales
function createSculptedAsteroidGeometry(variantSeed) {
  const geom = new THREE.IcosahedronGeometry(1.0, 4);
  const pos = geom.attributes.position;

  let s = variantSeed * 7919 + 12345;
  const rand = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };

  // Centros de 10 cráteres 3D esculpidos sobre la superficie
  const craters = [];
  for (let c = 0; c < 10; c++) {
    const dir = new THREE.Vector3(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1).normalize();
    craters.push({ dir, radius: 0.24 + rand() * 0.34, depth: 0.1 + rand() * 0.14 });
  }

  // Ejes de elongación asimétrica (forma natural de roca espacial)
  const stretchX = 0.85 + rand() * 0.45;
  const stretchY = 0.65 + rand() * 0.38;
  const stretchZ = 0.8 + rand() * 0.42;
  const phase = rand() * 10;

  const v = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    n.copy(v).normalize();

    // Ruido orgánico multi-frecuencia para silueta rocosa
    const ridge1 = Math.sin(n.x * 2.8 + phase) * Math.cos(n.y * 2.5 - phase) * Math.sin(n.z * 2.6 + phase);
    const ridge2 = Math.sin(n.x * 6.4 - n.z * 5.2 + phase) * Math.cos(n.y * 6.8 + phase);
    const ridge3 = Math.cos((n.x + n.y - n.z) * 11.0 + phase);
    let r = 1.0 + ridge1 * 0.22 + ridge2 * 0.08 + ridge3 * 0.025;

    // Esculpir cráteres 3D con fondo hundido y labio exterior levantado
    for (const cr of craters) {
      const dist = n.distanceTo(cr.dir);
      if (dist < cr.radius) {
        const t = dist / cr.radius;
        if (t < 0.78) {
          const bowl = Math.cos((t / 0.78) * (Math.PI / 2));
          r -= bowl * cr.depth;
        } else {
          const rim = Math.sin(((t - 0.78) / 0.22) * Math.PI);
          r += rim * cr.depth * 0.22;
        }
      }
    }

    pos.setXYZ(i, n.x * r * stretchX, n.y * r * stretchY, n.z * r * stretchZ);
  }

  geom.computeVertexNormals();
  return geom;
}

// ============================================================================
// 4. VARIABLES DE ESCENA Y ELEMENTOS CINEMATOGRÁFICOS
// ============================================================================

let scene, camera, renderer, composer, bloomPass;
let blackHoleGroup, accretionMat, lensingMat, horizonRimMat;
let ship, shipCurve, engineTrail, warpStreaks, heatEmbers, asteroidGroups = [];
let sunPointLight, shipEngineLight, lensRingRef = null;

const tweenGroup = new TWEEN.Group();
const audio = new CinemaAudio();
const clock = new THREE.Clock();

const cineState = {
  camPos: new THREE.Vector3(-22.0, 4.2, 31.0),
  camLook: new THREE.Vector3(0, 0.3, 0),
  camRoll: 0,
  camFov: 38,
  camShake: 0,

  shipT: 0.0,
  shipBank: 0.0,
  wingSweep: 0.0,
  thrusterPower: 0.55,
  emberRate: 0.0,
  warpFactor: 0.0,
  bloomStrength: 0.54,
  fadeOpacity: 1.0,
  audioIntensity: 0.22,
};

let cycleElapsedMs = 0;
let currentActIndex = -1;
let actTimers = [];

const dom = {
  container: document.getElementById("canvas-container"),
  fadeCurtain: document.getElementById("fade-curtain"),
  titleOverlay: document.getElementById("title-overlay"),
  btnSound: document.getElementById("btn-sound"),
};

// ============================================================================
// 5. CONSTRUCCIÓN DE ESTRELLAS, AGUJERO NEGRO, METEORITOS Y NAVE ODYSSEY-IX
// ============================================================================

function createSoftGlowSpriteTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0.0, "rgba(255,255,255,1)");
  g.addColorStop(0.25, "rgba(255,240,210,0.85)");
  g.addColorStop(0.6, "rgba(255,180,100,0.22)");
  g.addColorStop(1.0, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

function buildStarfieldAndNebula(spriteTex) {
  const starCount = 3400;
  const pos = new Float32Array(starCount * 3);
  const cols = new Float32Array(starCount * 3);
  const palette = [
    new THREE.Color(0xcce4ff),
    new THREE.Color(0xffffff),
    new THREE.Color(0xffe7c2),
    new THREE.Color(0xffc994),
    new THREE.Color(0x98c5ff),
  ];

  for (let i = 0; i < starCount; i++) {
    const r = 115 + Math.random() * 190;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    pos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    pos[i * 3 + 1] = r * Math.cos(phi);
    pos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);

    const c = palette[Math.floor(Math.random() * palette.length)];
    const bright = 0.5 + Math.random() * 0.7;
    cols[i * 3] = c.r * bright;
    cols[i * 3 + 1] = c.g * bright;
    cols[i * 3 + 2] = c.b * bright;
  }

  const starGeom = new THREE.BufferGeometry();
  starGeom.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  starGeom.setAttribute("color", new THREE.BufferAttribute(cols, 3));

  scene.add(
    new THREE.Points(
      starGeom,
      new THREE.PointsMaterial({
        size: 1.1,
        map: spriteTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.92,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    )
  );

  // Polvo nebular sutil de fondo
  const nebCount = 90;
  const nebPos = new Float32Array(nebCount * 3);
  const nebCols = new Float32Array(nebCount * 3);
  for (let i = 0; i < nebCount; i++) {
    const r = 95 + Math.random() * 85;
    const theta = Math.random() * Math.PI * 2;
    nebPos[i * 3] = Math.cos(theta) * r;
    nebPos[i * 3 + 1] = (Math.random() - 0.5) * 45;
    nebPos[i * 3 + 2] = Math.sin(theta) * r;

    const warm = Math.random() > 0.55;
    nebCols[i * 3] = warm ? 0.32 : 0.08;
    nebCols[i * 3 + 1] = warm ? 0.14 : 0.16;
    nebCols[i * 3 + 2] = warm ? 0.05 : 0.36;
  }
  const nebGeom = new THREE.BufferGeometry();
  nebGeom.setAttribute("position", new THREE.BufferAttribute(nebPos, 3));
  nebGeom.setAttribute("color", new THREE.BufferAttribute(nebCols, 3));
  scene.add(
    new THREE.Points(
      nebGeom,
      new THREE.PointsMaterial({
        size: 42,
        map: spriteTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.11,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    )
  );
}

function buildBlackHole() {
  blackHoleGroup = new THREE.Group();

  horizonRimMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: HORIZON_RIM_VERT,
    fragmentShader: HORIZON_RIM_FRAG,
  });
  const eventHorizon = new THREE.Mesh(new THREE.SphereGeometry(4.15, 64, 48), horizonRimMat);
  blackHoleGroup.add(eventHorizon);

  accretionMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0.92 },
      uInnerCut: { value: 0.27 },
    },
    vertexShader: ACCRETION_VERT,
    fragmentShader: ACCRETION_FRAG,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const diskMain = new THREE.Mesh(new THREE.PlaneGeometry(32, 32, 1, 1), accretionMat);
  diskMain.rotation.x = -Math.PI / 2 + 0.14;
  diskMain.rotation.z = -0.18;
  blackHoleGroup.add(diskMain);

  lensingMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uIntensity: { value: 0.62 },
      uInnerCut: { value: 0.49 },
    },
    vertexShader: ACCRETION_VERT,
    fragmentShader: ACCRETION_FRAG,
    transparent: true,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const lensRing = new THREE.Mesh(new THREE.PlaneGeometry(17.4, 17.4, 1, 1), lensingMat);
  lensRing.rotation.z = -0.18;
  blackHoleGroup.add(lensRing);

  sunPointLight = new THREE.PointLight(0xffb866, 320, 115, 1.4);
  sunPointLight.position.set(0, 1.5, 0);
  blackHoleGroup.add(sunPointLight);

  scene.add(blackHoleGroup);
  return { lensRing };
}

function buildRealisticAsteroidBelt(curveSamples) {
  const { map, bumpMap } = createAsteroidTextures();
  const rockMat = new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.16,
    roughness: 0.92,
    metalness: 0.14,
  });

  // 3 variantes de geometría esculpida de alta resolución con cráteres 3D reales
  const variantGeoms = [
    createSculptedAsteroidGeometry(1),
    createSculptedAsteroidGeometry(2),
    createSculptedAsteroidGeometry(3),
  ];

  // Comprueba que un meteorito nunca invada el corredor de la nave en todo el ciclo de 36 s
  const isClearOfShipPath = (x0, y0, z0, orbitSpeed, rockRadius) => {
    const minDist = 7.8 + rockRadius;
    const minDistSq = minDist * minDist;
    for (let step = 0; step <= 12; step++) {
      const t = step * 3.0; // 0s..36s
      const cosA = Math.cos(orbitSpeed * t);
      const sinA = Math.sin(orbitSpeed * t);
      const ax = x0 * cosA - z0 * sinA;
      const az = x0 * sinA + z0 * cosA;
      for (let k = 0; k < curveSamples.length; k++) {
        const sp = curveSamples[k];
        const dx = ax - sp.x;
        const dy = y0 - sp.y;
        const dz = az - sp.z;
        if (dx * dx + dy * dy + dz * dz < minDistSq) {
          return false;
        }
      }
    }
    return true;
  };

  const perVariant = 42;
  let seed = 2026;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  asteroidGroups = [];

  variantGeoms.forEach((geom, vIdx) => {
    const mesh = new THREE.InstancedMesh(geom, rockMat, perVariant);
    const rocks = [];
    const dummy = new THREE.Object3D();

    for (let i = 0; i < perVariant; i++) {
      let x = 0;
      let y = 0;
      let z = 0;
      let scale = 1.0;
      let orbitSpeed = 0.015;

      if (vIdx === 0 && i === 0) {
        x = -17.5;
        y = -4.2;
        z = 21.0;
        scale = 1.5;
        orbitSpeed = 0.003;
      } else if (vIdx === 1 && i === 0) {
        x = 14.5;
        y = -4.4;
        z = 19.5;
        scale = 1.25;
        orbitSpeed = 0.003;
      } else {
        let placed = false;
        for (let tries = 0; tries < 40; tries++) {
          const radius = 21.0 + rand() * 34;
          const angle = rand() * Math.PI * 2;
          const cx = Math.cos(angle) * radius;
          const cz = Math.sin(angle) * radius;
          let cy = (rand() - 0.5) * 14.0;
          if (cz > 14 && cx < -4 && cx > -24 && Math.abs(cy) < 6.5) {
            cy = cy >= 0 ? 8.2 : -7.2;
          }
          const cScale = 0.24 + Math.pow(rand(), 2.1) * 1.4;
          const cSpeed = 0.012 + rand() * 0.02;

          if (isClearOfShipPath(cx, cy, cz, cSpeed, cScale * 1.4)) {
            x = cx;
            y = cy;
            z = cz;
            scale = cScale;
            orbitSpeed = cSpeed;
            placed = true;
            break;
          }
        }
        if (!placed) {
          // Respaldo seguro en plano inferior alejado de la trayectoria de escape
          const angle = rand() * Math.PI * 2;
          const radius = 26 + rand() * 24;
          x = Math.cos(angle) * radius;
          z = Math.sin(angle) * radius;
          y = -11.5 - rand() * 4.0;
          scale = 0.6 + rand() * 0.7;
          orbitSpeed = 0.012;
        }
      }

      const sx = scale * (0.85 + rand() * 0.35);
      const sy = scale * (0.75 + rand() * 0.35);
      const sz = scale * (0.85 + rand() * 0.35);

      rocks.push({
        x,
        y,
        z,
        sx,
        sy,
        sz,
        rx: rand() * Math.PI * 2,
        ry: rand() * Math.PI * 2,
        rz: rand() * Math.PI * 2,
        vrx: (rand() - 0.5) * 0.32,
        vry: (rand() - 0.5) * 0.38,
        orbitSpeed,
      });

      dummy.position.set(x, y, z);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }

    mesh.instanceMatrix.needsUpdate = true;
    scene.add(mesh);
    asteroidGroups.push({ mesh, rocks, dummy });
  });
}

// Nave espacial realista de alto detalle (ODYSSEY-IX Mk II)
function buildRealisticOdysseyShip() {
  const root = new THREE.Group();
  const bankGroup = new THREE.Group();
  root.add(bankGroup);

  const hullTex = createHullTextures();
  const solarTex = createSolarPanelTextures();
  const foilBump = createGoldFoilBumpTexture();

  const hullMat = new THREE.MeshStandardMaterial({
    map: hullTex.map,
    bumpMap: hullTex.bumpMap,
    bumpScale: 0.035,
    roughness: 0.36,
    metalness: 0.55,
  });

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: 0x3b4454,
    bumpMap: hullTex.bumpMap,
    bumpScale: 0.025,
    roughness: 0.38,
    metalness: 0.82,
  });

  const darkCarbonMat = new THREE.MeshStandardMaterial({
    color: 0x161b24,
    roughness: 0.52,
    metalness: 0.72,
  });

  const goldFoilMat = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    bumpMap: foilBump,
    bumpScale: 0.06,
    roughness: 0.28,
    metalness: 0.92,
  });

  const solarMat = new THREE.MeshStandardMaterial({
    map: solarTex.map,
    bumpMap: solarTex.bumpMap,
    bumpScale: 0.02,
    roughness: 0.22,
    metalness: 0.75,
  });

  const bridgeGlassMat = new THREE.MeshStandardMaterial({
    color: 0x0b1f33,
    emissive: 0x2ec8ff,
    emissiveIntensity: 1.15,
    roughness: 0.08,
    metalness: 0.9,
  });

  const cabinGlowMat = new THREE.MeshBasicMaterial({ color: 0xffdf9e });

  // 1. Proa aerodinámica esculpida con LatheGeometry (ordenada de menor a mayor Y para normales exteriores y cerrada atrás)
  const noseProfile = [
    new THREE.Vector2(0.0, 0.35),
    new THREE.Vector2(0.42, 0.35),
    new THREE.Vector2(0.54, 0.45),
    new THREE.Vector2(0.6, 0.85),
    new THREE.Vector2(0.56, 1.65),
    new THREE.Vector2(0.42, 2.35),
    new THREE.Vector2(0.24, 2.95),
    new THREE.Vector2(0.14, 3.28),
    new THREE.Vector2(0.0, 3.35),
  ];
  const noseGeom = new THREE.LatheGeometry(noseProfile, 24);
  noseGeom.rotateX(Math.PI / 2);
  const noseMesh = new THREE.Mesh(noseGeom, hullMat);
  bankGroup.add(noseMesh);

  // Puerto de acoplamiento delantero + antena de radar
  const dockRing = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.032, 10, 20), titaniumMat);
  dockRing.position.z = 3.32;
  bankGroup.add(dockRing);

  const sensorMast = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.022, 0.65, 8), titaniumMat);
  sensorMast.position.set(0, 0.56, 2.15);
  sensorMast.rotation.x = -0.3;
  const dishMat = hullMat.clone();
  dishMat.side = THREE.DoubleSide;
  const dish = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.42),
    dishMat
  );
  dish.position.set(0, 0.86, 2.02);
  dish.rotation.x = Math.PI * 0.68;
  bankGroup.add(sensorMast, dish);

  // Puente de mando (cabina acristalada con marcos estructurales)
  const bridgeHousing = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.24, 0.92), titaniumMat);
  bridgeHousing.position.set(0, 0.45, 1.52);
  bridgeHousing.rotation.x = 0.16;
  bankGroup.add(bridgeHousing);

  for (const wx of [-0.18, 0, 0.18]) {
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.11, 0.44), bridgeGlassMat);
    pane.position.set(wx, 0.52, 1.72);
    pane.rotation.x = 0.28;
    bankGroup.add(pane);
  }

  // Escudo térmico dorsal y mamparos acanalados
  const heatShield = new THREE.Mesh(new THREE.CylinderGeometry(0.61, 0.58, 0.28, 24), darkCarbonMat);
  heatShield.rotation.x = Math.PI / 2;
  heatShield.position.z = 0.65;
  bankGroup.add(heatShield);

  // 2. Celosía estructural central (truss) + 4 tanques criogénicos dorados MLI
  const coreTube = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 2.55, 16), titaniumMat);
  coreTube.rotation.x = Math.PI / 2;
  coreTube.position.z = -0.9;
  bankGroup.add(coreTube);

  for (let b = 0; b < 6; b++) {
    const a = (b * Math.PI) / 3;
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 2.35, 6), darkCarbonMat);
    beam.rotation.x = Math.PI / 2;
    beam.position.set(Math.cos(a) * 0.36, Math.sin(a) * 0.36, -0.9);
    bankGroup.add(beam);
  }

  for (let t = 0; t < 4; t++) {
    const a = (t * Math.PI) / 2 + Math.PI / 4;
    const tank = new THREE.Mesh(new THREE.SphereGeometry(0.24, 18, 14), goldFoilMat);
    tank.scale.set(0.95, 0.95, 1.35);
    tank.position.set(Math.cos(a) * 0.42, Math.sin(a) * 0.42, -1.52);
    bankGroup.add(tank);
  }

  // 3. Anillo centrífugo modular de 12 cápsulas presurizadas (estilo Endurance)
  const centrifuge = new THREE.Group();
  centrifuge.position.z = -0.45;
  bankGroup.add(centrifuge);

  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.085, 14, 48), titaniumMat);
  centrifuge.add(innerRing);

  const hubCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.36, 20), titaniumMat);
  hubCollar.rotation.x = Math.PI / 2;
  centrifuge.add(hubCollar);

  const numModules = 12;
  for (let i = 0; i < numModules; i++) {
    const a = (i / numModules) * Math.PI * 2;
    const modGroup = new THREE.Group();
    modGroup.position.set(Math.cos(a) * 1.32, Math.sin(a) * 1.32, 0);
    modGroup.rotation.z = a;

    const moduleBody = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.52, 0.42), hullMat);
    modGroup.add(moduleBody);

    const trimCap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.08, 0.44), darkCarbonMat);
    trimCap.position.y = 0.24;
    modGroup.add(trimCap);

    // Ventanillas cálidas iluminadas en el exterior y proa de cada módulo
    const winFront = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.28, 0.03), cabinGlowMat);
    winFront.position.set(0.06, 0, 0.215);
    const winOuter = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.26, 0.16), cabinGlowMat);
    winOuter.position.set(0.155, 0, 0);
    modGroup.add(winFront, winOuter);

    centrifuge.add(modGroup);
  }

  // 4 brazos radiales de ascensor con refuerzos laterales
  for (let s = 0; s < 4; s++) {
    const a = (s * Math.PI) / 2;
    const spokeGroup = new THREE.Group();
    spokeGroup.rotation.z = a;
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 2.35, 10), hullMat);
    const railA = new THREE.Mesh(new THREE.BoxGeometry(0.025, 2.3, 0.025), darkCarbonMat);
    railA.position.z = 0.09;
    const railB = new THREE.Mesh(new THREE.BoxGeometry(0.025, 2.3, 0.025), darkCarbonMat);
    railB.position.z = -0.09;
    spokeGroup.add(tube, railA, railB);
    centrifuge.add(spokeGroup);
  }

  // 4. Sección trasera de propulsión cerrada + 3 toberas parabólicas (ordenadas de menor a mayor Y)
  const aftProfile = [
    new THREE.Vector2(0.0, -2.95),
    new THREE.Vector2(0.54, -2.95),
    new THREE.Vector2(0.64, -2.65),
    new THREE.Vector2(0.62, -2.18),
    new THREE.Vector2(0.45, -1.95),
    new THREE.Vector2(0.0, -1.95),
  ];
  const aftGeom = new THREE.LatheGeometry(aftProfile, 24);
  aftGeom.rotateX(Math.PI / 2);
  bankGroup.add(new THREE.Mesh(aftGeom, hullMat));

  // Aletas estabilizadoras dorsales/ventrales
  for (const sy of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.52, 0.85), titaniumMat);
    fin.position.set(0, sy * 0.72, -2.55);
    bankGroup.add(fin);
  }

  // Perfil de tobera parabólica de motor cohete real (DoubleSide para interior y exterior sólidos)
  const nozzleProfile = [
    new THREE.Vector2(0.25, -0.56),
    new THREE.Vector2(0.22, -0.42),
    new THREE.Vector2(0.15, -0.22),
    new THREE.Vector2(0.09, -0.08),
    new THREE.Vector2(0.11, 0.0),
  ];
  const nozzleGeom = new THREE.LatheGeometry(nozzleProfile, 20);
  nozzleGeom.rotateX(Math.PI / 2);
  const nozzleMat = darkCarbonMat.clone();
  nozzleMat.side = THREE.DoubleSide;

  const plumeShaderMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPower: { value: 0.6 },
    },
    vertexShader: PLUME_VERT,
    fragmentShader: PLUME_FRAG,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const thrusterCones = [];
  const nozzleOffsets = [
    [0, 0.21, -2.9],
    [-0.29, -0.17, -2.9],
    [0.29, -0.17, -2.9],
  ];
  for (const [nx, ny, nz] of nozzleOffsets) {
    const bell = new THREE.Mesh(nozzleGeom, nozzleMat);
    bell.position.set(nx, ny, nz);
    bankGroup.add(bell);

    // Anillo refrigerador exterior de la tobera
    const coolRing = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.018, 8, 20), titaniumMat);
    coolRing.position.set(nx, ny, nz - 0.36);
    bankGroup.add(coolRing);

    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.12, 12, 10),
      new THREE.MeshBasicMaterial({ color: 0xbef5ff })
    );
    core.position.set(nx, ny, nz - 0.38);
    bankGroup.add(core);

    const plume = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.02, 2.2, 16, 1, true), plumeShaderMat);
    plume.rotation.x = Math.PI / 2;
    plume.position.set(nx, ny, nz - 1.55);
    bankGroup.add(plume);
    thrusterCones.push(plume);
  }

  shipEngineLight = new THREE.PointLight(0x45d6ff, 10, 14, 2);
  shipEngineLight.position.set(0, 0, -3.7);
  bankGroup.add(shipEngineLight);

  // 5. Alas solares/radiadoras articuladas con bisagras y paneles fotovoltaicos detallados
  const wingPivots = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.56, 0, -2.25);
    bankGroup.add(pivot);

    // Bisagra mecánica pesada
    const hinge = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.35, 12), titaniumMat);
    pivot.add(hinge);

    // Larguero estructural principal
    const spar = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.07, 0.14), titaniumMat);
    spar.position.set(side * 1.28, 0, -0.05);
    pivot.add(spar);

    // Dos alas fotovoltaicas paralelas con textura solar realista
    for (const wz of [-0.26, 0.22]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.035, 0.36), darkCarbonMat);
      frame.position.set(side * 1.32, 0, wz);
      const cell = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.042, 0.31), solarMat);
      cell.position.set(side * 1.32, 0, wz);
      pivot.add(frame, cell);
    }

    // Luz de navegación en la punta del ala
    const tipLight = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 10, 8),
      new THREE.MeshBasicMaterial({ color: side === 1 ? 0x00ffaa : 0xff3b5c })
    );
    tipLight.position.set(side * 2.58, 0, -0.05);
    pivot.add(tipLight);

    wingPivots.push({ pivot, side });
  }

  scene.add(root);
  return { root, bankGroup, centrifuge, wingPivots, thrusterCones, plumeShaderMat };
}

function createParticlePool(count, colorHex, size, spriteTex) {
  const positions = new Float32Array(count * 3);
  const data = [];
  for (let i = 0; i < count; i++) {
    positions[i * 3 + 1] = -999;
    data.push({ life: 0, vx: 0, vy: 0, vz: 0 });
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: colorHex,
    size,
    map: spriteTex,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const points = new THREE.Points(geom, mat);
  points.frustumCulled = false;
  scene.add(points);
  return { points, positions, geom, mat, data };
}

function buildWarpStreaks() {
  const count = 180;
  const positions = new Float32Array(count * 6);
  const seeds = [];
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const rad = 2.8 + Math.random() * 14.0;
    const z = (Math.random() - 0.5) * 55;
    seeds.push({ angle, rad, z, speed: 35 + Math.random() * 45 });
  }
  const geom = new THREE.BufferGeometry();
  geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.LineBasicMaterial({
    color: 0xa6f0ff,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const lines = new THREE.LineSegments(geom, mat);
  lines.frustumCulled = false;
  camera.add(lines);
  scene.add(camera);
  return { lines, positions, geom, mat, seeds };
}

// ============================================================================
// 6. COREOGRAFÍA CINEMATOGRÁFICA DE 5 ACTOS (BUCLE 36s)
// ============================================================================

function clearActTimers() {
  actTimers.forEach((id) => clearTimeout(id));
  actTimers = [];
}

function startCinematicLoop() {
  clearActTimers();
  tweenGroup.removeAll();
  cycleElapsedMs = 0;
  currentActIndex = 0;

  const t0 = 0;

  cineState.camPos.set(-22.0, 4.2, 31.0);
  cineState.camLook.set(0.0, 0.3, 0.0);
  cineState.camRoll = 0.025;
  cineState.camFov = 38;
  cineState.camShake = 0;
  cineState.shipT = 0.0;
  cineState.shipBank = 0.0;
  cineState.wingSweep = 0.0;
  cineState.thrusterPower = 0.55;
  cineState.emberRate = 0.0;
  cineState.warpFactor = 0.0;
  cineState.bloomStrength = 0.54;
  cineState.fadeOpacity = 1.0;
  cineState.audioIntensity = 0.22;

  dom.titleOverlay.classList.remove("visible");

  // --- ACTO I (0s -> 8s) ---
  new TWEEN.Tween(cineState, tweenGroup)
    .to({ fadeOpacity: 0.0 }, 2200)
    .easing(TWEEN.Easing.Cubic.Out)
    .start(t0);

  new TWEEN.Tween(cineState.camPos, tweenGroup)
    .to({ x: -13.5, y: 5.4, z: 26.5 }, 8000)
    .easing(TWEEN.Easing.Sinusoidal.InOut)
    .start(t0);

  new TWEEN.Tween(cineState.camLook, tweenGroup)
    .to({ x: 0.0, y: 0.6, z: 0.0 }, 8000)
    .easing(TWEEN.Easing.Sinusoidal.InOut)
    .start(t0);

  new TWEEN.Tween(cineState, tweenGroup)
    .to({ shipT: 0.18, camRoll: -0.02, audioIntensity: 0.35 }, 8000)
    .easing(TWEEN.Easing.Linear.None)
    .start(t0);

  actTimers.push(setTimeout(() => dom.titleOverlay.classList.add("visible"), 1600));
  actTimers.push(setTimeout(() => dom.titleOverlay.classList.remove("visible"), 5600));

  // --- ACTO II (8s -> 16s): Hero 3/4 de la nave ODYSSEY-IX ---
  actTimers.push(
    setTimeout(() => {
      currentActIndex = 1;
      const sp = shipCurve.getPointAt(cineState.shipT);
      cineState.camPos.set(sp.x + 5.8, sp.y + 1.8, sp.z + 5.4);
      cineState.camLook.copy(sp);
      cineState.camFov = 44;
      cineState.camRoll = -0.06;

      new TWEEN.Tween(cineState, tweenGroup)
        .to({ shipT: 0.48, thrusterPower: 0.95, shipBank: 0.25, audioIntensity: 0.58 }, 8000)
        .easing(TWEEN.Easing.Quadratic.InOut)
        .start(cycleElapsedMs);

      new TWEEN.Tween(cineState, tweenGroup)
        .to({ camRoll: 0.05, camFov: 48 }, 8000)
        .easing(TWEEN.Easing.Sinusoidal.InOut)
        .start(cycleElapsedMs);
    }, 8000)
  );

  // --- ACTO III (16s -> 24s): Slingshot gravitatorio ---
  actTimers.push(
    setTimeout(() => {
      currentActIndex = 2;
      new TWEEN.Tween(cineState, tweenGroup)
        .to(
          {
            shipT: 0.8,
            shipBank: 0.72,
            thrusterPower: 1.35,
            emberRate: 0.95,
            camFov: 56,
            camRoll: 0.2,
            camShake: 0.06,
            bloomStrength: 0.72,
            audioIntensity: 0.88,
          },
          8000
        )
        .easing(TWEEN.Easing.Cubic.InOut)
        .start(cycleElapsedMs);
    }, 16000)
  );

  // --- ACTO IV (24s -> 30.5s): Plegado de alas + Salto Hiperespacial ---
  actTimers.push(
    setTimeout(() => {
      currentActIndex = 3;
      new TWEEN.Tween(cineState, tweenGroup)
        .to({ wingSweep: 1.0, shipBank: 0.0, emberRate: 0.0, camRoll: 0.0 }, 1600)
        .easing(TWEEN.Easing.Back.InOut)
        .start(cycleElapsedMs);

      new TWEEN.Tween(cineState, tweenGroup)
        .to(
          {
            shipT: 0.995,
            thrusterPower: 2.0,
            warpFactor: 1.0,
            camFov: 70,
            camShake: 0.1,
            bloomStrength: 1.15,
            audioIntensity: 1.0,
          },
          4800
        )
        .delay(1100)
        .easing(TWEEN.Easing.Exponential.In)
        .start(cycleElapsedMs);
    }, 24000)
  );

  // --- ACTO V (30.5s -> 36s): Silencio en el horizonte ---
  actTimers.push(
    setTimeout(() => {
      currentActIndex = 4;
      cineState.camPos.set(14.0, 9.5, 29.0);
      cineState.camLook.set(0, 0.3, 0);
      cineState.camRoll = 0;
      cineState.camFov = 42;
      cineState.camShake = 0;
      cineState.warpFactor = 0;

      new TWEEN.Tween(cineState, tweenGroup)
        .to({ bloomStrength: 0.56, audioIntensity: 0.25 }, 2000)
        .easing(TWEEN.Easing.Cubic.Out)
        .start(cycleElapsedMs);

      new TWEEN.Tween(cineState.camPos, tweenGroup)
        .to({ x: 20.5, y: 12.2, z: 36.5 }, 5500)
        .easing(TWEEN.Easing.Sinusoidal.Out)
        .start(cycleElapsedMs);

      new TWEEN.Tween(cineState, tweenGroup)
        .to({ fadeOpacity: 1.0 }, 1600)
        .delay(3800)
        .easing(TWEEN.Easing.Cubic.In)
        .onComplete(startCinematicLoop)
        .start(cycleElapsedMs);
    }, 30500)
  );
}

// ============================================================================
// 7. ACTUALIZACIÓN POR FRAME E INICIALIZACIÓN
// ============================================================================

const tmpShipPos = new THREE.Vector3();
const tmpShipTan = new THREE.Vector3();
const tmpRight = new THREE.Vector3();
const tmpUp = new THREE.Vector3(0, 1, 0);
const tmpTargetCam = new THREE.Vector3();
const tmpTargetLook = new THREE.Vector3();

function updateParticles(pool, dt, emitFn) {
  const { positions, geom, data } = pool;
  for (let i = 0; i < data.length; i++) {
    const p = data[i];
    if (p.life > 0) {
      p.life -= dt;
      positions[i * 3] += p.vx * dt;
      positions[i * 3 + 1] += p.vy * dt;
      positions[i * 3 + 2] += p.vz * dt;
      if (p.life <= 0) positions[i * 3 + 1] = -999;
    } else if (emitFn) {
      emitFn(p, i, positions);
    }
  }
  geom.attributes.position.needsUpdate = true;
}

function updateWarpLines(dt) {
  const w = cineState.warpFactor;
  warpStreaks.mat.opacity = w * 0.88;
  if (w <= 0.01) return;

  const pos = warpStreaks.positions;
  const len = 1.2 + w * 14.0;
  for (let i = 0; i < warpStreaks.seeds.length; i++) {
    const s = warpStreaks.seeds[i];
    s.z += s.speed * (0.4 + w * 2.4) * dt;
    if (s.z > 8) s.z = -48;
    const x = Math.cos(s.angle) * s.rad;
    const y = Math.sin(s.angle) * s.rad;
    const idx = i * 6;
    pos[idx] = x;
    pos[idx + 1] = y;
    pos[idx + 2] = s.z;
    pos[idx + 3] = x;
    pos[idx + 4] = y;
    pos[idx + 5] = s.z - len;
  }
  warpStreaks.geom.attributes.position.needsUpdate = true;
}

function init() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x010206);

  camera = new THREE.PerspectiveCamera(38, window.innerWidth / window.innerHeight, 0.1, 450);

  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  dom.container.appendChild(renderer.domElement);

  composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  bloomPass = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.54,
    0.45,
    0.72
  );
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  // Iluminación espacial de 3 puntos para realzar detalles metálicos y cráteres
  scene.add(new THREE.AmbientLight(0x1b2740, 0.85));
  const rimDir = new THREE.DirectionalLight(0x98ceff, 1.15);
  rimDir.position.set(-22, 16, 26);
  scene.add(rimDir);
  const warmFill = new THREE.DirectionalLight(0xffbe73, 0.75);
  warmFill.position.set(16, -6, 12);
  scene.add(warmFill);

  const spriteTex = createSoftGlowSpriteTexture();
  buildStarfieldAndNebula(spriteTex);

  const bh = buildBlackHole();
  lensRingRef = bh.lensRing;

  shipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-34, 4.5, 22),
    new THREE.Vector3(-20, 2.2, 16),
    new THREE.Vector3(-9.5, 0.6, 11.2),
    new THREE.Vector3(2.8, -0.5, 9.6),
    new THREE.Vector3(11.8, 0.4, 2.2),
    new THREE.Vector3(14.5, 2.5, -10.5),
    new THREE.Vector3(24.0, 5.2, -32.0),
    new THREE.Vector3(56.0, 12.0, -98.0),
  ]);

  buildRealisticAsteroidBelt(shipCurve.getSpacedPoints(150));
  ship = buildRealisticOdysseyShip();

  engineTrail = createParticlePool(140, 0x62e8ff, 0.65, spriteTex);
  heatEmbers = createParticlePool(120, 0xffaa3b, 0.45, spriteTex);
  warpStreaks = buildWarpStreaks();

  dom.btnSound.addEventListener("click", () => {
    const on = audio.toggle();
    dom.btnSound.textContent = on ? "🔊" : "🔇";
  });

  window.addEventListener("resize", () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
    bloomPass.resolution.set(w, h);
  });

  startCinematicLoop();
}

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;
  cycleElapsedMs += dt * 1000;

  tweenGroup.update(cycleElapsedMs);

  // Shaders del Agujero Negro y motores
  accretionMat.uniforms.uTime.value = elapsed;
  lensingMat.uniforms.uTime.value = elapsed * 0.85;
  horizonRimMat.uniforms.uTime.value = elapsed;
  ship.plumeShaderMat.uniforms.uTime.value = elapsed;
  ship.plumeShaderMat.uniforms.uPower.value = cineState.thrusterPower;
  if (lensRingRef) lensRingRef.lookAt(camera.position);

  // Actualizar los 3 grupos de meteoritos esculpidos
  for (const grp of asteroidGroups) {
    const { mesh, rocks, dummy } = grp;
    for (let i = 0; i < rocks.length; i++) {
      const r = rocks[i];
      r.rx += r.vrx * dt;
      r.ry += r.vry * dt;
      const cosA = Math.cos(r.orbitSpeed * dt);
      const sinA = Math.sin(r.orbitSpeed * dt);
      const nx = r.x * cosA - r.z * sinA;
      const nz = r.x * sinA + r.z * cosA;
      r.x = nx;
      r.z = nz;
      dummy.position.set(r.x, r.y, r.z);
      dummy.rotation.set(r.rx, r.ry, r.rz);
      dummy.scale.set(r.sx, r.sy, r.sz);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }

  // Actualizar nave ODYSSEY-IX
  const u = THREE.MathUtils.clamp(cineState.shipT, 0, 0.999);
  shipCurve.getPointAt(u, tmpShipPos);
  shipCurve.getTangentAt(u, tmpShipTan).normalize();

  ship.root.position.copy(tmpShipPos);
  ship.root.lookAt(tmpShipPos.clone().add(tmpShipTan));
  ship.bankGroup.rotation.z = cineState.shipBank;
  ship.centrifuge.rotation.z += dt * (1.1 + cineState.thrusterPower * 0.55);

  ship.wingPivots.forEach(({ pivot, side }) => {
    pivot.rotation.y = side * cineState.wingSweep * 0.95;
  });

  const pwr = cineState.thrusterPower;
  ship.thrusterCones.forEach((cone, idx) => {
    const flicker = 0.93 + 0.1 * Math.sin(elapsed * 28 + idx * 2.1);
    cone.scale.set(0.85 + pwr * 0.18, (0.7 + pwr * 0.85) * flicker, 0.85 + pwr * 0.18);
  });
  shipEngineLight.intensity = 6 + pwr * 12;
  ship.root.visible = currentActIndex !== 4;

  updateParticles(engineTrail, dt, (p, i, arr) => {
    if (currentActIndex === 4 || Math.random() > 0.62) return;
    p.life = 0.45 + Math.random() * 0.35;
    arr[i * 3] = tmpShipPos.x - tmpShipTan.x * 3.4 + (Math.random() - 0.5) * 0.35;
    arr[i * 3 + 1] = tmpShipPos.y - tmpShipTan.y * 3.4 + (Math.random() - 0.5) * 0.3;
    arr[i * 3 + 2] = tmpShipPos.z - tmpShipTan.z * 3.4 + (Math.random() - 0.5) * 0.35;
    p.vx = -tmpShipTan.x * (5 + pwr * 6) + (Math.random() - 0.5) * 0.5;
    p.vy = -tmpShipTan.y * (5 + pwr * 6) + (Math.random() - 0.5) * 0.5;
    p.vz = -tmpShipTan.z * (5 + pwr * 6) + (Math.random() - 0.5) * 0.5;
  });

  updateParticles(heatEmbers, dt, (p, i, arr) => {
    if (cineState.emberRate <= 0.05 || Math.random() > cineState.emberRate * 0.55) return;
    p.life = 0.55 + Math.random() * 0.5;
    arr[i * 3] = tmpShipPos.x + (Math.random() - 0.5) * 1.8;
    arr[i * 3 + 1] = tmpShipPos.y + (Math.random() - 0.5) * 1.0;
    arr[i * 3 + 2] = tmpShipPos.z + (Math.random() - 0.5) * 1.8;
    p.vx = -tmpShipTan.x * 9 + (Math.random() - 0.5) * 3.0;
    p.vy = -tmpShipTan.y * 9 + (Math.random() - 0.5) * 2.2;
    p.vz = -tmpShipTan.z * 9 + (Math.random() - 0.5) * 3.0;
  });

  // Cámara cinematográfica por acto
  tmpRight.crossVectors(tmpShipTan, tmpUp).normalize();

  if (currentActIndex === 0 || currentActIndex === 4) {
    camera.position.copy(cineState.camPos);
    camera.lookAt(cineState.camLook);
  } else if (currentActIndex === 1) {
    tmpTargetCam
      .copy(tmpShipPos)
      .addScaledVector(tmpRight, 5.8)
      .addScaledVector(tmpShipTan, 4.0)
      .add(new THREE.Vector3(0, 1.6, 0));
    tmpTargetLook.copy(tmpShipPos).lerp(new THREE.Vector3(0, 0, 0), 0.22);
    camera.position.lerp(tmpTargetCam, Math.min(1, dt * 3.8));
    cineState.camLook.lerp(tmpTargetLook, Math.min(1, dt * 4.8));
    camera.lookAt(cineState.camLook);
  } else if (currentActIndex === 2) {
    tmpTargetCam
      .copy(tmpShipPos)
      .addScaledVector(tmpRight, 6.0)
      .addScaledVector(tmpShipTan, -4.6)
      .add(new THREE.Vector3(0, 2.6, 0));
    tmpTargetLook.copy(tmpShipPos).lerp(new THREE.Vector3(0, 0.2, 0), 0.48);
    camera.position.lerp(tmpTargetCam, Math.min(1, dt * 4.5));
    cineState.camLook.lerp(tmpTargetLook, Math.min(1, dt * 5.0));
    camera.lookAt(cineState.camLook);
  } else if (currentActIndex === 3) {
    tmpTargetCam
      .copy(tmpShipPos)
      .addScaledVector(tmpShipTan, -9.0 - cineState.warpFactor * 6.0)
      .add(new THREE.Vector3(1.4, 2.2, 0));
    tmpTargetLook.copy(tmpShipPos).addScaledVector(tmpShipTan, 6.0);
    camera.position.lerp(tmpTargetCam, Math.min(1, dt * 5.5));
    cineState.camLook.lerp(tmpTargetLook, Math.min(1, dt * 6.5));
    camera.lookAt(cineState.camLook);
  }

  if (cineState.camShake > 0.001) {
    camera.position.x += (Math.random() - 0.5) * cineState.camShake;
    camera.position.y += (Math.random() - 0.5) * cineState.camShake;
  }
  camera.rotation.z += cineState.camRoll;

  if (Math.abs(camera.fov - cineState.camFov) > 0.05) {
    camera.fov = cineState.camFov;
    camera.updateProjectionMatrix();
  }

  bloomPass.strength = cineState.bloomStrength;
  audio.setIntensity(cineState.audioIntensity);
  dom.fadeCurtain.style.opacity = String(cineState.fadeOpacity);
  updateWarpLines(dt);

  composer.render();
}

init();
animate();
