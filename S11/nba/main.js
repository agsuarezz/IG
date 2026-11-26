import * as THREE from "three";
import * as TWEEN from "@tweenjs/tween.js";

// ============================================================================
// 1. CONSTANTES DE LA PISTA NBA
// ============================================================================

const GRAVITY = 9.81;
const BALL_RADIUS = 0.125;
const RIM_POS = new THREE.Vector3(0, 3.05, -10.85);
const RIM_RADIUS = 0.255;
const BACKBOARD_Z = -11.24;

// Rango exacto de la zona verde en la barra (coincide al píxel con CSS: left 74%, width 12%)
const GREEN_MIN = 0.74;
const GREEN_MAX = 0.86;
const GREEN_CENTER = (GREEN_MIN + GREEN_MAX) * 0.5;

const COURT_SPOTS = [
  { name: "Tiro Libre", x: 0.0, z: -6.25, pts: 2 },
  { name: "Triple Frontal", x: 0.0, z: -3.1, pts: 3 },
  { name: "Esquina Izq.", x: -6.85, z: -9.85, pts: 3 },
  { name: "Esquina Der.", x: 6.85, z: -9.85, pts: 3 },
  { name: "Media Distancia", x: 3.9, z: -6.6, pts: 2 },
];

// ============================================================================
// 2. AUDIO SINTETIZADO LIGERO (WEB AUDIO API)
// ============================================================================

class ArenaAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
  }

  unlock() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume();
    }
  }

  playBounce(strength = 1.0) {
    if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(145, now);
    osc.frequency.exponentialRampToValueAtTime(54, now + 0.1);
    gain.gain.setValueAtTime(Math.min(0.2, 0.05 + strength * 0.12), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  playRimClank() {
    if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(360, now);
    osc.frequency.exponentialRampToValueAtTime(280, now + 0.18);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  playSwish() {
    if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
    const now = this.ctx.currentTime;
    const sr = this.ctx.sampleRate;
    const len = Math.floor(sr * 0.24);
    const buf = this.ctx.createBuffer(1, len, sr);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
    }
    const noise = this.ctx.createBufferSource();
    noise.buffer = buf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(2600, now);
    filter.frequency.exponentialRampToValueAtTime(1100, now + 0.22);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
    noise.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    noise.start(now);
  }
}

// ============================================================================
// 3. TEXTURAS PROCEDURALES OPTIMIZADAS
// ============================================================================

function createHardwoodCourtTexture() {
  const w = 1024;
  const h = 1536;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  const plankW = 24;
  const plankH = 96;
  for (let x = 0; x < w; x += plankW) {
    const offset = ((x / plankW) % 2) * (plankH / 2);
    for (let y = -plankH; y < h + plankH; y += plankH) {
      const shade = Math.random();
      ctx.fillStyle = `rgb(${Math.floor(196 + shade * 24)},${Math.floor(148 + shade * 22)},${Math.floor(92 + shade * 16)})`;
      ctx.fillRect(x, y + offset, plankW - 1, plankH - 1);
      ctx.fillStyle = "rgba(95, 58, 22, 0.14)";
      ctx.fillRect(x, y + offset, 1, plankH);
      ctx.fillRect(x, y + offset, plankW, 1);
    }
  }

  const toX = (mx) => ((mx + 8) / 16) * w;
  const toY = (mz) => ((mz + 14) / 28) * h;
  const scaleX = w / 16;
  const scaleY = h / 28;

  // Perímetro exterior azul marino 76ers
  ctx.fillStyle = "#00234d";
  ctx.fillRect(0, 0, toX(-7.62), h);
  ctx.fillRect(toX(7.62), 0, w - toX(7.62), h);
  ctx.fillRect(0, 0, w, toY(-12.4));
  ctx.fillRect(0, toY(12.4), w, h - toY(12.4));

  // Pintura azul oficial Philadelphia 76ers
  ctx.fillStyle = "rgba(0, 107, 182, 0.92)";
  ctx.fillRect(toX(-2.44), toY(-12.4), 4.88 * scaleX, 5.79 * scaleY);

  // Franja roja sutil en el borde interior de la pintura
  ctx.fillStyle = "rgba(237, 23, 76, 0.9)";
  ctx.fillRect(toX(-2.44), toY(-12.4), 0.18 * scaleX, 5.79 * scaleY);
  ctx.fillRect(toX(2.26), toY(-12.4), 0.18 * scaleX, 5.79 * scaleY);

  // Círculo central rojo/azul 76ers
  ctx.beginPath();
  ctx.ellipse(toX(0), toY(0), 1.83 * scaleX, 1.83 * scaleY, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(0, 107, 182, 0.92)";
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(toX(0), toY(0), 1.32 * scaleX, 1.32 * scaleY, 0, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(237, 23, 76, 0.92)";
  ctx.fill();

  ctx.strokeStyle = "#f4f6f9";
  ctx.lineWidth = 4;
  ctx.strokeRect(toX(-7.62), toY(-12.4), 15.24 * scaleX, 24.8 * scaleY);
  ctx.beginPath();
  ctx.moveTo(toX(-7.62), toY(0));
  ctx.lineTo(toX(7.62), toY(0));
  ctx.stroke();

  ctx.strokeRect(toX(-2.44), toY(-12.4), 4.88 * scaleX, 5.79 * scaleY);
  ctx.beginPath();
  ctx.ellipse(toX(0), toY(-6.61), 1.83 * scaleX, 1.83 * scaleY, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(toX(0), toY(-10.85), 1.22 * scaleX, 1.22 * scaleY, 0, 0, Math.PI);
  ctx.stroke();

  const cornerX = 6.7;
  const dzJoin = Math.sqrt(7.24 * 7.24 - cornerX * cornerX);
  const joinZ = -10.85 + dzJoin;
  const startAngle = Math.atan2(dzJoin, cornerX);
  const endAngle = Math.PI - startAngle;

  ctx.beginPath();
  ctx.moveTo(toX(-cornerX), toY(-12.4));
  ctx.lineTo(toX(-cornerX), toY(joinZ));
  ctx.moveTo(toX(cornerX), toY(-12.4));
  ctx.lineTo(toX(cornerX), toY(joinZ));
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(toX(0), toY(-10.85), 7.24 * scaleX, 7.24 * scaleY, 0, startAngle, endAngle);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBasketballTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#d95b16";
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = "#19191c";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, 64);
  ctx.lineTo(256, 64);
  ctx.moveTo(64, 0);
  ctx.lineTo(64, 128);
  ctx.moveTo(192, 0);
  ctx.lineTo(192, 128);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 64, 46, -Math.PI / 2, Math.PI / 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(256, 64, 46, Math.PI / 2, (3 * Math.PI) / 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createJerseyTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");

  // Azul oficial Philadelphia 76ers
  ctx.fillStyle = "#006bb6";
  ctx.fillRect(0, 0, 256, 256);

  // Ribetes rojo y blanco en cuello, cintura y laterales
  ctx.fillStyle = "#ed174c";
  ctx.fillRect(0, 0, 256, 18);
  ctx.fillRect(0, 238, 256, 18);
  ctx.fillRect(0, 0, 16, 256);
  ctx.fillRect(240, 0, 16, 256);

  ctx.fillStyle = "#ffffff";
  ctx.fillRect(16, 0, 5, 256);
  ctx.fillRect(235, 0, 5, 256);

  // Texto PHILA y número 23 estilo LeBron
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 28px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("PHILA", 128, 66);

  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#ed174c";
  ctx.lineWidth = 6;
  ctx.font = "900 94px sans-serif";
  ctx.strokeText("23", 128, 152);
  ctx.fillText("23", 128, 152);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createNetTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, 128, 64);
  ctx.strokeStyle = "#f5f7fa";
  ctx.lineWidth = 3;
  for (let x = -64; x < 192; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 64, 64);
    ctx.moveTo(x + 64, 0);
    ctx.lineTo(x, 64);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(2, 1);
  return tex;
}

// ============================================================================
// 4. ESTADO DE LA ESCENA (1 SOLA CÁMARA, RENDIMIENTO 60FPS)
// ============================================================================

let scene, camera, renderer;
let courtMesh, hoopParts, player, ballMesh, targetMarkerRing;
let jumbotronCanvas, jumbotronCtx, jumbotronTex;

const tweenGroup = new TWEEN.Group();
const audio = new ArenaAudio();
const clock = new THREE.Clock();

let playerPos = new THREE.Vector3(COURT_SPOTS[0].x, 0, COURT_SPOTS[0].z);
let currentShotPts = COURT_SPOTS[0].pts;
let animState = "idle"; // "idle" | "moving" | "charging" | "in_flight"
let chargeValue = 0;
let chargeDir = 1;
let isHoldingShoot = false;
let stats = { points: 0, made: 0, attempts: 0, streak: 0 };

const ballPhys = {
  pos: new THREE.Vector3(),
  vel: new THREE.Vector3(),
  spin: new THREE.Vector3(),
  scored: false,
  guaranteedSwish: false,
  flightTime: 0,
  resetTimer: 0,
  shotPts: 2,
};

// Cámara única suave (encuadra siempre al tirador + canasta sin cambios lentos)
const camLookAt = new THREE.Vector3(0, 2.2, -9.0);
const desiredCamPos = new THREE.Vector3(7.4, 4.2, -2.2);
const desiredCamLook = new THREE.Vector3(0, 2.2, -9.0);

const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
let simTimeMs = 0;
let lastDribblePhase = 0;

const dom = {
  container: document.getElementById("canvas-container"),
  spotBtns: Array.from(document.querySelectorAll("[data-spot]")),
  meterWrap: document.getElementById("meter-wrap"),
  meterFill: document.getElementById("meter-fill"),
  meterCursor: document.getElementById("meter-cursor"),
};

// ============================================================================
// 5. CONSTRUCCIÓN LIGERA DEL PABELLÓN VACÍO, CANASTA Y JUGADOR
// ============================================================================

function buildEmptyArena() {
  // Pista principal
  courtMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 28),
    new THREE.MeshStandardMaterial({
      map: createHardwoodCourtTexture(),
      roughness: 0.28,
      metalness: 0.06,
    })
  );
  courtMesh.rotation.x = -Math.PI / 2;
  courtMesh.receiveShadow = true;
  scene.add(courtMesh);

  // Suelo perimetral del pabellón
  const floorOuter = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 80),
    new THREE.MeshLambertMaterial({ color: 0x0d121d })
  );
  floorOuter.rotation.x = -Math.PI / 2;
  floorOuter.position.y = -0.02;
  scene.add(floorOuter);

  // Aro azul/rojo 76ers en el parquet marcando la zona del tirador
  targetMarkerRing = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.52, 24),
    new THREE.MeshBasicMaterial({
      color: 0xed174c,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
    })
  );
  targetMarkerRing.rotation.x = -Math.PI / 2;
  targetMarkerRing.position.set(playerPos.x, 0.015, playerPos.z);
  scene.add(targetMarkerRing);

  // Gradas vacías del pabellón 76ers (azul marino + asientos azul royal)
  const concreteMat = new THREE.MeshLambertMaterial({ color: 0x0d1b33 });
  const seatPositions = [];
  const tiers = 7;

  for (const zSign of [-1, 1]) {
    for (let t = 0; t < tiers; t++) {
      const z = zSign * (15.5 + t * 1.45);
      const y = 0.7 + t * 0.78;
      const step = new THREE.Mesh(new THREE.BoxGeometry(28 + t * 1.5, 0.78, 1.38), concreteMat);
      step.position.set(0, y - 0.35, z);
      scene.add(step);
      for (let sx = -11.5; sx <= 11.5; sx += 1.25) {
        seatPositions.push({ x: sx, y: y + 0.25, z, rotY: zSign === -1 ? 0 : Math.PI });
      }
    }
  }

  for (const xSign of [-1, 1]) {
    for (let t = 0; t < tiers; t++) {
      const x = xSign * (10.8 + t * 1.45);
      const y = 0.7 + t * 0.78;
      const step = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.78, 30), concreteMat);
      step.position.set(x, y - 0.35, 0);
      scene.add(step);
      for (let sz = -13; sz <= 13; sz += 1.3) {
        seatPositions.push({ x, y: y + 0.25, z: sz, rotY: xSign === 1 ? -Math.PI / 2 : Math.PI / 2 });
      }
    }
  }

  const seatsInstanced = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.56, 0.56, 0.42),
    new THREE.MeshLambertMaterial({ color: 0x0b3a75 }),
    seatPositions.length
  );
  const dummy = new THREE.Object3D();
  const seatColor = new THREE.Color();
  seatPositions.forEach((sp, i) => {
    dummy.position.set(sp.x, sp.y, sp.z);
    dummy.rotation.set(0, sp.rotY, 0);
    dummy.updateMatrix();
    seatsInstanced.setMatrixAt(i, dummy.matrix);
    // Alternar asientos azul 76ers y detalles rojos discretos
    seatColor.setHex(i % 9 === 0 ? 0x7d1431 : 0x0d3d7a);
    seatsInstanced.setColorAt(i, seatColor);
  });
  seatsInstanced.instanceMatrix.needsUpdate = true;
  if (seatsInstanced.instanceColor) seatsInstanced.instanceColor.needsUpdate = true;
  scene.add(seatsInstanced);

  // Videomarcador colgante (Jumbotron) 76ers
  jumbotronCanvas = document.createElement("canvas");
  jumbotronCanvas.width = 512;
  jumbotronCanvas.height = 256;
  jumbotronCtx = jumbotronCanvas.getContext("2d");
  jumbotronTex = new THREE.CanvasTexture(jumbotronCanvas);
  jumbotronTex.colorSpace = THREE.SRGBColorSpace;
  updateJumbotron("SOLO PRACTICE");

  const jumbo = new THREE.Group();
  jumbo.position.set(0, 10.6, -6.5);
  jumbo.add(new THREE.Mesh(new THREE.BoxGeometry(5.2, 2.5, 3.2), new THREE.MeshLambertMaterial({ color: 0x00234d })));
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 2.1), new THREE.MeshBasicMaterial({ map: jumbotronTex }));
  screen.position.set(0, 0, 1.62);
  jumbo.add(screen);
  scene.add(jumbo);

  // Iluminación fija equilibrada de pabellón vacío
  scene.add(new THREE.AmbientLight(0x3a4f73, 1.1));
  scene.add(new THREE.HemisphereLight(0xd0e4ff, 0x2a1f15, 0.9));

  const mainLight = new THREE.DirectionalLight(0xfff6e6, 1.75);
  mainLight.position.set(7, 15, 5);
  mainLight.castShadow = true;
  mainLight.shadow.mapSize.set(1024, 1024);
  const d = 13;
  mainLight.shadow.camera.left = -d;
  mainLight.shadow.camera.right = d;
  mainLight.shadow.camera.top = d;
  mainLight.shadow.camera.bottom = -d;
  mainLight.shadow.camera.near = 2;
  mainLight.shadow.camera.far = 36;
  mainLight.shadow.bias = -0.0005;
  scene.add(mainLight);

  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xe6f2ff,
    transparent: true,
    opacity: 0.038,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (const cx of [-3.6, 0, 3.6]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(3.8, 13.5, 14, 1, true), coneMat);
    cone.position.set(cx, 7.2, cx === 0 ? -10.4 : -5.5);
    scene.add(cone);
  }
}

function updateJumbotron(statusText) {
  const ctx = jumbotronCtx;
  ctx.fillStyle = "#061630";
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = "#006bb6";
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 240);
  ctx.fillStyle = "#ed174c";
  ctx.fillRect(14, 14, 484, 54);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 26px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText("76ERS ARENA · " + statusText, 256, 50);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 84px sans-serif";
  ctx.fillText(`${stats.points} PTS`, 175, 165);
  ctx.fillStyle = "#69f0ae";
  ctx.font = "800 34px sans-serif";
  ctx.fillText(`RACHA: ${stats.streak}`, 395, 140);
  ctx.fillStyle = "#b8cbe3";
  ctx.font = "700 26px sans-serif";
  ctx.fillText(`${stats.made} / ${stats.attempts}`, 395, 186);
  jumbotronTex.needsUpdate = true;
}

function buildHoopAssembly() {
  const group = new THREE.Group();
  const padMat = new THREE.MeshLambertMaterial({ color: 0x002b5c });
  const redPadMat = new THREE.MeshLambertMaterial({ color: 0xed174c });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x263245, roughness: 0.4, metalness: 0.7 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xff4500, roughness: 0.3, metalness: 0.4 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.3, 2.2), padMat);
  base.position.set(0, 0.65, -13.15);
  base.castShadow = true;
  group.add(base);

  const baseStripe = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.18, 2.22), redPadMat);
  baseStripe.position.set(0, 1.05, -13.15);
  group.add(baseStripe);

  const mast = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.1, 0.42), padMat);
  mast.position.set(0, 2.2, -12.4);
  mast.rotation.x = 0.2;
  group.add(mast);

  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 1.25), steelMat);
  arm.position.set(0, 3.45, -11.75);
  group.add(arm);

  // Tablero de cristal transparente LIGERO (sin transmission extra pass!)
  const boardW = 1.83;
  const boardH = 1.07;
  const boardY = 3.43;

  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(boardW, boardH, 0.04),
    new THREE.MeshStandardMaterial({
      color: 0xdff2ff,
      transparent: true,
      opacity: 0.28,
      roughness: 0.15,
      metalness: 0.15,
    })
  );
  glass.position.set(0, boardY, BACKBOARD_Z);
  group.add(glass);

  const ledMat = new THREE.MeshStandardMaterial({
    color: 0xf4f6f9,
    emissive: 0x00e676,
    emissiveIntensity: 0.0,
  });
  const bt = 0.055;
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(boardW + 0.06, bt, 0.06), ledMat);
  topBar.position.set(0, boardY + boardH / 2, BACKBOARD_Z);
  const botBar = new THREE.Mesh(new THREE.BoxGeometry(boardW + 0.06, bt, 0.06), ledMat);
  botBar.position.set(0, boardY - boardH / 2, BACKBOARD_Z);
  const leftBar = new THREE.Mesh(new THREE.BoxGeometry(bt, boardH, 0.06), ledMat);
  leftBar.position.set(-boardW / 2, boardY, BACKBOARD_Z);
  const rightBar = new THREE.Mesh(new THREE.BoxGeometry(bt, boardH, 0.06), ledMat);
  rightBar.position.set(boardW / 2, boardY, BACKBOARD_Z);
  group.add(topBar, botBar, leftBar, rightBar);

  // Cuadrado blanco y reloj 24s
  const sqMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const sqY = 3.28;
  const sqZ = BACKBOARD_Z + 0.025;
  const sqT = new THREE.Mesh(new THREE.BoxGeometry(0.61, 0.035, 0.01), sqMat);
  sqT.position.set(0, sqY + 0.23, sqZ);
  const sqB = new THREE.Mesh(new THREE.BoxGeometry(0.61, 0.035, 0.01), sqMat);
  sqB.position.set(0, sqY - 0.23, sqZ);
  const sqL = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.46, 0.01), sqMat);
  sqL.position.set(-0.305, sqY, sqZ);
  const sqR = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.46, 0.01), sqMat);
  sqR.position.set(0.305, sqY, sqZ);
  group.add(sqT, sqB, sqL, sqR);

  const scCanvas = document.createElement("canvas");
  scCanvas.width = 128;
  scCanvas.height = 64;
  const scCtx = scCanvas.getContext("2d");
  scCtx.fillStyle = "#100808";
  scCtx.fillRect(0, 0, 128, 64);
  scCtx.fillStyle = "#ff2a2a";
  scCtx.font = "900 46px monospace";
  scCtx.textAlign = "center";
  scCtx.textBaseline = "middle";
  scCtx.fillText("24", 64, 35);
  const clockBox = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.42, 0.22), steelMat);
  clockBox.position.set(0, boardY + boardH / 2 + 0.34, BACKBOARD_Z - 0.06);
  const clockFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.32),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(scCanvas) })
  );
  clockFace.position.set(0, boardY + boardH / 2 + 0.34, BACKBOARD_Z + 0.055);
  group.add(clockBox, clockFace);

  // Aro y red
  const rimBracket = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.16), rimMat);
  rimBracket.position.set(0, RIM_POS.y, BACKBOARD_Z + 0.09);
  const rimMesh = new THREE.Mesh(new THREE.TorusGeometry(RIM_RADIUS, 0.018, 10, 24), rimMat);
  rimMesh.rotation.x = Math.PI / 2;
  rimMesh.position.copy(RIM_POS);
  group.add(rimBracket, rimMesh);

  const netMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(RIM_RADIUS * 0.96, RIM_RADIUS * 0.56, 0.46, 14, 3, true),
    new THREE.MeshBasicMaterial({
      map: createNetTexture(),
      transparent: true,
      alphaTest: 0.05,
      side: THREE.DoubleSide,
    })
  );
  netMesh.position.set(RIM_POS.x, RIM_POS.y - 0.24, RIM_POS.z);
  group.add(netMesh);

  scene.add(group);
  return { group, ledMat, netMesh };
}

function buildNBAPlayer() {
  const root = new THREE.Group();
  root.position.copy(playerPos);

  // Estilo LeBron James con uniforme Philadelphia 76ers + barba completa
  const skinMat = new THREE.MeshLambertMaterial({ color: 0x6f4222 });
  const jerseyMat = new THREE.MeshLambertMaterial({ map: createJerseyTexture() });
  const shortsMat = new THREE.MeshLambertMaterial({ color: 0x006bb6 });
  const redAccentMat = new THREE.MeshLambertMaterial({ color: 0xed174c });
  const whiteMat = new THREE.MeshLambertMaterial({ color: 0xf4f6f9 });
  const hairMat = new THREE.MeshLambertMaterial({ color: 0x141212 });
  const beardMat = new THREE.MeshLambertMaterial({ color: 0x171414 });

  const hips = new THREE.Group();
  hips.position.y = 1.06;
  root.add(hips);

  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.25, 0.28), shortsMat);
  pelvis.castShadow = true;
  hips.add(pelvis);

  const torso = new THREE.Group();
  torso.position.y = 0.13;
  hips.add(torso);

  // Torso atlético y ancho estilo LeBron
  const chest = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.65, 0.3), jerseyMat);
  chest.position.y = 0.325;
  chest.castShadow = true;
  torso.add(chest);

  const headGroup = new THREE.Group();
  headGroup.position.y = 0.71;
  torso.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.085, 0.12, 10), skinMat);
  neck.position.y = 0.02;
  headGroup.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.148, 16, 14), skinMat);
  head.position.y = 0.165;
  head.castShadow = true;
  headGroup.add(head);

  // Pelo corto / fade estilo LeBron
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(0.151, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.44),
    hairMat
  );
  hair.position.y = 0.178;
  headGroup.add(hair);

  // Cinta deportiva clásica de LeBron (blanca con ribete rojo 76ers)
  const headband = new THREE.Mesh(new THREE.CylinderGeometry(0.154, 0.154, 0.042, 16, 1, true), whiteMat);
  headband.position.y = 0.22;
  const bandStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.012, 16, 1, true), redAccentMat);
  bandStripe.position.y = 0.22;
  headGroup.add(headband, bandStripe);

  // Barba completa característica de LeBron James (mentón, mandíbula, patillas y bigote)
  const jawBeard = new THREE.Mesh(
    new THREE.SphereGeometry(0.146, 14, 10, -Math.PI * 0.08, Math.PI * 1.16, Math.PI * 0.56, Math.PI * 0.42),
    beardMat
  );
  jawBeard.rotation.y = Math.PI * 0.0;
  jawBeard.position.set(0, 0.155, 0.022);
  headGroup.add(jawBeard);

  const chinBeard = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.095, 0.13), beardMat);
  chinBeard.position.set(0, 0.068, 0.082);
  headGroup.add(chinBeard);

  const mustache = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.028, 0.045), beardMat);
  mustache.position.set(0, 0.125, 0.138);
  headGroup.add(mustache);

  // Patillas laterales conectando pelo y barba
  for (const sx of [-1, 1]) {
    const sideburn = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.12, 0.075), beardMat);
    sideburn.position.set(sx * 0.135, 0.14, 0.045);
    headGroup.add(sideburn);
  }

  // Ojos y cejas para definición facial
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 6), eyeMat);
    eye.position.set(sx * 0.048, 0.175, 0.138);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.012, 0.02), hairMat);
    brow.position.set(sx * 0.048, 0.198, 0.138);
    headGroup.add(eye, brow);
  }

  function createArm(side) {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.34, 0.58, 0);
    torso.add(shoulder);

    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.27, 4, 8), skinMat);
    upperArm.position.y = -0.17;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const elbow = new THREE.Group();
    elbow.position.y = -0.35;
    shoulder.add(elbow);

    // Manga de compresión blanca/roja estilo LeBron en brazo de tiro
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.25, 4, 8), side === 1 ? whiteMat : skinMat);
    forearm.position.y = -0.15;
    forearm.castShadow = true;
    elbow.add(forearm);

    const wrist = new THREE.Group();
    wrist.position.y = -0.32;
    elbow.add(wrist);

    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.13, 0.065), skinMat);
    hand.position.y = -0.05;
    wrist.add(hand);

    const ballAnchor = new THREE.Object3D();
    ballAnchor.position.set(0, -0.16, 0.05);
    wrist.add(ballAnchor);

    return { shoulder, elbow, wrist, ballAnchor };
  }

  const rightArm = createArm(1);
  const leftArm = createArm(-1);

  function createLeg(side) {
    const hip = new THREE.Group();
    hip.position.set(side * 0.14, -0.08, 0);
    hips.add(hip);

    const shortLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.105, 0.35, 10), shortsMat);
    shortLeg.position.y = -0.17;
    shortLeg.castShadow = true;
    hip.add(shortLeg);

    // Franja lateral roja del pantalón 76ers
    const sideStripe = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.34, 0.07), redAccentMat);
    sideStripe.position.set(side * 0.11, -0.17, 0);
    hip.add(sideStripe);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.08, 0.16, 4, 8), skinMat);
    thigh.position.y = -0.38;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.y = -0.49;
    hip.add(knee);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.065, 0.35, 4, 8), skinMat);
    shin.position.y = -0.21;
    shin.castShadow = true;
    knee.add(shin);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.28), whiteMat);
    shoe.position.set(0, -0.46, 0.05);
    shoe.castShadow = true;
    const shoeTrim = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.032, 0.29), redAccentMat);
    shoeTrim.position.set(0, -0.5, 0.05);
    knee.add(shoe, shoeTrim);

    return { hip, knee };
  }

  const rightLeg = createLeg(1);
  const leftLeg = createLeg(-1);

  scene.add(root);

  ballMesh = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_RADIUS, 18, 14),
    new THREE.MeshStandardMaterial({
      map: createBasketballTexture(),
      roughness: 0.55,
    })
  );
  ballMesh.castShadow = true;
  scene.add(ballMesh);

  return { root, hips, torso, rightArm, leftArm, rightLeg, leftLeg };
}

function orientPlayerToRim() {
  const dx = RIM_POS.x - player.root.position.x;
  const dz = RIM_POS.z - player.root.position.z;
  player.root.rotation.y = Math.atan2(dx, dz);
}

// ============================================================================
// 6. MECÁNICA DE TIRO ÁGIL Y FÍSICA DEL BALÓN
// ============================================================================

const POSE_READY = {
  hipsY: 1.02,
  torsoPitch: 0.08,
  rShoulderX: -0.35,
  rShoulderZ: 0.14,
  rElbowX: -0.95,
  rWristX: 0.1,
  lShoulderX: -0.25,
  lShoulderZ: -0.18,
  lElbowX: -0.7,
  legHipX: -0.14,
  legKneeX: 0.24,
};

const POSE_CROUCH = {
  hipsY: 0.8,
  torsoPitch: 0.22,
  rShoulderX: -1.1,
  rShoulderZ: -0.05,
  rElbowX: -1.5,
  rWristX: -0.4,
  lShoulderX: -1.0,
  lShoulderZ: 0.24,
  lElbowX: -1.3,
  legHipX: -0.62,
  legKneeX: 1.1,
};

const POSE_RELEASE = {
  hipsY: 1.68,
  torsoPitch: -0.05,
  rShoulderX: -2.42,
  rShoulderZ: -0.04,
  rElbowX: -0.18,
  rWristX: 0.88,
  lShoulderX: -1.98,
  lShoulderZ: 0.2,
  lElbowX: -0.45,
  legHipX: 0.1,
  legKneeX: 0.05,
};

let currentPose = { ...POSE_READY };

function applyPlayerPose(p) {
  player.hips.position.y = p.hipsY;
  player.torso.rotation.x = p.torsoPitch;
  player.rightArm.shoulder.rotation.set(p.rShoulderX, 0, p.rShoulderZ);
  player.rightArm.elbow.rotation.x = p.rElbowX;
  player.rightArm.wrist.rotation.x = p.rWristX;
  player.leftArm.shoulder.rotation.set(p.lShoulderX, 0, p.lShoulderZ);
  player.leftArm.elbow.rotation.x = p.lElbowX;
  player.rightLeg.hip.rotation.x = p.legHipX;
  player.rightLeg.knee.rotation.x = p.legKneeX;
  player.leftLeg.hip.rotation.x = p.legHipX;
  player.leftLeg.knee.rotation.x = p.legKneeX;
}

function attachBallToHand() {
  player.root.updateMatrixWorld(true);
  player.rightArm.ballAnchor.getWorldPosition(ballMesh.position);
}

let activePoseTween = null;

function lerpPose(a, b, t) {
  return {
    hipsY: THREE.MathUtils.lerp(a.hipsY, b.hipsY, t),
    torsoPitch: THREE.MathUtils.lerp(a.torsoPitch, b.torsoPitch, t),
    rShoulderX: THREE.MathUtils.lerp(a.rShoulderX, b.rShoulderX, t),
    rShoulderZ: THREE.MathUtils.lerp(a.rShoulderZ, b.rShoulderZ, t),
    rElbowX: THREE.MathUtils.lerp(a.rElbowX, b.rElbowX, t),
    rWristX: THREE.MathUtils.lerp(a.rWristX, b.rWristX, t),
    lShoulderX: THREE.MathUtils.lerp(a.lShoulderX, b.lShoulderX, t),
    lShoulderZ: THREE.MathUtils.lerp(a.lShoulderZ, b.lShoulderZ, t),
    lElbowX: THREE.MathUtils.lerp(a.lElbowX, b.lElbowX, t),
    legHipX: THREE.MathUtils.lerp(a.legHipX, b.legHipX, t),
    legKneeX: THREE.MathUtils.lerp(a.legKneeX, b.legKneeX, t),
  };
}

// Empieza a cargar la barra instantáneamente (0 ms de delay)
function startChargingShot() {
  if (animState !== "idle") return;
  audio.unlock();
  if (activePoseTween) activePoseTween.stop();
  animState = "charging";
  isHoldingShoot = true;
  chargeValue = 0.04;
  chargeDir = 1;
  dom.meterWrap.className = "meter-wrap";
  updateMeterUI();
}

// Al soltar Espacio: liberación INMEDIATA del balón + salto vertical sincronizado (0 ms de delay)
function releaseChargedShot() {
  if (animState !== "charging") return;
  isHoldingShoot = false;
  const timingVal = chargeValue;

  const isGreen = timingVal >= GREEN_MIN && timingVal <= GREEN_MAX;
  const isClose = !isGreen && Math.abs(timingVal - GREEN_CENTER) <= 0.13;
  dom.meterWrap.className = isGreen
    ? "meter-wrap perfect"
    : isClose
    ? "meter-wrap close"
    : "meter-wrap miss";

  // Llevar instantáneamente el brazo hacia el punto de suelta y lanzar el balón en este mismo frame
  currentPose = lerpPose(currentPose, POSE_RELEASE, 0.65);
  applyPlayerPose(currentPose);
  launchBall(timingVal, isGreen);

  // Completar la extensión del salto y el aterrizaje fluido mientras el balón ya vuela
  const stJump = { ...currentPose };
  const twPeak = new TWEEN.Tween(stJump, tweenGroup)
    .to(POSE_RELEASE, 90)
    .easing(TWEEN.Easing.Quadratic.Out)
    .onUpdate(() => {
      currentPose = { ...stJump };
      applyPlayerPose(currentPose);
    });

  const stLand = { ...POSE_RELEASE };
  const twLand = new TWEEN.Tween(stLand, tweenGroup)
    .to({ ...POSE_READY, rShoulderX: -2.0, rElbowX: -0.25, rWristX: 0.8 }, 230)
    .delay(60)
    .easing(TWEEN.Easing.Quadratic.InOut)
    .onUpdate(() => {
      currentPose = { ...stLand };
      applyPlayerPose(currentPose);
    });

  const stRelax = { ...POSE_READY, rShoulderX: -2.0, rElbowX: -0.25, rWristX: 0.8 };
  const twRelax = new TWEEN.Tween(stRelax, tweenGroup)
    .to(POSE_READY, 180)
    .delay(110)
    .easing(TWEEN.Easing.Cubic.Out)
    .onUpdate(() => {
      currentPose = { ...stRelax };
      applyPlayerPose(currentPose);
    });

  twPeak.chain(twLand);
  twLand.chain(twRelax);
  activePoseTween = twPeak;
  twPeak.start(simTimeMs);
}

function updateMeterUI() {
  const pct = `${(chargeValue * 100).toFixed(1)}%`;
  dom.meterFill.style.width = pct;
  dom.meterCursor.style.left = pct;
  if (animState === "charging") {
    const insideGreen = chargeValue >= GREEN_MIN && chargeValue <= GREEN_MAX;
    dom.meterWrap.classList.toggle("in-green", insideGreen);
  }
}

function launchBall(timingVal, isGreen) {
  animState = "in_flight";
  attachBallToHand();
  ballPhys.pos.copy(ballMesh.position);
  ballPhys.scored = false;
  ballPhys.guaranteedSwish = isGreen;
  ballPhys.flightTime = 0;
  ballPhys.resetTimer = 0;
  ballPhys.shotPts = currentShotPts;
  stats.attempts += 1;

  const shotDirXZ = new THREE.Vector3(RIM_POS.x - ballPhys.pos.x, 0, RIM_POS.z - ballPhys.pos.z);
  const horizDist = shotDirXZ.length();
  shotDirXZ.normalize();
  const perpXZ = new THREE.Vector3(-shotDirXZ.z, 0, shotDirXZ.x);

  const err = timingVal - GREEN_CENTER;
  const absErr = Math.abs(err);
  const target = RIM_POS.clone();

  if (isGreen) {
    // Soltar dentro de la zona verde = SWISH 100% garantizado desde cualquier punto de la pista
  } else if (absErr <= 0.13) {
    // Muy cerca del verde -> toca aro/tablero con posibilidad de entrar
    target.addScaledVector(shotDirXZ, Math.sign(err) * 0.155);
    target.addScaledVector(perpXZ, (Math.random() - 0.5) * 0.06);
  } else {
    // Fuera de zona -> rebota fuera en aro o tablero
    target.addScaledVector(shotDirXZ, Math.sign(err) * (0.28 + Math.min(absErr, 0.35) * 0.42));
    target.addScaledVector(perpXZ, (Math.random() - 0.5) * 0.14);
  }

  // Arco alto NBA (>= 50° de ángulo de entrada desde cualquier distancia de la pista)
  const flightT = 0.88 + horizDist * 0.066;
  ballPhys.vel.set(
    (target.x - ballPhys.pos.x) / flightT,
    (target.y - ballPhys.pos.y + 0.5 * GRAVITY * flightT * flightT) / flightT,
    (target.z - ballPhys.pos.z) / flightT
  );
  ballPhys.spin.copy(perpXZ).multiplyScalar(-14.0);
}

function triggerNetSwish() {
  const st = { sx: 1, sy: 1, rotZ: 0 };
  new TWEEN.Tween(st, tweenGroup)
    .to({ sx: 1.28, sy: 0.78, rotZ: 0.12 }, 100)
    .easing(TWEEN.Easing.Quadratic.Out)
    .onUpdate(() => {
      hoopParts.netMesh.scale.set(st.sx, st.sy, st.sx);
      hoopParts.netMesh.rotation.z = st.rotZ;
    })
    .chain(
      new TWEEN.Tween(st, tweenGroup)
        .to({ sx: 1.0, sy: 1.0, rotZ: 0 }, 420)
        .easing(TWEEN.Easing.Elastic.Out)
        .onUpdate(() => {
          hoopParts.netMesh.scale.set(st.sx, st.sy, st.sx);
          hoopParts.netMesh.rotation.z = st.rotZ;
        })
    )
    .start(simTimeMs);

  const led = { v: 2.8 };
  hoopParts.ledMat.emissive.setHex(ballPhys.shotPts === 3 ? 0xfdb927 : 0x00e676);
  new TWEEN.Tween(led, tweenGroup)
    .to({ v: 0 }, 550)
    .easing(TWEEN.Easing.Cubic.Out)
    .onUpdate(() => {
      hoopParts.ledMat.emissiveIntensity = led.v;
    })
    .start(simTimeMs);
}

function updateBallInFlight(dt) {
  const prevY = ballPhys.pos.y;
  ballPhys.flightTime += dt;
  ballPhys.vel.y -= GRAVITY * dt;
  ballPhys.pos.addScaledVector(ballPhys.vel, dt);

  ballMesh.rotation.x += ballPhys.spin.x * dt;
  ballMesh.rotation.z += ballPhys.spin.z * dt;

  // Colisión con tablero y aro (si el tiro es verde garantizado, entra limpio sin engancharse en el hierro)
  if (!ballPhys.guaranteedSwish) {
    if (
      ballPhys.pos.z - BALL_RADIUS <= BACKBOARD_Z + 0.02 &&
      ballPhys.pos.z >= BACKBOARD_Z - 0.18 &&
      Math.abs(ballPhys.pos.x) <= 0.96 &&
      ballPhys.pos.y >= 2.86 &&
      ballPhys.pos.y <= 4.02 &&
      ballPhys.vel.z < 0
    ) {
      ballPhys.pos.z = BACKBOARD_Z + 0.02 + BALL_RADIUS;
      ballPhys.vel.z = -ballPhys.vel.z * 0.62;
      ballPhys.vel.x *= 0.85;
    }

    if (Math.abs(ballPhys.pos.y - RIM_POS.y) < BALL_RADIUS + 0.08) {
      const dx = ballPhys.pos.x - RIM_POS.x;
      const dz = ballPhys.pos.z - RIM_POS.z;
      const rDist = Math.hypot(dx, dz);
      if (rDist > 0.001) {
        const cx = RIM_POS.x + (dx / rDist) * RIM_RADIUS;
        const cz = RIM_POS.z + (dz / rDist) * RIM_RADIUS;
        const nx = ballPhys.pos.x - cx;
        const ny = ballPhys.pos.y - RIM_POS.y;
        const nz = ballPhys.pos.z - cz;
        const dRing = Math.hypot(nx, ny, nz);
        const minSep = BALL_RADIUS + 0.02;
        if (dRing < minSep && dRing > 0.0001) {
          const inv = 1 / dRing;
          const unx = nx * inv;
          const uny = ny * inv;
          const unz = nz * inv;
          ballPhys.pos.set(cx + unx * minSep, RIM_POS.y + uny * minSep, cz + unz * minSep);
          const vn = ballPhys.vel.x * unx + ballPhys.vel.y * uny + ballPhys.vel.z * unz;
          if (vn < 0) {
            ballPhys.vel.x -= 1.66 * vn * unx;
            ballPhys.vel.y -= 1.66 * vn * uny;
            ballPhys.vel.z -= 1.66 * vn * unz;
            audio.playRimClank();
          }
        }
      }
    }
  }

  // Canasta
  if (!ballPhys.scored && prevY >= RIM_POS.y - 0.04 && ballPhys.pos.y < RIM_POS.y - 0.04) {
    if (Math.hypot(ballPhys.pos.x - RIM_POS.x, ballPhys.pos.z - RIM_POS.z) < RIM_RADIUS - 0.01) {
      ballPhys.scored = true;
      ballPhys.vel.x *= 0.25;
      ballPhys.vel.z *= 0.25;
      ballPhys.vel.y *= 0.72;
      stats.made += 1;
      stats.points += ballPhys.shotPts;
      stats.streak += 1;
      triggerNetSwish();
      audio.playSwish();
      updateJumbotron(`+${ballPhys.shotPts} PTS · SWISH!`);
    }
  }

  // Bote en el parquet
  if (ballPhys.pos.y <= BALL_RADIUS) {
    ballPhys.pos.y = BALL_RADIUS;
    if (Math.abs(ballPhys.vel.y) > 0.9) {
      audio.playBounce(Math.min(1, Math.abs(ballPhys.vel.y) / 8));
      ballPhys.vel.y = -ballPhys.vel.y * 0.7;
      ballPhys.vel.x *= 0.84;
      ballPhys.vel.z *= 0.84;
    } else {
      ballPhys.vel.y = 0;
    }

    if (ballPhys.resetTimer === 0) {
      if (!ballPhys.scored) {
        stats.streak = 0;
        updateJumbotron("REBOUND");
      }
      ballPhys.resetTimer = 0.65;
    }
  }

  ballMesh.position.copy(ballPhys.pos);

  if (ballPhys.resetTimer > 0) {
    ballPhys.resetTimer -= dt;
    if (ballPhys.resetTimer <= 0) {
      animState = "idle";
      chargeValue = 0;
      dom.meterWrap.className = "meter-wrap";
      updateMeterUI();
    }
  } else if (ballPhys.flightTime > 4.0) {
    animState = "idle";
    chargeValue = 0;
    dom.meterWrap.className = "meter-wrap";
    updateMeterUI();
  }
}

// ============================================================================
// 7. MOVIMIENTO DE POSICIÓN, LUCES RÁPIDAS Y CONTROLES
// ============================================================================

function movePlayerTo(x, z, spotIndex = -1) {
  if (animState === "charging" || animState === "in_flight") return;

  const clampedX = THREE.MathUtils.clamp(x, -7.1, 7.1);
  const clampedZ = THREE.MathUtils.clamp(z, -10.4, 2.2);
  const distToRim = Math.hypot(clampedX - RIM_POS.x, clampedZ - RIM_POS.z);
  if (distToRim < 2.0) return;

  const isThree = distToRim >= 7.24 || (Math.abs(clampedX) >= 6.7 && clampedZ <= -7.9);
  currentShotPts = isThree ? 3 : 2;

  dom.spotBtns.forEach((btn, idx) => {
    btn.classList.toggle("active", idx === spotIndex);
  });

  animState = "moving";
  const st = { x: player.root.position.x, z: player.root.position.z };
  new TWEEN.Tween(st, tweenGroup)
    .to({ x: clampedX, z: clampedZ }, 240)
    .easing(TWEEN.Easing.Cubic.Out)
    .onUpdate(() => {
      player.root.position.set(st.x, 0, st.z);
      playerPos.set(st.x, 0, st.z);
      targetMarkerRing.position.set(st.x, 0.015, st.z);
      orientPlayerToRim();
    })
    .onComplete(() => {
      animState = "idle";
    })
    .start(simTimeMs);
}

function initInputs() {
  dom.spotBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.spot);
      const sp = COURT_SPOTS[idx];
      movePlayerTo(sp.x, sp.z, idx);
    });
  });

  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      if (!e.repeat) startChargingShot();
      return;
    }
    if (e.repeat) return;
    const key = e.key.toLowerCase();

    if (key >= "1" && key <= "5") {
      const idx = Number(key) - 1;
      const sp = COURT_SPOTS[idx];
      movePlayerTo(sp.x, sp.z, idx);
    } else if (key === "m") {
      audio.unlock();
      audio.enabled = !audio.enabled;
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "Space" && isHoldingShoot && animState === "charging") {
      releaseChargedShot();
    }
  });

  // Clic en el parquet para mover al tirador
  renderer.domElement.addEventListener("pointerdown", (e) => {
    const rect = renderer.domElement.getBoundingClientRect();
    pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointerNDC, camera);
    const hits = raycaster.intersectObject(courtMesh, false);
    if (hits.length > 0) {
      movePlayerTo(hits[0].point.x, hits[0].point.z, -1);
    }
  });
}

// ============================================================================
// 8. INICIALIZACIÓN Y BUCLE PRINCIPAL (60 FPS)
// ============================================================================

function init() {
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070a12);
  scene.fog = new THREE.FogExp2(0x070a12, 0.02);

  camera = new THREE.PerspectiveCamera(48, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.copy(desiredCamPos);
  camera.lookAt(camLookAt);

  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  dom.container.appendChild(renderer.domElement);

  buildEmptyArena();
  hoopParts = buildHoopAssembly();
  player = buildNBAPlayer();
  applyPlayerPose(POSE_READY);
  orientPlayerToRim();

  initInputs();
  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
}

function animate() {
  requestAnimationFrame(animate);

  const dt = Math.min(clock.getDelta(), 0.05);
  simTimeMs += dt * 1000;

  tweenGroup.update(simTimeMs);

  if (animState === "idle" || animState === "moving") {
    const cycle = (simTimeMs * 0.004) % 1;
    const bounceH = 1 - 4 * (cycle - 0.5) * (cycle - 0.5);

    if (lastDribblePhase > 0.5 && cycle <= 0.5 && animState === "idle") {
      audio.playBounce(0.32);
    }
    lastDribblePhase = cycle;

    const dribblePose = {
      ...POSE_READY,
      hipsY: POSE_READY.hipsY - (1 - bounceH) * 0.04,
      rElbowX: -0.75 - bounceH * 0.55,
      rShoulderX: -0.35 - bounceH * 0.12,
    };
    currentPose = dribblePose;
    applyPlayerPose(dribblePose);

    const fx = Math.sin(player.root.rotation.y);
    const fz = Math.cos(player.root.rotation.y);
    ballMesh.position.set(
      player.root.position.x + fx * 0.38 + fz * 0.32,
      BALL_RADIUS + bounceH * 0.92,
      player.root.position.z + fz * 0.38 - fx * 0.32
    );
    ballMesh.rotation.x += dt * 3.5;
  } else if (animState === "charging") {
    // Barra de timing fluida y pose sincronizada directamente con la carga (0 delay)
    chargeValue += chargeDir * dt * 1.35;
    if (chargeValue >= 1.0) {
      chargeValue = 1.0;
      chargeDir = -1;
    } else if (chargeValue <= 0.04) {
      chargeValue = 0.04;
      chargeDir = 1;
    }
    updateMeterUI();

    // Primera mitad de la carga flexiona rodillas; segunda mitad eleva al punto de tiro
    if (chargeValue <= 0.45) {
      currentPose = lerpPose(POSE_READY, POSE_CROUCH, chargeValue / 0.45);
    } else {
      const riseT = Math.min(1, (chargeValue - 0.45) / 0.55) * 0.55;
      currentPose = lerpPose(POSE_CROUCH, POSE_RELEASE, riseT);
    }
    applyPlayerPose(currentPose);
    attachBallToHand();
  } else if (animState === "in_flight") {
    updateBallInFlight(dt);
  }

  // Cámara única fluida que sigue suavemente la zona de tiro y el balón en vuelo
  const midX = (playerPos.x + RIM_POS.x) * 0.5;
  const midZ = (playerPos.z + RIM_POS.z) * 0.5;
  desiredCamPos.set(midX + 6.8, 4.1, midZ + 5.8);
  desiredCamLook.set(midX * 0.45, 2.2, midZ - 0.4);
  if (animState === "in_flight") {
    desiredCamLook.lerp(ballPhys.pos, 0.22);
  }

  const camAlpha = Math.min(1, dt * 9.0);
  camera.position.lerp(desiredCamPos, camAlpha);
  camLookAt.lerp(desiredCamLook, camAlpha);
  camera.lookAt(camLookAt);

  renderer.render(scene, camera);
}

init();
animate();
