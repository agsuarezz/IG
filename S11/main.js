import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import * as TWEEN from "@tweenjs/tween.js";

// ============================================================================
// 1. DEFINICIONES DEL CUBO DE RUBIK (ESQUEMA WCA: AMARILLO ARRIBA, BLANCO ABAJO)
// ============================================================================

const FACE_COLORS = {
  U: 0xffd500, // Amarillo (+Y)
  D: 0xf4f6f8, // Blanco (-Y)
  R: 0xc41e3a, // Rojo (+X)
  L: 0xff5800, // Naranja (-X)
  F: 0x0051ba, // Azul (+Z)
  B: 0x009e60, // Verde (-Z)
};

// Regla de la mano derecha en Three.js: giro horario mirando desde fuera de la cara
const MOVE_DEFS = {
  U: { axis: "y", layer: 1, dir: -1, hand: "right" },
  D: { axis: "y", layer: -1, dir: 1, hand: "left" },
  R: { axis: "x", layer: 1, dir: -1, hand: "right" },
  L: { axis: "x", layer: -1, dir: 1, hand: "left" },
  F: { axis: "z", layer: 1, dir: -1, hand: "right" },
  B: { axis: "z", layer: -1, dir: 1, hand: "left" },
};

const Y_ROT_MAPS = [
  { F: "F", R: "R", B: "B", L: "L", U: "U", D: "D" },
  { F: "R", R: "B", B: "L", L: "F", U: "U", D: "D" },
  { F: "B", R: "L", B: "F", L: "R", U: "U", D: "D" },
  { F: "L", R: "F", B: "R", L: "B", U: "U", D: "D" },
];

function parseMove(token) {
  const face = token[0];
  const prime = token.endsWith("'");
  const def = MOVE_DEFS[face];
  return {
    token,
    face,
    prime,
    axis: def.axis,
    layer: def.layer,
    dir: prime ? -def.dir : def.dir,
    hand: def.hand,
  };
}

function invertToken(token) {
  return token.endsWith("'") ? token[0] : `${token[0]}'`;
}

function expandAlg(str) {
  if (!str) return [];
  const out = [];
  for (const raw of str.trim().split(/\s+/)) {
    if (!raw) continue;
    const face = raw[0];
    if (raw.endsWith("2")) {
      out.push(face, face);
    } else if (raw.endsWith("'")) {
      out.push(`${face}'`);
    } else {
      out.push(face);
    }
  }
  return out;
}

function rotateAlg(str, k) {
  const map = Y_ROT_MAPS[((k % 4) + 4) % 4];
  return expandAlg(str).map((tok) => {
    const mapped = map[tok[0]];
    return tok.endsWith("'") ? `${mapped}'` : mapped;
  });
}

function invertAlg(tokens) {
  const res = [];
  for (let i = tokens.length - 1; i >= 0; i--) {
    res.push(invertToken(tokens[i]));
  }
  return res;
}

// ============================================================================
// 2. ESTADO DISCRETO EXACTO DEL CUBO (VIRTUALCUBE) PARA LOS 3 SOLVERS
// ============================================================================

class VirtualCube {
  constructor(cubies = null) {
    if (cubies) {
      this.cubies = cubies.map((c) => ({
        hx: c.hx,
        hy: c.hy,
        hz: c.hz,
        x: c.x,
        y: c.y,
        z: c.z,
        c: { ...c.c },
      }));
    } else {
      this.cubies = [];
      for (let x = -1; x <= 1; x++) {
        for (let y = -1; y <= 1; y++) {
          for (let z = -1; z <= 1; z++) {
            this.cubies.push({
              hx: x,
              hy: y,
              hz: z,
              x,
              y,
              z,
              c: {
                px: x === 1 ? "R" : null,
                nx: x === -1 ? "L" : null,
                py: y === 1 ? "U" : null,
                ny: y === -1 ? "D" : null,
                pz: z === 1 ? "F" : null,
                nz: z === -1 ? "B" : null,
              },
            });
          }
        }
      }
    }
  }

  clone() {
    return new VirtualCube(this.cubies);
  }

  applyMove(token) {
    const m = parseMove(token);
    for (const cubie of this.cubies) {
      if (cubie[m.axis] !== m.layer) continue;
      const { x, y, z, c } = cubie;
      const nc = { ...c };

      if (m.axis === "x") {
        if (m.dir === 1) {
          cubie.y = -z;
          cubie.z = y;
          nc.pz = c.py;
          nc.ny = c.pz;
          nc.nz = c.ny;
          nc.py = c.nz;
        } else {
          cubie.y = z;
          cubie.z = -y;
          nc.py = c.pz;
          nc.pz = c.ny;
          nc.ny = c.nz;
          nc.nz = c.py;
        }
      } else if (m.axis === "y") {
        if (m.dir === 1) {
          cubie.x = z;
          cubie.z = -x;
          nc.px = c.pz;
          nc.nz = c.px;
          nc.nx = c.nz;
          nc.pz = c.nx;
        } else {
          cubie.x = -z;
          cubie.z = x;
          nc.pz = c.px;
          nc.px = c.nz;
          nc.nz = c.nx;
          nc.nx = c.pz;
        }
      } else if (m.axis === "z") {
        if (m.dir === 1) {
          cubie.x = -y;
          cubie.y = x;
          nc.py = c.px;
          nc.nx = c.py;
          nc.ny = c.nx;
          nc.px = c.ny;
        } else {
          cubie.x = y;
          cubie.y = -x;
          nc.px = c.py;
          nc.py = c.nx;
          nc.nx = c.ny;
          nc.ny = c.px;
        }
      }
      cubie.c = nc;
    }
  }

  applyMoves(tokens) {
    for (const t of tokens) this.applyMove(t);
  }

  findHome(hx, hy, hz) {
    return this.cubies.find((q) => q.hx === hx && q.hy === hy && q.hz === hz);
  }

  at(x, y, z) {
    return this.cubies.find((q) => q.x === x && q.y === y && q.z === z);
  }

  isPieceSolved(hx, hy, hz) {
    const q = this.findHome(hx, hy, hz);
    if (q.x !== hx || q.y !== hy || q.z !== hz) return false;
    if (hx === 1 && q.c.px !== "R") return false;
    if (hx === -1 && q.c.nx !== "L") return false;
    if (hy === 1 && q.c.py !== "U") return false;
    if (hy === -1 && q.c.ny !== "D") return false;
    if (hz === 1 && q.c.pz !== "F") return false;
    if (hz === -1 && q.c.nz !== "B") return false;
    return true;
  }

  isSolved() {
    for (const q of this.cubies) {
      if (!this.isPieceSolved(q.hx, q.hy, q.hz)) return false;
    }
    return true;
  }
}

// ============================================================================
// 3. MOTOR DE RESOLUCIÓN CON 3 TÉCNICAS REALES INTERCAMBIABLES
// ============================================================================

const ALL_QUARTER_MOVES = ["U", "U'", "D", "D'", "R", "R'", "L", "L'", "F", "F'", "B", "B'"];

// 7 algoritmos oficiales OCLL (todos en movimientos de caras externas puras)
const OCLL_ALGS = [
  { name: "Sune", alg: "R U R' U R U2 R'" },
  { name: "Antisune", alg: "R U2 R' U' R U' R'" },
  { name: "H", alg: "R U R' U R U' R' U R U2 R'" },
  { name: "Pi", alg: "R U2 R2 U' R2 U' R2 U2 R" },
  { name: "U", alg: "R2 D R' U2 R D' R' U2 R'" },
  { name: "T", alg: "L F R' F' L' F R F'" },
  { name: "L", alg: "F R' F' L F R F' L'" },
];

// Algoritmos oficiales PLL (2-Look) en caras externas puras
const PLL_CORNER_ALGS = [
  { name: "T-Perm", alg: "R U R' U' R' F R2 U' R' U' R U R' F'" },
  { name: "Y-Perm", alg: "F R U' R' U' R U R' F' R U R' U' R' F R F'" },
];

const PLL_EDGE_ALGS = [
  { name: "Ua-Perm", alg: "R U' R U R U R U' R' U' R2" },
  { name: "Ub-Perm", alg: "R2 U R U R' U' R' U' R' U R'" },
  { name: "H-Perm", alg: "R2 U2 R U2 R2 U2 R2 U2 R U2 R2" },
  { name: "Z-Perm", alg: "R' U' R U' R U R U' R' U R U R2 U' R'" },
];

const D_EDGES = [
  [0, -1, 1],
  [1, -1, 0],
  [0, -1, -1],
  [-1, -1, 0],
];

const D_CORNERS = [
  [1, -1, 1],  // k=0 (DFR)
  [1, -1, -1], // k=1 (DBR)
  [-1, -1, -1],// k=2 (DBL)
  [-1, -1, 1], // k=3 (DFL)
];

const M_EDGES = [
  [1, 0, 1],   // k=0 (FR)
  [1, 0, -1],  // k=1 (RB)
  [-1, 0, -1], // k=2 (BL)
  [-1, 0, 1],  // k=3 (LF)
];

const U_CORNERS = [
  [1, 1, 1],
  [1, 1, -1],
  [-1, 1, -1],
  [-1, 1, 1],
];

const U_EDGES = [
  [0, 1, 1],
  [1, 1, 0],
  [0, 1, -1],
  [-1, 1, 0],
];

function createMoveRecorder(cube) {
  const steps = [];
  function push(tokens, phase) {
    for (const t of tokens) {
      cube.applyMove(t);
      steps.push({ move: t, phase });
    }
  }
  return { steps, push };
}

function optimizeRecordedSteps(rawSteps) {
  const stack = [];
  for (const item of rawSteps) {
    stack.push(item);
    let changed = true;
    while (changed && stack.length >= 2) {
      changed = false;
      const n = stack.length;
      const a = stack[n - 2];
      const b = stack[n - 1];
      if (a.move[0] !== b.move[0]) break;

      // Cancelar par inverso (ej. R y R')
      if (a.move === invertToken(b.move)) {
        stack.pop();
        stack.pop();
        changed = true;
        continue;
      }

      // 3 iguales seguidos (ej. R R R -> R')
      if (n >= 3 && stack[n - 3].move === a.move && a.move === b.move) {
        const phase = b.phase;
        const inv = invertToken(a.move);
        stack.pop();
        stack.pop();
        stack.pop();
        stack.push({ move: inv, phase });
        changed = true;
      }
    }
  }
  return stack;
}

// Pequeño BFS guiado para resolver una pieza manteniendo intactas las piezas anteriores
function bfsSolveSubgoal(startCube, isGoal, allowedMoves, maxDepth) {
  if (isGoal(startCube)) return [];
  const queue = [{ cube: startCube, moves: [] }];

  while (queue.length > 0) {
    const { cube, moves } = queue.shift();
    if (moves.length >= maxDepth) continue;
    const lastFace = moves.length > 0 ? moves[moves.length - 1][0] : null;
    const prevMove = moves.length > 0 ? moves[moves.length - 1] : null;

    for (const m of allowedMoves) {
      if (lastFace === m[0]) {
        // Evitar cancelar o repetir 3 veces
        if (m === invertToken(prevMove)) continue;
        if (moves.length >= 2 && moves[moves.length - 2] === prevMove && prevMove === m) continue;
      }
      const nextCube = cube.clone();
      nextCube.applyMove(m);
      const nextMoves = [...moves, m];
      if (isGoal(nextCube)) return nextMoves;
      if (nextMoves.length < maxDepth) {
        queue.push({ cube: nextCube, moves: nextMoves });
      }
    }
  }
  return null;
}

// Fase común: Cruz Blanca en capa D (100% garantizada)
function solveWhiteCross(cube, rec, phaseLabel) {
  const solvedSoFar = [];
  for (const target of D_EDGES) {
    const [hx, hy, hz] = target;
    if (!cube.isPieceSolved(hx, hy, hz)) {
      const seq = bfsSolveSubgoal(
        cube,
        (c) => c.isPieceSolved(hx, hy, hz) && solvedSoFar.every(([sx, sy, sz]) => c.isPieceSolved(sx, sy, sz)),
        ALL_QUARTER_MOVES,
        6
      );
      if (seq && seq.length) {
        rec.push(seq, phaseLabel);
      }
    }
    solvedSoFar.push(target);
  }
}

// Fase común: Orientar Aristas Amarillas en U (Cruz Amarilla)
function solveYellowCross(cube, rec, phaseLabel) {
  const countOriented = () => U_EDGES.filter(([x, y, z]) => cube.at(x, y, z).c.py === "U").length;

  for (let guard = 0; guard < 6 && countOriented() < 4; guard++) {
    const oriented = U_EDGES.map(([x, y, z]) => cube.at(x, y, z).c.py === "U");
    const n = oriented.filter(Boolean).length;

    if (n === 0) {
      rec.push(expandAlg("F R U R' U' F'"), phaseLabel);
    } else if (n === 2) {
      // Línea horizontal (UR & UL => índices 1 y 3)
      if (oriented[1] && oriented[3]) {
        rec.push(expandAlg("F R U R' U' F'"), phaseLabel);
      } else if (oriented[0] && oriented[2]) {
        rec.push(["U"], phaseLabel);
        rec.push(expandAlg("F R U R' U' F'"), phaseLabel);
      } else {
        // Forma de L: colocar las dos orientadas en UB (2) y UL (3)
        for (let t = 0; t < 4; t++) {
          if (cube.at(0, 1, -1).c.py === "U" && cube.at(-1, 1, 0).c.py === "U") break;
          rec.push(["U"], phaseLabel);
        }
        rec.push(expandAlg("F U R U' R' F'"), phaseLabel);
      }
    }
  }
}

// ----------------------------------------------------------------------------
// TÉCNICA 1: MÉTODO PRINCIPIANTES (LAYER-BY-LAYER / LBL)
// ----------------------------------------------------------------------------
function solveBeginnerLBL(startCube) {
  const cube = startCube.clone();
  const rec = createMoveRecorder(cube);

  // Fase 1: Cruz Blanca
  solveWhiteCross(cube, rec, "Fase 1/7 · Cruz Blanca");

  // Fase 2: Esquinas Blancas (1ª Capa) con R U R' U'
  for (let k = 0; k < 4; k++) {
    const [hx, hy, hz] = D_CORNERS[k];
    if (cube.isPieceSolved(hx, hy, hz)) continue;

    let piece = cube.findHome(hx, hy, hz);
    if (piece.y === -1) {
      const slotIdx = D_CORNERS.findIndex(([x, y, z]) => x === piece.x && y === piece.y && z === piece.z);
      rec.push(rotateAlg("R U R' U'", slotIdx), "Fase 2/7 · Esquinas Blancas");
      piece = cube.findHome(hx, hy, hz);
    }

    // Alinear encima de su hueco (hx, 1, hz)
    for (let t = 0; t < 4; t++) {
      piece = cube.findHome(hx, hy, hz);
      if (piece.x === hx && piece.z === hz) break;
      rec.push(["U"], "Fase 2/7 · Esquinas Blancas");
    }

    // Aplicar sexy move hasta encajar con blanco abajo
    for (let rep = 0; rep < 6 && !cube.isPieceSolved(hx, hy, hz); rep++) {
      rec.push(rotateAlg("R U R' U'", k), "Fase 2/7 · Esquinas Blancas");
    }
  }

  // Fase 3: Capa Media (Aristas 2ª Capa)
  for (let k = 0; k < 4; k++) {
    const [hx, hy, hz] = M_EDGES[k];
    if (cube.isPieceSolved(hx, hy, hz)) continue;

    let piece = cube.findHome(hx, hy, hz);
    if (piece.y === 0) {
      const slotIdx = M_EDGES.findIndex(([x, y, z]) => x === piece.x && y === piece.y && z === piece.z);
      rec.push(rotateAlg("U R U' R' U' F' U F", slotIdx), "Fase 3/7 · Capa Media");
      piece = cube.findHome(hx, hy, hz);
    }

    // Ahora está en capa U. Colores del hueco k (cara frente = map.F, cara derecha = map.R)
    const map = Y_ROT_MAPS[k];
    const frontColor = map.F;
    const rightColor = map.R;

    const frontEdgeCoords = [
      [0, 1, 1],
      [1, 1, 0],
      [0, 1, -1],
      [-1, 1, 0],
    ];
    const [fx, fy, fz] = frontEdgeCoords[k];
    const [rx, ry, rz] = frontEdgeCoords[(k + 1) % 4];

    // Llevar la pieza a frontEdge o rightEdge donde su color lateral coincida con el centro
    for (let t = 0; t < 4; t++) {
      piece = cube.findHome(hx, hy, hz);
      const sideFaceKey =
        piece.z === 1 ? "pz" : piece.x === 1 ? "px" : piece.z === -1 ? "nz" : "nx";
      if (piece.x === fx && piece.z === fz && piece.c[sideFaceKey] === frontColor) {
        rec.push(rotateAlg("U R U' R' U' F' U F", k), "Fase 3/7 · Capa Media");
        break;
      }
      if (piece.x === rx && piece.z === rz && piece.c[sideFaceKey] === rightColor) {
        rec.push(rotateAlg("U' F' U F U R U' R'", k), "Fase 3/7 · Capa Media");
        break;
      }
      rec.push(["U"], "Fase 3/7 · Capa Media");
    }
  }

  // Fase 4: Cruz Amarilla
  solveYellowCross(cube, rec, "Fase 4/7 · Cruz Amarilla");

  // Fase 5: Alinear aristas de la Cruz Amarilla con sus centros
  const edgeMatchesCenter = (idx) => {
    const [x, y, z] = U_EDGES[idx];
    const q = cube.at(x, y, z);
    return q.hx === x && q.hy === y && q.hz === z;
  };
  for (let guard = 0; guard < 8; guard++) {
    // Buscar mejor rotación U
    let bestU = 0;
    let bestCount = -1;
    for (let u = 0; u < 4; u++) {
      const test = cube.clone();
      for (let i = 0; i < u; i++) test.applyMove("U");
      const cnt = U_EDGES.filter(([x, y, z]) => {
        const q = test.at(x, y, z);
        return q.hx === x && q.hy === y && q.hz === z;
      }).length;
      if (cnt > bestCount) {
        bestCount = cnt;
        bestU = u;
      }
    }
    for (let i = 0; i < bestU; i++) rec.push(["U"], "Fase 5/7 · Alinear Cruz Amarilla");
    if (bestCount === 4) break;

    // Buscar dos adyacentes resueltas para dejarlas atrás y derecha (índices (k+2)%4 y (k+1)%4)
    let foundAdj = -1;
    for (let k = 0; k < 4; k++) {
      if (edgeMatchesCenter((k + 1) % 4) && edgeMatchesCenter((k + 2) % 4)) {
        foundAdj = k;
        break;
      }
    }
    const rotK = foundAdj >= 0 ? foundAdj : 0;
    rec.push(rotateAlg("R U R' U R U2 R' U", rotK), "Fase 5/7 · Alinear Cruz Amarilla");
  }

  // Fase 6: Posicionar Esquinas Amarillas (Niklas: U R U' L' U R' U' L)
  const cornerInPlace = (idx) => {
    const [x, y, z] = U_CORNERS[idx];
    const q = cube.at(x, y, z);
    return q.hx === x && q.hy === y && q.hz === z;
  };
  for (let guard = 0; guard < 8; guard++) {
    const placed = [0, 1, 2, 3].filter(cornerInPlace);
    if (placed.length === 4) break;
    const rotK = placed.length > 0 ? placed[0] : 0;
    rec.push(rotateAlg("U R U' L' U R' U' L", rotK), "Fase 6/7 · Colocar Esquinas");
  }

  // Fase 7: Orientar Esquinas Amarillas con R' D' R D
  const needsTwist = () => U_CORNERS.some(([x, y, z]) => cube.at(x, y, z).c.py !== "U");
  if (needsTwist()) {
    for (let slot = 0; slot < 4; slot++) {
      for (let rep = 0; rep < 6 && cube.at(1, 1, 1).c.py !== "U"; rep++) {
        rec.push(expandAlg("R' D' R D"), "Fase 7/7 · Orientar Esquinas");
      }
      rec.push(["U"], "Fase 7/7 · Orientar Esquinas");
    }
  }

  // Alineación final de U (AUF)
  for (let u = 0; u < 4 && !cube.isSolved(); u++) {
    rec.push(["U"], "Fase 7/7 · AUF Final");
  }

  return optimizeRecordedSteps(rec.steps);
}

// ----------------------------------------------------------------------------
// TÉCNICA 2: MÉTODO CFOP (FRIDRICH: CRUZ · F2L · 2-LOOK OLL · 2-LOOK PLL)
// ----------------------------------------------------------------------------

// Triggers clásicos de inserción directa de pares F2L para el hueco k=0 (DFR + FR)
const F2L_DIRECT_TRIGGERS = [
  "R U R'",
  "R U' R'",
  "F' U' F",
  "F' U F",
  "U R U' R'",
  "U' F' U F",
  "R U2 R' U' R U R'",
  "F' U2 F U F' U' F",
  "U' R U' R' U R U R'",
  "U F' U F U' F' U' F",
  "U R U2 R' U R U' R'",
  "U' F' U2 F U' F' U F",
  "U' R U R' U2 R U' R'",
  "U F' U' F U2 F' U F",
  "R U' R' U2 F' U' F",
  "F' U F U2 R U R'",
  "R U R' U' R U R' U' R U R'",
  "U' R U2 R' U2 R U' R'",
  "U F' U2 F U2 F' U F",
  "R U' R' U R U' R' U2 R U' R'",
  "U R U' R' U' F' U F",
  "U' F' U F U R U' R'",
  "R U' R' U' F' U F",
  "F' U F U R U' R'",
  "R U R' U' U' R U R' U' R U R'",
];

function solveCFOP(startCube) {
  const cube = startCube.clone();
  const rec = createMoveRecorder(cube);

  // 1. Cruz Blanca (CFOP)
  solveWhiteCross(cube, rec, "CFOP 1/4 · Cruz Blanca");

  // 2. F2L — First Two Layers (4 pares esquina + arista simultáneos)
  const solvedPairs = [];
  for (let k = 0; k < 4; k++) {
    const cornerHome = D_CORNERS[k];
    const edgeHome = M_EDGES[k];
    const phase = `CFOP 2/4 · F2L Par ${k + 1}/4`;

    const isPairSolved = (c) =>
      c.isPieceSolved(...cornerHome) && c.isPieceSolved(...edgeHome);

    const preservesPrevious = (c) =>
      D_EDGES.every(([x, y, z]) => c.isPieceSolved(x, y, z)) &&
      solvedPairs.every(([ch, eh]) => c.isPieceSolved(...ch) && c.isPieceSolved(...eh));

    for (let attempt = 0; attempt < 4 && !isPairSolved(cube); attempt++) {
      // Sacar esquina si está atrapada en D en otro hueco (o mal orientada)
      const cPiece = cube.findHome(...cornerHome);
      if (cPiece.y === -1) {
        const cSlot = D_CORNERS.findIndex(([x, y, z]) => x === cPiece.x && y === cPiece.y && z === cPiece.z);
        rec.push(rotateAlg("R U R'", cSlot), phase);
      }

      // Sacar arista si está atrapada en la capa media
      const ePiece = cube.findHome(...edgeHome);
      if (ePiece.y === 0) {
        const eSlot = M_EDGES.findIndex(([x, y, z]) => x === ePiece.x && y === ePiece.y && z === ePiece.z);
        rec.push(rotateAlg("R U' R' U'", eSlot), phase);
      }

      // Probar inserciones directas F2L con pre-rotación U (0..3)
      let matchedSeq = null;
      outer: for (let uPre = 0; uPre < 4; uPre++) {
        const uMoves = Array(uPre).fill("U");
        for (const trig of F2L_DIRECT_TRIGGERS) {
          const seq = [...uMoves, ...rotateAlg(trig, k)];
          const test = cube.clone();
          test.applyMoves(seq);
          if (isPairSolved(test) && preservesPrevious(test)) {
            matchedSeq = seq;
            break outer;
          }
        }
      }

      if (matchedSeq) {
        rec.push(matchedSeq, phase);
        break;
      }

      // Separar par pegado/mal emparejado en U y volver a intentar
      rec.push(rotateAlg("R U R' U'", k), phase);
    }

    // Salvaguarda F2L si quedara algún subcaso atípico (resuelve el par sin romper previos)
    if (!isPairSolved(cube)) {
      let piece = cube.findHome(...cornerHome);
      if (piece.y === -1) {
        const cSlot = D_CORNERS.findIndex(([x, y, z]) => x === piece.x && y === piece.y && z === piece.z);
        rec.push(rotateAlg("R U R' U'", cSlot), phase);
      }
      for (let t = 0; t < 4; t++) {
        piece = cube.findHome(...cornerHome);
        if (piece.x === cornerHome[0] && piece.z === cornerHome[2]) break;
        rec.push(["U"], phase);
      }
      for (let rep = 0; rep < 6 && !cube.isPieceSolved(...cornerHome); rep++) {
        rec.push(rotateAlg("R U R' U'", k), phase);
      }
      piece = cube.findHome(...edgeHome);
      if (piece.y === 0 && !cube.isPieceSolved(...edgeHome)) {
        const eSlot = M_EDGES.findIndex(([x, y, z]) => x === piece.x && y === piece.y && z === piece.z);
        rec.push(rotateAlg("U R U' R' U' F' U F", eSlot), phase);
      }
      const map = Y_ROT_MAPS[k];
      const frontEdgeCoords = [
        [0, 1, 1],
        [1, 1, 0],
        [0, 1, -1],
        [-1, 1, 0],
      ];
      const [fx, , fz] = frontEdgeCoords[k];
      const [rx, , rz] = frontEdgeCoords[(k + 1) % 4];
      for (let t = 0; t < 4 && !cube.isPieceSolved(...edgeHome); t++) {
        piece = cube.findHome(...edgeHome);
        const sideKey = piece.z === 1 ? "pz" : piece.x === 1 ? "px" : piece.z === -1 ? "nz" : "nx";
        if (piece.x === fx && piece.z === fz && piece.c[sideKey] === map.F) {
          rec.push(rotateAlg("U R U' R' U' F' U F", k), phase);
          break;
        }
        if (piece.x === rx && piece.z === rz && piece.c[sideKey] === map.R) {
          rec.push(rotateAlg("U' F' U F U R U' R'", k), phase);
          break;
        }
        rec.push(["U"], phase);
      }
    }

    solvedPairs.push([cornerHome, edgeHome]);
  }

  // 3. OLL (2-Look): Cruz Amarilla + 1 de los 7 algoritmos OCLL
  solveYellowCross(cube, rec, "CFOP 3/4 · OLL Aristas");
  solveOCLL(cube, rec, "CFOP 3/4 · OLL Esquinas");

  // 4. PLL (2-Look): Permutar Esquinas (T/Y) + Permutar Aristas (Ua/Ub/H/Z)
  solvePLL(cube, rec, "CFOP 4/4 · PLL");

  return optimizeRecordedSteps(rec.steps);
}

function solveOCLL(cube, rec, phasePrefix) {
  const allCornersOriented = (c) => U_CORNERS.every(([x, y, z]) => c.at(x, y, z).c.py === "U");
  if (allCornersOriented(cube)) return;

  for (let uPre = 0; uPre < 4; uPre++) {
    const uMoves = Array(uPre).fill("U");
    for (const entry of OCLL_ALGS) {
      const seq = [...uMoves, ...expandAlg(entry.alg)];
      const test = cube.clone();
      test.applyMoves(seq);
      if (allCornersOriented(test)) {
        rec.push(seq, `${phasePrefix} (${entry.name})`);
        return;
      }
    }
  }
}

function solvePLL(cube, rec, phasePrefix) {
  const cornersAlignedWithSomeU = (c) => {
    for (let u = 0; u < 4; u++) {
      const t = c.clone();
      for (let i = 0; i < u; i++) t.applyMove("U");
      if (U_CORNERS.every(([x, y, z]) => t.isPieceSolved(x, y, z))) return true;
    }
    return false;
  };

  // Paso 1 PLL: Permutar esquinas (T-Perm o Y-Perm)
  if (!cornersAlignedWithSomeU(cube)) {
    outerCorner: for (let uPre = 0; uPre < 4; uPre++) {
      const uMoves = Array(uPre).fill("U");
      for (const entry of PLL_CORNER_ALGS) {
        const seq = [...uMoves, ...expandAlg(entry.alg)];
        const test = cube.clone();
        test.applyMoves(seq);
        if (cornersAlignedWithSomeU(test)) {
          rec.push(seq, `${phasePrefix} Esquinas (${entry.name})`);
          break outerCorner;
        }
      }
    }
  }

  // Alinear esquinas con sus centros
  for (let u = 0; u < 4; u++) {
    if (U_CORNERS.every(([x, y, z]) => cube.isPieceSolved(x, y, z))) break;
    rec.push(["U"], `${phasePrefix} AUF`);
  }

  if (cube.isSolved()) return;

  // Paso 2 PLL: Permutar aristas (Ua / Ub / H / Z)
  outerEdge: for (let rotK = 0; rotK < 4; rotK++) {
    for (const entry of PLL_EDGE_ALGS) {
      const seq = rotateAlg(entry.alg, rotK);
      const test = cube.clone();
      test.applyMoves(seq);
      for (let uPost = 0; uPost < 4; uPost++) {
        if (test.isSolved()) {
          rec.push([...seq, ...Array(uPost).fill("U")], `${phasePrefix} Aristas (${entry.name})`);
          break outerEdge;
        }
        test.applyMove("U");
      }
    }
  }
}

// ----------------------------------------------------------------------------
// TÉCNICA 3: MÉTODO ESQUINAS PRIMERO (CORNERS-FIRST)
// Resuelve primero las 8 esquinas completas y después las 12 aristas con ciclos
// puros de 3 aristas (L R' F2 L' R U2) y volteo puro de 2 aristas preservando
// intactas las 8 esquinas durante toda la fase de aristas.
// ----------------------------------------------------------------------------
const M_SLICE_3CYCLE = "L R' F2 L' R U2"; // UF -> DF -> UB -> UF (preserva 8 esquinas)
const PURE_2EDGE_FLIP_UF_UB = "L R' F L R' D L R' B2 L' R D L' R F L' R U2"; // Voltea UF y UB

// Setups usando solo {R, L, D} (nunca tocan UF ni UB) para llevar cada arista a DF (0,-1,1)
const SETUP_TO_DF = {
  "0,-1,1": "",
  "1,-1,0": "D'",
  "0,-1,-1": "D2",
  "-1,-1,0": "D",
  "1,0,1": "R' D'",
  "1,0,-1": "R D'",
  "-1,0,1": "L D",
  "-1,0,-1": "L' D",
  "1,1,0": "R2 D'",
  "-1,1,0": "L2 D",
};

// Setups usando solo {R, L, B, D} (nunca tocan UF) para llevar cada arista a UB (0,1,-1)
const SETUP_TO_UB = {
  "0,1,-1": "",
  "1,1,0": "R B",
  "-1,1,0": "L' B'",
  "1,0,-1": "B",
  "-1,0,-1": "B'",
  "0,-1,-1": "B2",
  "1,-1,0": "D B2",
  "-1,-1,0": "D' B2",
  "0,-1,1": "D2 B2",
  "1,0,1": "R2 B",
  "-1,0,1": "L2 B'",
};

function solveCornersFirst(startCube) {
  const cube = startCube.clone();
  const rec = createMoveRecorder(cube);

  // Fase 1: 4 Esquinas Inferiores (Capa D) ignorando las aristas
  for (let k = 0; k < 4; k++) {
    const [hx, hy, hz] = D_CORNERS[k];
    if (cube.isPieceSolved(hx, hy, hz)) continue;

    let piece = cube.findHome(hx, hy, hz);
    if (piece.y === -1) {
      const slotIdx = D_CORNERS.findIndex(([x, y, z]) => x === piece.x && y === piece.y && z === piece.z);
      rec.push(rotateAlg("R U R' U'", slotIdx), "Esquinas 1/4 · 4 Esquinas Inferiores");
      piece = cube.findHome(hx, hy, hz);
    }

    for (let t = 0; t < 4; t++) {
      piece = cube.findHome(hx, hy, hz);
      if (piece.x === hx && piece.z === hz) break;
      rec.push(["U"], "Esquinas 1/4 · 4 Esquinas Inferiores");
    }

    for (let rep = 0; rep < 6 && !cube.isPieceSolved(hx, hy, hz); rep++) {
      rec.push(rotateAlg("R U R' U'", k), "Esquinas 1/4 · 4 Esquinas Inferiores");
    }
  }

  // Fase 2: 4 Esquinas Superiores (Orientar con OCLL + Permutar con T/Y-Perm)
  solveOCLL(cube, rec, "Esquinas 2/4 · Orientar 4 Superiores");

  const cornersAligned = (c) => {
    for (let u = 0; u < 4; u++) {
      const t = c.clone();
      for (let i = 0; i < u; i++) t.applyMove("U");
      if (U_CORNERS.every(([x, y, z]) => t.isPieceSolved(x, y, z))) return true;
    }
    return false;
  };

  if (!cornersAligned(cube)) {
    outerCF: for (let uPre = 0; uPre < 4; uPre++) {
      const uMoves = Array(uPre).fill("U");
      for (const entry of PLL_CORNER_ALGS) {
        const seq = [...uMoves, ...expandAlg(entry.alg)];
        const test = cube.clone();
        test.applyMoves(seq);
        if (cornersAligned(test)) {
          rec.push(seq, `Esquinas 2/4 · Permutar (${entry.name})`);
          break outerCF;
        }
      }
    }
  }

  for (let u = 0; u < 4; u++) {
    if (U_CORNERS.every(([x, y, z]) => cube.isPieceSolved(x, y, z))) break;
    rec.push(["U"], "Esquinas 2/4 · Alinear 8 Esquinas");
  }

  // Fase 3: Colocar las 12 Aristas mediante ciclos puros de 3 aristas (preservando las 8 esquinas)
  const coreCycle = expandAlg(M_SLICE_3CYCLE);
  const nonBufferKeys = Object.keys(SETUP_TO_DF);

  const isPlaced = (key) => {
    const [x, y, z] = key.split(",").map(Number);
    const q = cube.at(x, y, z);
    return q.hx === x && q.hy === y && q.hz === z;
  };

  for (let guard = 0; guard < 24; guard++) {
    const buf = cube.at(0, 1, 1);
    const bufHomeKey = `${buf.hx},${buf.hy},${buf.hz}`;

    let targetKey = null;
    if (bufHomeKey !== "0,1,1" && bufHomeKey !== "0,1,-1") {
      // Enviar directamente la pieza del buffer UF a su hueco natal
      targetKey = bufHomeKey;
    } else {
      // Romper ciclo: traer la primera arista mal colocada al buffer
      targetKey = nonBufferKeys.find((k) => !isPlaced(k)) || null;
    }

    if (!targetKey) break;

    const setup = expandAlg(SETUP_TO_DF[targetKey]);
    const seq = [...setup, ...coreCycle, ...invertAlg(setup)];
    rec.push(seq, "Esquinas 3/4 · Ciclos de 3 Aristas (8 Esquinas Fijas)");
  }

  // Fase 4: Orientar las aristas volteadas en su sitio mediante volteo puro de 2 aristas
  const flipCore = expandAlg(PURE_2EDGE_FLIP_UF_UB);
  for (const key of Object.keys(SETUP_TO_UB)) {
    const [x, y, z] = key.split(",").map(Number);
    if (!cube.isPieceSolved(x, y, z)) {
      const setup = expandAlg(SETUP_TO_UB[key]);
      const seq = [...setup, ...flipCore, ...invertAlg(setup)];
      rec.push(seq, "Esquinas 4/4 · Orientación Final de Aristas");
    }
  }

  return optimizeRecordedSteps(rec.steps);
}

function computeSolution(cube, method) {
  if (cube.isSolved()) return [];
  if (method === "cfop") return solveCFOP(cube);
  if (method === "corners") return solveCornersFirst(cube);
  return solveBeginnerLBL(cube);
}

// ============================================================================
// 4. CONSTRUCCIÓN DE LA ESCENA 3D, CUBO Y MANOS ARTICULADAS
// ============================================================================

let scene, camera, renderer, controls;
let cubeGroup, pivotGroup;
let cubieMeshes = [];
let leftHand, rightHand;

const tweenGroup = new TWEEN.Group();
const virtualCube = new VirtualCube();

// Estado de la aplicación
let selectedMethod = "lbl"; // "lbl" | "cfop" | "corners"
let handsVisible = true;
let isAnimatingMove = false;
let isSolving = false;
let isScrambling = false;
let isPaused = false;
let pendingMethodSwitch = false;
let moveQueue = []; // [{ move, phase }]
let totalPlanMoves = 0;
let completedPlanMoves = 0;

// Velocidades (ms por giro de 90°)
const SPEED_PROFILES = {
  1: { label: "Muy lento", moveMs: 680, reachMs: 180 },
  2: { label: "Didáctico", moveMs: 460, reachMs: 135 },
  3: { label: "Normal", moveMs: 300, reachMs: 95 },
  4: { label: "Rápido", moveMs: 185, reachMs: 60 },
  5: { label: "Speedcuber", moveMs: 115, reachMs: 35 },
};
let speedLevel = 3;

// Raycaster para clic directo en caras
const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
let pointerDownPos = { x: 0, y: 0 };

let toastTimer = null;

// Referencias DOM
const dom = {
  container: document.getElementById("canvas-container"),
  toast: document.getElementById("phase-toast"),
  toastText: document.getElementById("phase-toast-text"),
  cubeStatus: document.getElementById("cube-status"),
  methodCards: Array.from(document.querySelectorAll("[data-method]")),
  currentPhase: document.getElementById("current-phase"),
  moveCounter: document.getElementById("move-counter"),
  progressFill: document.getElementById("progress-fill"),
  moveRibbon: document.getElementById("move-ribbon"),
  btnScramble: document.getElementById("btn-scramble"),
  btnSolve: document.getElementById("btn-solve"),
  btnReset: document.getElementById("btn-reset"),
  btnHands: document.getElementById("btn-hands"),
  speedSlider: document.getElementById("speed-slider"),
  speedLabel: document.getElementById("speed-label"),
  chkPrime: document.getElementById("chk-prime"),
  faceButtons: Array.from(document.querySelectorAll("[data-face]")),
};

function createRoundedStickerGeometry(size, radius) {
  const s = size / 2;
  const r = Math.min(radius, s * 0.45);
  const shape = new THREE.Shape();
  shape.moveTo(-s + r, -s);
  shape.lineTo(s - r, -s);
  shape.quadraticCurveTo(s, -s, s, -s + r);
  shape.lineTo(s, s - r);
  shape.quadraticCurveTo(s, s, s - r, s);
  shape.lineTo(-s + r, s);
  shape.quadraticCurveTo(-s, s, -s, s - r);
  shape.lineTo(-s, -s + r);
  shape.quadraticCurveTo(-s, -s, -s + r, -s);
  return new THREE.ShapeGeometry(shape, 5);
}

function buildRubiksCube() {
  if (cubeGroup) {
    scene.remove(cubeGroup);
  }
  cubeGroup = new THREE.Group();
  pivotGroup = new THREE.Group();
  cubeGroup.add(pivotGroup);
  cubieMeshes = [];

  const spacing = 1.03;
  const bodyGeom = new THREE.BoxGeometry(0.96, 0.96, 0.96);
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x12151c,
    roughness: 0.32,
    metalness: 0.18,
  });

  const stickerGeom = createRoundedStickerGeometry(0.82, 0.11);
  const stickerMats = {};
  for (const [face, hex] of Object.entries(FACE_COLORS)) {
    stickerMats[face] = new THREE.MeshStandardMaterial({
      color: hex,
      roughness: 0.24,
      metalness: 0.08,
    });
  }

  for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
      for (let z = -1; z <= 1; z++) {
        const cubie = new THREE.Group();
        cubie.position.set(x * spacing, y * spacing, z * spacing);
        cubie.userData.grid = { x, y, z };

        const body = new THREE.Mesh(bodyGeom, bodyMat);
        body.castShadow = true;
        body.receiveShadow = true;
        body.userData.isCubie = true;
        cubie.add(body);

        const offset = 0.486;
        const addSticker = (faceKey, pos, rot) => {
          const st = new THREE.Mesh(stickerGeom, stickerMats[faceKey]);
          st.position.set(...pos);
          st.rotation.set(...rot);
          st.userData.isCubie = true;
          cubie.add(st);
        };

        if (y === 1) addSticker("U", [0, offset, 0], [-Math.PI / 2, 0, 0]);
        if (y === -1) addSticker("D", [0, -offset, 0], [Math.PI / 2, 0, 0]);
        if (x === 1) addSticker("R", [offset, 0, 0], [0, Math.PI / 2, 0]);
        if (x === -1) addSticker("L", [-offset, 0, 0], [0, -Math.PI / 2, 0]);
        if (z === 1) addSticker("F", [0, 0, offset], [0, 0, 0]);
        if (z === -1) addSticker("B", [0, 0, -offset], [0, Math.PI, 0]);

        cubeGroup.add(cubie);
        cubieMeshes.push(cubie);
      }
    }
  }

  scene.add(cubeGroup);
}

// Construcción jerárquica de mano 3D articulada (antebrazo, palma y 5 dedos con falanges)
function createArticulatedHand(side) {
  const s = side === "right" ? 1 : -1;
  const root = new THREE.Group();

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xe3b18f,
    roughness: 0.48,
    metalness: 0.04,
  });
  const jointMat = new THREE.MeshStandardMaterial({
    color: 0xd49c78,
    roughness: 0.52,
  });
  const cuffMat = new THREE.MeshStandardMaterial({
    color: side === "right" ? 0x25324a : 0x2a3548,
    roughness: 0.65,
  });

  // Orientación local de la mano:
  // Palma redondeada con bisel (ExtrudeGeometry) mirando hacia el cubo,
  // dedos hacia +Z y muñeca hacia -Z.
  const palmShape = new THREE.Shape();
  const pw = 0.62;
  const ph = 0.66;
  const pr = 0.22;
  palmShape.moveTo(-pw + pr, -ph);
  palmShape.lineTo(pw - pr, -ph);
  palmShape.quadraticCurveTo(pw, -ph, pw, -ph + pr);
  palmShape.lineTo(pw, ph - pr);
  palmShape.quadraticCurveTo(pw, ph, pw - pr, ph);
  palmShape.lineTo(-pw + pr, ph);
  palmShape.quadraticCurveTo(-pw, ph, -pw, ph - pr);
  palmShape.lineTo(-pw, -ph + pr);
  palmShape.quadraticCurveTo(-pw, -ph, -pw + pr, -ph);

  const palmGeom = new THREE.ExtrudeGeometry(palmShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.09,
    bevelSegments: 4,
  });
  palmGeom.center();
  palmGeom.rotateY(Math.PI / 2);

  const palm = new THREE.Mesh(palmGeom, skinMat);
  palm.position.set(0, 0, 0);
  palm.castShadow = true;
  root.add(palm);

  // Muñeca y puño estilizado
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 0.85, 14), skinMat);
  wrist.rotation.x = Math.PI / 2;
  wrist.position.set(0, -0.08, -1.05);
  wrist.castShadow = true;
  root.add(wrist);

  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.6, 0.72, 14), cuffMat);
  cuff.rotation.x = Math.PI / 2;
  cuff.position.set(0, -0.1, -1.65);
  cuff.castShadow = true;
  root.add(cuff);

  // 4 dedos principales (índice, corazón, anular, meñique)
  const fingerSpecs = [
    { y: 0.54, len1: 0.58, len2: 0.45, rad: 0.135 },
    { y: 0.19, len1: 0.65, len2: 0.5, rad: 0.14 },
    { y: -0.16, len1: 0.6, len2: 0.46, rad: 0.135 },
    { y: -0.5, len1: 0.48, len2: 0.36, rad: 0.12 },
  ];

  const fingers = [];
  for (const spec of fingerSpecs) {
    const baseJoint = new THREE.Group();
    baseJoint.position.set(0, spec.y, 0.68);
    root.add(baseJoint);

    const knuckle = new THREE.Mesh(new THREE.SphereGeometry(spec.rad * 1.04, 10, 8), jointMat);
    baseJoint.add(knuckle);

    const seg1 = new THREE.Mesh(
      new THREE.CapsuleGeometry(spec.rad, spec.len1 - spec.rad, 6, 10),
      skinMat
    );
    seg1.rotation.x = Math.PI / 2;
    seg1.position.z = spec.len1 * 0.5;
    seg1.castShadow = true;
    baseJoint.add(seg1);

    const midJoint = new THREE.Group();
    midJoint.position.set(0, 0, spec.len1);
    baseJoint.add(midJoint);

    const midSphere = new THREE.Mesh(new THREE.SphereGeometry(spec.rad * 0.96, 10, 8), jointMat);
    midJoint.add(midSphere);

    const seg2 = new THREE.Mesh(
      new THREE.CapsuleGeometry(spec.rad * 0.88, spec.len2 - spec.rad * 0.8, 6, 10),
      skinMat
    );
    seg2.rotation.x = Math.PI / 2;
    seg2.position.z = spec.len2 * 0.5;
    seg2.castShadow = true;
    midJoint.add(seg2);

    fingers.push({ baseJoint, midJoint, isThumb: false });
  }

  // Pulgar articulado en la parte superior/lateral
  const thumbBase = new THREE.Group();
  thumbBase.position.set(-s * 0.14, 0.68, 0.15);
  thumbBase.rotation.set(-0.35, -s * 0.35, 0);
  root.add(thumbBase);

  const tSeg1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.45, 6, 10), skinMat);
  tSeg1.rotation.x = Math.PI / 2;
  tSeg1.position.z = 0.28;
  tSeg1.castShadow = true;
  thumbBase.add(tSeg1);

  const thumbMid = new THREE.Group();
  thumbMid.position.set(0, 0, 0.56);
  thumbBase.add(thumbMid);

  const tSeg2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.135, 0.36, 6, 10), skinMat);
  tSeg2.rotation.x = Math.PI / 2;
  tSeg2.position.z = 0.22;
  tSeg2.castShadow = true;
  thumbMid.add(tSeg2);

  fingers.push({ baseJoint: thumbBase, midJoint: thumbMid, isThumb: true });

  // Posición de reposo junto al cubo
  const restPos = new THREE.Vector3(s * 2.95, -0.35, -0.45);
  const restRot = new THREE.Euler(0.15, -s * 0.25, 0);

  root.position.copy(restPos);
  root.rotation.copy(restRot);

  function setGrip(amount) {
    // amount: 0 = mano abierta relajada, 1 = dedos curvados sujetando la cara
    for (const f of fingers) {
      if (f.isThumb) {
        f.baseJoint.rotation.y = -s * (0.28 + amount * 0.42);
        f.midJoint.rotation.y = -s * (0.15 + amount * 0.45);
      } else {
        f.baseJoint.rotation.y = -s * (0.15 + amount * 0.58);
        f.midJoint.rotation.y = -s * (0.18 + amount * 0.65);
      }
    }
  }
  setGrip(0.2);

  scene.add(root);
  return { side, s, root, restPos, restRot, grip: 0.2, setGrip };
}

// Posiciones y orientaciones de agarre de la mano para cada cara del cubo
function getHandPoseForFace(face, side) {
  const s = side === "right" ? 1 : -1;
  switch (face) {
    case "R":
      return { pos: new THREE.Vector3(2.25, -0.05, -0.35), rot: new THREE.Euler(0, -0.08, 0) };
    case "L":
      return { pos: new THREE.Vector3(-2.25, -0.05, -0.35), rot: new THREE.Euler(0, 0.08, 0) };
    case "U":
      return { pos: new THREE.Vector3(s * 1.45, 2.05, -0.35), rot: new THREE.Euler(0.1, -s * 0.15, s * 1.15) };
    case "D":
      return { pos: new THREE.Vector3(s * 1.45, -2.05, -0.35), rot: new THREE.Euler(-0.1, -s * 0.15, -s * 1.15) };
    case "F":
      return { pos: new THREE.Vector3(s * 1.65, -0.1, 1.55), rot: new THREE.Euler(0, -s * 0.95, 0) };
    case "B":
      return { pos: new THREE.Vector3(s * 1.65, -0.1, -1.65), rot: new THREE.Euler(0, s * 0.85, 0) };
    default:
      return { pos: new THREE.Vector3(s * 2.95, -0.35, -0.45), rot: new THREE.Euler(0.15, -s * 0.25, 0) };
  }
}

// ============================================================================
// 5. ANIMACIÓN DE GIRO DE CAPA + MANOS CON TWEEN.JS
// ============================================================================

function animateSingleMove(moveItem, onComplete, fastMode = false) {
  isAnimatingMove = true;
  const m = parseMove(moveItem.move);
  const profile = SPEED_PROFILES[speedLevel];
  const moveDuration = fastMode ? Math.min(profile.moveMs, 110) : profile.moveMs;
  const reachDuration = fastMode ? Math.min(profile.reachMs, 32) : profile.reachMs;

  // Actualizar UI de fase y cinta de movimientos
  if (moveItem.phase) {
    dom.currentPhase.textContent = moveItem.phase;
  }

  // Seleccionar cubies de la capa activa y agruparlos en pivotGroup
  pivotGroup.rotation.set(0, 0, 0);
  pivotGroup.position.set(0, 0, 0);
  pivotGroup.updateMatrixWorld(true);

  const activeCubies = cubieMeshes.filter((c) => c.userData.grid[m.axis] === m.layer);
  for (const c of activeCubies) {
    pivotGroup.attach(c);
  }

  const activeHand = m.hand === "right" ? rightHand : leftHand;
  const idleHand = m.hand === "right" ? leftHand : rightHand;
  const targetPose = getHandPoseForFace(m.face, activeHand.side);

  // Paso A: Acercar la mano activa a la cara y cerrar dedos (si las manos están visibles)
  const runRotationStep = () => {
    // Acoplar temporalmente la mano al pivote para que acompañe el giro de la cara
    if (handsVisible) {
      pivotGroup.attach(activeHand.root);
    }

    const rotState = { angle: 0 };
    const targetAngle = m.dir * (Math.PI / 2);

    new TWEEN.Tween(rotState, tweenGroup)
      .to({ angle: targetAngle }, moveDuration)
      .easing(TWEEN.Easing.Cubic.InOut)
      .onUpdate(() => {
        pivotGroup.rotation[m.axis] = rotState.angle;
      })
      .onComplete(() => {
        pivotGroup.rotation[m.axis] = targetAngle;
        pivotGroup.updateMatrixWorld(true);

        // Desacoplar la mano del pivote de vuelta a la escena
        if (handsVisible) {
          scene.attach(activeHand.root);
        }

        // Desacoplar cubies al grupo principal y redondear coordenadas exactas {-1,0,1}
        const spacing = 1.03;
        for (const c of activeCubies) {
          cubeGroup.attach(c);
          const gx = Math.round(c.position.x / spacing);
          const gy = Math.round(c.position.y / spacing);
          const gz = Math.round(c.position.z / spacing);
          c.userData.grid = { x: gx, y: gy, z: gz };
          c.position.set(gx * spacing, gy * spacing, gz * spacing);

          // Cuantizar rotación a múltiplos exactos de 90° para evitar deriva flotante
          snapQuaternionTo90(c.quaternion);
        }

        // Aplicar exactamente el mismo movimiento al VirtualCube
        virtualCube.applyMove(moveItem.move);

        // Relajar mano suavemente si no hay más movimientos inmediatos
        if (handsVisible && moveQueue.length === 0) {
          returnHandToRest(activeHand, 220);
        }

        isAnimatingMove = false;
        onComplete();
      })
      .start();
  };

  if (handsVisible) {
    // Mantener la mano pasiva cerca de su postura de estabilización
    const idleState = {
      x: idleHand.root.position.x,
      y: idleHand.root.position.y,
      z: idleHand.root.position.z,
      grip: idleHand.grip,
    };
    new TWEEN.Tween(idleState, tweenGroup)
      .to({ x: idleHand.s * 2.55, y: -0.25, z: -0.3, grip: 0.45 }, reachDuration)
      .easing(TWEEN.Easing.Quadratic.Out)
      .onUpdate(() => {
        idleHand.root.position.set(idleState.x, idleState.y, idleState.z);
        idleHand.grip = idleState.grip;
        idleHand.setGrip(idleState.grip);
      })
      .start();

    // Aproximar mano activa a la cara que va a girar
    const handState = {
      px: activeHand.root.position.x,
      py: activeHand.root.position.y,
      pz: activeHand.root.position.z,
      rx: activeHand.root.rotation.x,
      ry: activeHand.root.rotation.y,
      rz: activeHand.root.rotation.z,
      grip: activeHand.grip,
    };
    new TWEEN.Tween(handState, tweenGroup)
      .to(
        {
          px: targetPose.pos.x,
          py: targetPose.pos.y,
          pz: targetPose.pos.z,
          rx: targetPose.rot.x,
          ry: targetPose.rot.y,
          rz: targetPose.rot.z,
          grip: 0.92,
        },
        reachDuration
      )
      .easing(TWEEN.Easing.Cubic.Out)
      .onUpdate(() => {
        activeHand.root.position.set(handState.px, handState.py, handState.pz);
        activeHand.root.rotation.set(handState.rx, handState.ry, handState.rz);
        activeHand.grip = handState.grip;
        activeHand.setGrip(handState.grip);
      })
      .onComplete(runRotationStep)
      .start();
  } else {
    runRotationStep();
  }
}

function returnHandToRest(hand, duration = 260) {
  const st = {
    px: hand.root.position.x,
    py: hand.root.position.y,
    pz: hand.root.position.z,
    rx: hand.root.rotation.x,
    ry: hand.root.rotation.y,
    rz: hand.root.rotation.z,
    grip: hand.grip,
  };
  new TWEEN.Tween(st, tweenGroup)
    .to(
      {
        px: hand.restPos.x,
        py: hand.restPos.y,
        pz: hand.restPos.z,
        rx: hand.restRot.x,
        ry: hand.restRot.y,
        rz: hand.restRot.z,
        grip: 0.2,
      },
      duration
    )
    .easing(TWEEN.Easing.Cubic.Out)
    .onUpdate(() => {
      hand.root.position.set(st.px, st.py, st.pz);
      hand.root.rotation.set(st.rx, st.ry, st.rz);
      hand.grip = st.grip;
      hand.setGrip(st.grip);
    })
    .start();
}

function snapQuaternionTo90(quat) {
  const m = new THREE.Matrix4().makeRotationFromQuaternion(quat);
  const e = m.elements;
  for (let i = 0; i < 16; i++) {
    if (i === 3 || i === 7 || i === 11 || i === 12 || i === 13 || i === 14) {
      e[i] = 0;
    } else if (i === 15) {
      e[i] = 1;
    } else {
      e[i] = Math.round(e[i]);
    }
  }
  quat.setFromRotationMatrix(m);
}

// ============================================================================
// 6. GESTIÓN DE COLA, MEZCLA, RESOLUCIÓN Y CAMBIO DE TÉCNICA EN VIVO
// ============================================================================

let displayedPlan = [];

function processQueue() {
  if (isAnimatingMove) return;

  // Recalcular limpiamente la cola si el usuario cambió de técnica durante un giro en curso
  if (pendingMethodSwitch) {
    pendingMethodSwitch = false;
    if (isSolving && !virtualCube.isSolved()) {
      const names = {
        lbl: "Principiantes (LBL)",
        cfop: "CFOP (Fridrich)",
        corners: "Esquinas Primero",
      };
      const newPlan = computeSolution(virtualCube, selectedMethod);
      displayedPlan = newPlan;
      moveQueue = [...newPlan];
      totalPlanMoves = newPlan.length;
      completedPlanMoves = 0;
      updateProgressUI();
      renderMoveRibbon(0);
      showToast(`🔄 TÉCNICA CAMBIADA A ${names[selectedMethod].toUpperCase()} (${newPlan.length} MOVS)`, 2000);
    }
  }

  if (isPaused) return;

  if (moveQueue.length === 0) {
    if (isScrambling) {
      isScrambling = false;
      updateUIState();
      showToast("CUBO MEZCLADO — PULSA RESOLVER (ESPACIO)", 2200);
    } else if (isSolving) {
      isSolving = false;
      returnHandToRest(leftHand, 320);
      returnHandToRest(rightHand, 320);
      updateUIState();
      if (virtualCube.isSolved()) {
        dom.currentPhase.textContent = "¡Cubo resuelto con éxito!";
        showToast("🎉 ¡CUBO DE RUBIK RESUELTO!", 2800);
      }
    } else {
      updateUIState();
    }
    return;
  }

  const next = moveQueue.shift();
  const isFast = isScrambling;

  renderMoveRibbon(completedPlanMoves);
  animateSingleMove(
    next,
    () => {
      if ((isSolving || isScrambling) && !pendingMethodSwitch) {
        completedPlanMoves += 1;
        updateProgressUI();
      }
      processQueue();
    },
    isFast
  );
}

function startScramble(count = 18) {
  if (isScrambling) return;
  isSolving = false;
  isPaused = false;
  isScrambling = true;
  moveQueue = [];

  const faces = ["U", "D", "R", "L", "F", "B"];
  const scrambleSteps = [];
  let lastFace = null;

  for (let i = 0; i < count; i++) {
    let f = faces[Math.floor(Math.random() * faces.length)];
    while (f === lastFace) {
      f = faces[Math.floor(Math.random() * faces.length)];
    }
    lastFace = f;
    const tok = Math.random() > 0.5 ? `${f}'` : f;
    scrambleSteps.push({ move: tok, phase: `Mezclando (${i + 1}/${count})` });
  }

  displayedPlan = scrambleSteps;
  moveQueue = [...scrambleSteps];
  totalPlanMoves = scrambleSteps.length;
  completedPlanMoves = 0;

  updateUIState();
  updateProgressUI();
  renderMoveRibbon(0);
  showToast("🎲 MEZCLANDO EL CUBO...", 1500);
  processQueue();
}

function startOrToggleSolve() {
  if (isScrambling) return;

  if (isSolving) {
    isPaused = !isPaused;
    updateUIState();
    showToast(isPaused ? "⏸ RESOLUCIÓN PAUSADA" : "▶ REANUDANDO RESOLUCIÓN", 1300);
    if (!isPaused) processQueue();
    return;
  }

  if (virtualCube.isSolved()) {
    showToast("EL CUBO YA ESTÁ RESUELTO — PULSA MEZCLAR (M)", 1800);
    return;
  }

  // Calcular solución real según la técnica seleccionada
  const plan = computeSolution(virtualCube, selectedMethod);
  if (plan.length === 0) {
    showToast("EL CUBO YA ESTÁ RESUELTO", 1500);
    return;
  }

  isSolving = true;
  isPaused = false;
  displayedPlan = plan;
  moveQueue = [...plan];
  totalPlanMoves = plan.length;
  completedPlanMoves = 0;

  const methodNames = {
    lbl: "PRINCIPIANTES (LBL)",
    cfop: "CFOP (FRIDRICH)",
    corners: "ESQUINAS PRIMERO",
  };
  showToast(`🧠 RESOLVIENDO CON ${methodNames[selectedMethod]} (${plan.length} MOVS)`, 2200);
  updateUIState();
  updateProgressUI();
  renderMoveRibbon(0);
  processQueue();
}

function setMethod(methodKey) {
  if (!["lbl", "cfop", "corners"].includes(methodKey)) return;
  selectedMethod = methodKey;

  dom.methodCards.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.method === methodKey);
  });

  const names = {
    lbl: "Principiantes (LBL)",
    cfop: "CFOP (Fridrich)",
    corners: "Esquinas Primero",
  };

  // Si estamos resolviendo en este momento, recalcular limpiamente al terminar el giro actual
  if (isSolving) {
    pendingMethodSwitch = true;
    if (!isAnimatingMove) {
      processQueue();
    }
  } else {
    showToast(`TÉCNICA SELECCIONADA: ${names[methodKey].toUpperCase()}`, 1400);
  }
}

function enqueueManualMove(face, prime = false) {
  if (isScrambling || isSolving) {
    // Interrumpir resolución automática si el usuario gira manualmente una cara
    isSolving = false;
    isPaused = false;
    moveQueue = [];
  }
  const tok = prime ? `${face}'` : face;
  const item = { move: tok, phase: `Giro manual: ${tok}` };
  displayedPlan = [item];
  totalPlanMoves = 1;
  completedPlanMoves = 0;
  moveQueue.push(item);
  updateUIState();
  renderMoveRibbon(0);
  processQueue();
}

function resetCube() {
  tweenGroup.removeAll();
  isAnimatingMove = false;
  isSolving = false;
  isScrambling = false;
  isPaused = false;
  pendingMethodSwitch = false;
  moveQueue = [];
  displayedPlan = [];
  totalPlanMoves = 0;
  completedPlanMoves = 0;

  // Reiniciar estado discreto y malla 3D
  const fresh = new VirtualCube();
  virtualCube.cubies = fresh.cubies;
  buildRubiksCube();

  // Restaurar manos a su sitio
  scene.attach(leftHand.root);
  scene.attach(rightHand.root);
  leftHand.root.position.copy(leftHand.restPos);
  leftHand.root.rotation.copy(leftHand.restRot);
  leftHand.setGrip(0.2);
  rightHand.root.position.copy(rightHand.restPos);
  rightHand.root.rotation.copy(rightHand.restRot);
  rightHand.setGrip(0.2);

  dom.currentPhase.textContent = "Listo — Mezcla o gira una cara";
  dom.moveRibbon.innerHTML = `<span class="ribbon-placeholder">Sin movimientos en cola</span>`;
  updateProgressUI();
  updateUIState();
  showToast("↺ CUBO REINICIADO", 1300);
}

function toggleHands() {
  handsVisible = !handsVisible;
  leftHand.root.visible = handsVisible;
  rightHand.root.visible = handsVisible;
  dom.btnHands.classList.toggle("active", handsVisible);
  dom.btnHands.textContent = handsVisible ? "✋ Manos: ON" : "✋ Manos: OFF";
}

// ============================================================================
// 7. INTERFAZ, EVENTOS DE RATÓN (RAYCASTER) Y TECLADO
// ============================================================================

function showToast(text, duration = 1800) {
  dom.toastText.textContent = text;
  dom.toast.classList.remove("hidden");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    dom.toast.classList.add("hidden");
  }, duration);
}

function updateUIState() {
  if (isScrambling) {
    dom.cubeStatus.textContent = "MEZCLANDO";
    dom.cubeStatus.className = "status-pill scrambled";
  } else if (isSolving && isPaused) {
    dom.cubeStatus.textContent = "PAUSADO";
    dom.cubeStatus.className = "status-pill paused";
  } else if (isSolving) {
    dom.cubeStatus.textContent = "RESOLVIENDO";
    dom.cubeStatus.className = "status-pill solving";
  } else if (virtualCube.isSolved()) {
    dom.cubeStatus.textContent = "RESUELTO";
    dom.cubeStatus.className = "status-pill solved";
  } else {
    dom.cubeStatus.textContent = "MEZCLADO";
    dom.cubeStatus.className = "status-pill scrambled";
  }

  dom.btnSolve.textContent = isSolving ? (isPaused ? "▶ Reanudar" : "⏸ Pausar") : "▶ Resolver";
}

function updateProgressUI() {
  dom.moveCounter.textContent = `${completedPlanMoves} / ${totalPlanMoves}`;
  const pct = totalPlanMoves > 0 ? Math.min(100, (completedPlanMoves / totalPlanMoves) * 100) : 0;
  dom.progressFill.style.width = `${pct}%`;
}

function renderMoveRibbon(activeIndex) {
  if (displayedPlan.length === 0) {
    dom.moveRibbon.innerHTML = `<span class="ribbon-placeholder">Sin movimientos en cola</span>`;
    return;
  }

  // Mostrar una ventana limpia alrededor del movimiento actual
  const start = Math.max(0, activeIndex - 8);
  const end = Math.min(displayedPlan.length, start + 28);
  let html = "";
  for (let i = start; i < end; i++) {
    const cls = i < activeIndex ? "move-chip done" : i === activeIndex ? "move-chip current" : "move-chip";
    html += `<span class="${cls}">${displayedPlan[i].move}</span>`;
  }
  dom.moveRibbon.innerHTML = html;
}

function initUI() {
  dom.methodCards.forEach((btn) => {
    btn.addEventListener("click", () => setMethod(btn.dataset.method));
  });

  dom.btnScramble.addEventListener("click", () => startScramble(18));
  dom.btnSolve.addEventListener("click", startOrToggleSolve);
  dom.btnReset.addEventListener("click", resetCube);
  dom.btnHands.addEventListener("click", toggleHands);

  dom.speedSlider.addEventListener("input", () => {
    speedLevel = Number(dom.speedSlider.value);
    dom.speedLabel.textContent = SPEED_PROFILES[speedLevel].label;
  });

  dom.faceButtons.forEach((btn) => {
    btn.addEventListener("click", (e) => {
      const prime = dom.chkPrime.checked || e.shiftKey;
      enqueueManualMove(btn.dataset.face, prime);
    });
  });

  window.addEventListener("keydown", (event) => {
    if (event.repeat) return;
    const key = event.key.toLowerCase();

    if (["u", "d", "l", "r", "f", "b"].includes(key)) {
      enqueueManualMove(key.toUpperCase(), event.shiftKey || dom.chkPrime.checked);
    } else if (event.code === "Space") {
      event.preventDefault();
      startOrToggleSolve();
    } else if (key === "m") {
      startScramble(18);
    } else if (key === "1") {
      setMethod("lbl");
    } else if (key === "2") {
      setMethod("cfop");
    } else if (key === "3") {
      setMethod("corners");
    } else if (key === "h") {
      toggleHands();
    } else if (key === "v") {
      resetCube();
    }
  });

  renderer.domElement.addEventListener("pointerdown", (e) => {
    pointerDownPos.x = e.clientX;
    pointerDownPos.y = e.clientY;
  });

  renderer.domElement.addEventListener("pointerup", (e) => {
    const dx = e.clientX - pointerDownPos.x;
    const dy = e.clientY - pointerDownPos.y;
    if (dx * dx + dy * dy > 36) return; // Fue arrastre de cámara

    const rect = renderer.domElement.getBoundingClientRect();
    pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    raycaster.setFromCamera(pointerNDC, camera);
    const hits = raycaster.intersectObjects(cubieMeshes, true);
    if (hits.length === 0) return;

    // Determinar la cara mundial clicada usando la normal del impacto transformada al mundo
    const hit = hits[0];
    const worldNormal = hit.face.normal
      .clone()
      .transformDirection(hit.object.matrixWorld)
      .normalize();

    const ax = Math.abs(worldNormal.x);
    const ay = Math.abs(worldNormal.y);
    const az = Math.abs(worldNormal.z);

    let clickedFace = "F";
    if (ax >= ay && ax >= az) clickedFace = worldNormal.x > 0 ? "R" : "L";
    else if (ay >= ax && ay >= az) clickedFace = worldNormal.y > 0 ? "U" : "D";
    else clickedFace = worldNormal.z > 0 ? "F" : "B";

    enqueueManualMove(clickedFace, e.shiftKey || dom.chkPrime.checked);
  });
}

// ============================================================================
// 8. INICIALIZACIÓN Y BUCLE DE ANIMACIÓN
// ============================================================================

function initScene() {
  scene = new THREE.Scene();

  camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 100);
  camera.position.set(5.4, 4.4, 7.6);

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  dom.container.appendChild(renderer.domElement);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.minDistance = 5.5;
  controls.maxDistance = 19;
  controls.target.set(0, 0, 0);

  // Iluminación de estudio limpia (3 puntos)
  const hemi = new THREE.HemisphereLight(0xdce8ff, 0x1a2234, 0.9);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xfff7ed, 2.2);
  keyLight.position.set(6, 10, 8);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 30;
  keyLight.shadow.camera.left = -6;
  keyLight.shadow.camera.right = 6;
  keyLight.shadow.camera.top = 6;
  keyLight.shadow.camera.bottom = -6;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x6fa8ff, 1.0);
  rimLight.position.set(-8, 4, -7);
  scene.add(rimLight);

  // Base sutil de estudio debajo del cubo para recibir sombras
  const shadowFloor = new THREE.Mesh(
    new THREE.CircleGeometry(7.5, 48),
    new THREE.MeshStandardMaterial({
      color: 0x121826,
      roughness: 0.92,
      metalness: 0.08,
      transparent: true,
      opacity: 0.6,
    })
  );
  shadowFloor.rotation.x = -Math.PI / 2;
  shadowFloor.position.y = -2.85;
  shadowFloor.receiveShadow = true;
  scene.add(shadowFloor);

  // Construir Cubo 3x3x3 y Manos Articuladas
  buildRubiksCube();
  leftHand = createArticulatedHand("left");
  rightHand = createArticulatedHand("right");

  initUI();
  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // Exponer utilidades de verificación en consola
  window.__RUBIK_DEBUG__ = {
    VirtualCube,
    computeSolution,
    getVirtualCube: () => virtualCube,
  };
}

function animate(time) {
  requestAnimationFrame(animate);
  tweenGroup.update(time);
  controls.update();

  // Respiración muy sutil de las manos cuando están en reposo
  if (handsVisible && !isAnimatingMove && leftHand && rightHand) {
    const t = time * 0.002;
    leftHand.root.position.y = THREE.MathUtils.lerp(
      leftHand.root.position.y,
      leftHand.restPos.y + Math.sin(t) * 0.06,
      0.04
    );
    rightHand.root.position.y = THREE.MathUtils.lerp(
      rightHand.root.position.y,
      rightHand.restPos.y + Math.cos(t) * 0.06,
      0.04
    );
  }

  renderer.render(scene, camera);
}

initScene();
animate(0);
