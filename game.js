const LOGICAL_WIDTH = 960;
const LOGICAL_HEIGHT = 540;
const WALL_THICKNESS = 48;
const TILE_SIZE = 48;

const BASEMENT_BOUNDS = {
  x: WALL_THICKNESS,
  y: WALL_THICKNESS,
  width: LOGICAL_WIDTH - WALL_THICKNESS * 2,
  height: LOGICAL_HEIGHT - WALL_THICKNESS * 2,
  right: LOGICAL_WIDTH - WALL_THICKNESS,
  bottom: LOGICAL_HEIGHT - WALL_THICKNESS,
};

const LIGHT_SOURCE = {
  x: LOGICAL_WIDTH * 0.5,
  y: LOGICAL_HEIGHT * 0.46,
};

const PLAYER_CONFIG = {
  startX: LOGICAL_WIDTH * 0.5,
  startY: LOGICAL_HEIGHT * 0.62,
  radius: 14,
  speed: 175,
};

const ROOM_LAYOUT = {
  exitDoor: { x: LOGICAL_WIDTH / 2 - 48, y: 10, width: 96, height: 38 },
  breakerBox: { x: 180, y: 14, width: 38, height: 28 },
  rug: { x: 370, y: 205, width: 220, height: 130 },
  crates: [
    { x: 72, y: 74, width: 58, height: 58, angle: -0.04 },
    { x: 138, y: 80, width: 44, height: 44, angle: 0.06 },
    { x: 82, y: 140, width: 42, height: 42, angle: 0.02 },
    { x: 818, y: 406, width: 64, height: 64, angle: -0.03 },
    { x: 760, y: 422, width: 48, height: 48, angle: 0.08 },
  ],
  barrels: [
    { x: 94, y: 416, radius: 22, rust: 0.7 },
    { x: 146, y: 438, radius: 20, rust: 0.4 },
    { x: 842, y: 162, radius: 21, rust: 0.8 },
  ],
  workbench: { x: 728, y: 72, width: 156, height: 54 },
  shelf: { x: 64, y: 240, width: 42, height: 130 },
  table: { x: 676, y: 300, width: 92, height: 58 },
  chair: { x: 636, y: 316, width: 28, height: 28 },
  pipes: [
    { x: 48, y: 188, width: 14, height: 196, vertical: true },
    { x: 898, y: 150, width: 14, height: 220, vertical: true },
    { x: 240, y: 48, width: 210, height: 12, vertical: false },
    { x: 530, y: 480, width: 220, height: 12, vertical: false },
  ],
  interiorWalls: [
    { x: 295, y: 110, width: 22, height: 150 },
    { x: 635, y: 130, width: 22, height: 155 },
    { x: 360, y: 410, width: 210, height: 22 },
  ],
};

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

// Offscreen static layer for concrete floor, cracks, stains, and damaged walls
const staticCanvas = document.createElement("canvas");
staticCanvas.width = LOGICAL_WIDTH;
staticCanvas.height = LOGICAL_HEIGHT;
const sctx = staticCanvas.getContext("2d");

const KEY_RADIUS = 10;

const KEY_SPAWN_POINTS = [
  { id: 1, x: 225, y: 115 },
  { id: 2, x: 210, y: 430 },
  { id: 3, x: 790, y: 175 },
  { id: 4, x: 710, y: 430 },
];

const LEVEL2_KEY_SPAWN_POINTS = [
  { id: 1, x: 265, y: 120 },
  { id: 2, x: 455, y: 285 },
  { id: 3, x: 675, y: 200 },
  { id: 4, x: 465, y: 455 },
];

const CREATURE_PATROL_WAYPOINTS = [
  { x: 200, y: 175 },
  { x: 480, y: 115 },
  { x: 580, y: 175 },
  { x: 580, y: 360 },
  { x: 330, y: 350 },
  { x: 200, y: 390 },
];

const MOVING_BLOCKER_CONFIGS = [
  { x: 340, y: 285, width: 36, height: 36, axis: "x", min: 340, max: 560, speed: 65, dir: 1 },
  { x: 700, y: 140, width: 36, height: 36, axis: "y", min: 140, max: 260, speed: 55, dir: 1 },
];

const gameState = {
  lastTime: 0,
  elapsed: 0,
  scale: 1,
  dustMotes: [],
  collectibleKeys: [],
  collectedKeysCount: 0,
  movingBlockers: [],
  particles: [],
  level: 1,
  score: 0,
  timeRemaining: 60,
  exitUnlocked: false,
  status: "start", // "start" | "playing" | "won" | "lost"
  dangerLevel: 0,
  uiButtons: [],
  statusMessage: "",
  statusTimer: 0,
  keys: new Set(),
  creature: {
    x: CREATURE_PATROL_WAYPOINTS[0].x,
    y: CREATURE_PATROL_WAYPOINTS[0].y,
    radius: 16,
    speed: 95,
    detectRange: 175,
    chasing: false,
    angle: 0,
    walkCycle: 0,
    patrolIndex: 1,
  },
  player: {
    x: PLAYER_CONFIG.startX,
    y: PLAYER_CONFIG.startY,
    radius: PLAYER_CONFIG.radius,
    speed: PLAYER_CONFIG.speed,
    angle: -Math.PI / 2,
    isMoving: false,
    walkCycle: 0,
    idleCycle: 0,
  },
};

// Deterministic PRNG for procedural cracks, grime, and speckles
function createRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

let audioCtx = null;
let ambienceStarted = false;

function ensureAudio() {
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return null;
    audioCtx = new AudioContext();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume();
  }
  if (!ambienceStarted) {
    ambienceStarted = true;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = "sawtooth";
    osc.frequency.value = 46;
    const filter = audioCtx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 110;
    gain.gain.value = 0.035;
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
  }
  return audioCtx;
}

function playSound(type) {
  const ctxAudio = ensureAudio();
  if (!ctxAudio) return;
  const now = ctxAudio.currentTime;
  const osc = ctxAudio.createOscillator();
  const gain = ctxAudio.createGain();
  osc.connect(gain);
  gain.connect(ctxAudio.destination);

  if (type === "key") {
    osc.type = "triangle";
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(990, now + 0.14);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.start(now);
    osc.stop(now + 0.22);
  } else if (type === "unlock") {
    osc.type = "sine";
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.25);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
    osc.start(now);
    osc.stop(now + 0.35);
  } else if (type === "caught") {
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(150, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.45);
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    osc.start(now);
    osc.stop(now + 0.48);
  } else if (type === "win") {
    osc.type = "triangle";
    osc.frequency.setValueAtTime(523.25, now);
    osc.frequency.setValueAtTime(659.25, now + 0.12);
    osc.frequency.setValueAtTime(783.99, now + 0.24);
    gain.gain.setValueAtTime(0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.start(now);
    osc.stop(now + 0.5);
  }
}

function spawnParticles(x, y, color, count = 14) {
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const speed = 40 + Math.random() * 85;
    gameState.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.45 + Math.random() * 0.25,
      maxLife: 0.7,
      color,
      size: 2 + Math.random() * 2.5,
    });
  }
}

function updateParticles(dt) {
  for (let i = gameState.particles.length - 1; i >= 0; i--) {
    const pt = gameState.particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
    if (pt.life <= 0) {
      gameState.particles.splice(i, 1);
    }
  }
}

function renderParticles() {
  for (const pt of gameState.particles) {
    const alpha = Math.max(0, pt.life / pt.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function initDustMotes() {
  const rng = createRng(90210);
  gameState.dustMotes = Array.from({ length: 34 }, () => ({
    x: BASEMENT_BOUNDS.x + rng() * BASEMENT_BOUNDS.width,
    y: BASEMENT_BOUNDS.y + rng() * BASEMENT_BOUNDS.height,
    r: 0.8 + rng() * 1.6,
    vx: (rng() - 0.5) * 6,
    vy: -2 - rng() * 5,
    alpha: 0.12 + rng() * 0.25,
  }));
}

function initCollectibleKeys(levelNum = gameState.level) {
  const spawnPoints = levelNum === 2 ? LEVEL2_KEY_SPAWN_POINTS : KEY_SPAWN_POINTS;
  gameState.collectibleKeys = spawnPoints.map((pt, index) => ({
    id: pt.id,
    x: pt.x,
    y: pt.y,
    radius: KEY_RADIUS,
    phase: index * 1.3,
  }));
  gameState.collectedKeysCount = 0;
  gameState.exitUnlocked = false;
  gameState.status = "playing";
  gameState.dangerLevel = 0;
  gameState.statusMessage = "";
  gameState.statusTimer = 0;
}

function startLevel(levelNum) {
  const p = gameState.player;
  p.x = PLAYER_CONFIG.startX;
  p.y = PLAYER_CONFIG.startY;
  p.angle = -Math.PI / 2;
  p.isMoving = false;
  p.walkCycle = 0;
  p.idleCycle = 0;
  gameState.keys.clear();
  gameState.particles = [];
  gameState.level = levelNum;
  initCollectibleKeys(levelNum);
  initCreature();
  initMovingBlockers();
  gameState.creature.speed = levelNum === 1 ? 95 : 130;
  gameState.timeRemaining = levelNum === 1 ? 60 : 45;
  const blockerMultiplier = levelNum === 1 ? 1 : 1.35;
  for (let i = 0; i < gameState.movingBlockers.length; i++) {
    gameState.movingBlockers[i].speed = MOVING_BLOCKER_CONFIGS[i].speed * blockerMultiplier;
  }
}

function resetGame() {
  gameState.score = 0;
  startLevel(1);
}

function initCreature() {
  gameState.creature.x = CREATURE_PATROL_WAYPOINTS[0].x;
  gameState.creature.y = CREATURE_PATROL_WAYPOINTS[0].y;
  gameState.creature.chasing = false;
  gameState.creature.angle = 0;
  gameState.creature.walkCycle = 0;
  gameState.creature.patrolIndex = 1;
}

function initMovingBlockers() {
  gameState.movingBlockers = MOVING_BLOCKER_CONFIGS.map((cfg) => ({ ...cfg }));
}

function updateMovingBlockers(dt) {
  for (const b of gameState.movingBlockers) {
    if (b.axis === "x") {
      b.x += b.dir * b.speed * dt;
      if (b.x >= b.max) {
        b.x = b.max;
        b.dir = -1;
      } else if (b.x <= b.min) {
        b.x = b.min;
        b.dir = 1;
      }
    } else {
      b.y += b.dir * b.speed * dt;
      if (b.y >= b.max) {
        b.y = b.max;
        b.dir = -1;
      } else if (b.y <= b.min) {
        b.y = b.min;
        b.dir = 1;
      }
    }
  }
}

function resizeCanvas() {
  const dpr = window.devicePixelRatio || 1;
  const maxWidth = window.innerWidth;
  const maxHeight = window.innerHeight;

  const scale = Math.min(maxWidth / LOGICAL_WIDTH, maxHeight / LOGICAL_HEIGHT);
  gameState.scale = scale;

  const displayWidth = Math.floor(LOGICAL_WIDTH * scale);
  const displayHeight = Math.floor(LOGICAL_HEIGHT * scale);

  canvas.style.width = `${displayWidth}px`;
  canvas.style.height = `${displayHeight}px`;

  canvas.width = Math.floor(LOGICAL_WIDTH * dpr);
  canvas.height = Math.floor(LOGICAL_HEIGHT * dpr);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function drawCrack(targetCtx, x1, y1, length, angle, segments, rng, color) {
  targetCtx.strokeStyle = color;
  targetCtx.lineWidth = 1.2;
  targetCtx.beginPath();
  targetCtx.moveTo(x1, y1);

  let cx = x1;
  let cy = y1;
  let curAngle = angle;

  for (let i = 0; i < segments; i++) {
    curAngle += (rng() - 0.5) * 0.9;
    const step = (length / segments) * (0.7 + rng() * 0.6);
    cx += Math.cos(curAngle) * step;
    cy += Math.sin(curAngle) * step;
    targetCtx.lineTo(cx, cy);

    // Occasional hairline branch
    if (rng() < 0.35 && i > 0) {
      const bx = cx + Math.cos(curAngle + (rng() - 0.5) * 1.4) * (step * 0.8);
      const by = cy + Math.sin(curAngle + (rng() - 0.5) * 1.4) * (step * 0.8);
      targetCtx.moveTo(cx, cy);
      targetCtx.lineTo(bx, by);
      targetCtx.moveTo(cx, cy);
    }
  }
  targetCtx.stroke();
}

function buildStaticEnvironment() {
  const rng = createRng(1337);

  // 1. Concrete Floor Base
  sctx.fillStyle = "#171a21";
  sctx.fillRect(
    BASEMENT_BOUNDS.x,
    BASEMENT_BOUNDS.y,
    BASEMENT_BOUNDS.width,
    BASEMENT_BOUNDS.height
  );

  // Concrete slab grid with slight per-tile tone variation
  for (let x = BASEMENT_BOUNDS.x; x < BASEMENT_BOUNDS.right; x += TILE_SIZE) {
    for (let y = BASEMENT_BOUNDS.y; y < BASEMENT_BOUNDS.bottom; y += TILE_SIZE) {
      const shade = Math.floor((rng() - 0.5) * 10);
      sctx.fillStyle = `rgb(${23 + shade}, ${26 + shade}, ${33 + shade})`;
      sctx.fillRect(x + 1, y + 1, TILE_SIZE - 2, TILE_SIZE - 2);
    }
  }

  // Expansion joints
  sctx.strokeStyle = "rgba(0, 0, 0, 0.38)";
  sctx.lineWidth = 1.5;
  for (let x = BASEMENT_BOUNDS.x; x <= BASEMENT_BOUNDS.right; x += TILE_SIZE) {
    sctx.beginPath();
    sctx.moveTo(x, BASEMENT_BOUNDS.y);
    sctx.lineTo(x, BASEMENT_BOUNDS.bottom);
    sctx.stroke();
  }
  for (let y = BASEMENT_BOUNDS.y; y <= BASEMENT_BOUNDS.bottom; y += TILE_SIZE) {
    sctx.beginPath();
    sctx.moveTo(BASEMENT_BOUNDS.x, y);
    sctx.lineTo(BASEMENT_BOUNDS.right, y);
    sctx.stroke();
  }

  // Concrete speckles & aggregate grit
  for (let i = 0; i < 1400; i++) {
    const px = BASEMENT_BOUNDS.x + rng() * BASEMENT_BOUNDS.width;
    const py = BASEMENT_BOUNDS.y + rng() * BASEMENT_BOUNDS.height;
    const light = rng() > 0.5;
    sctx.fillStyle = light ? "rgba(255,255,255,0.035)" : "rgba(0,0,0,0.18)";
    sctx.fillRect(px, py, rng() * 2 + 1, rng() * 2 + 1);
  }

  // Damp water/oil stains on concrete
  const stains = [
    { x: 250, y: 180, rx: 48, ry: 32, color: "rgba(8, 12, 16, 0.42)" },
    { x: 640, y: 170, rx: 60, ry: 38, color: "rgba(10, 14, 18, 0.36)" },
    { x: 310, y: 400, rx: 70, ry: 35, color: "rgba(18, 10, 10, 0.32)" },
    { x: 780, y: 310, rx: 44, ry: 52, color: "rgba(8, 10, 14, 0.38)" },
  ];
  for (const st of stains) {
    const grad = sctx.createRadialGradient(st.x, st.y, 4, st.x, st.y, st.rx);
    grad.addColorStop(0, st.color);
    grad.addColorStop(1, "rgba(0,0,0,0)");
    sctx.fillStyle = grad;
    sctx.beginPath();
    sctx.ellipse(st.x, st.y, st.rx, st.ry, rng() * Math.PI, 0, Math.PI * 2);
    sctx.fill();
  }

  // Floor cracks
  for (let i = 0; i < 16; i++) {
    const cx = BASEMENT_BOUNDS.x + 20 + rng() * (BASEMENT_BOUNDS.width - 40);
    const cy = BASEMENT_BOUNDS.y + 20 + rng() * (BASEMENT_BOUNDS.height - 40);
    drawCrack(sctx, cx, cy, 35 + rng() * 55, rng() * Math.PI * 2, 7, rng, "rgba(5, 7, 10, 0.65)");
  }

  // Worn, tattered basement rug
  const { rug } = ROOM_LAYOUT;
  sctx.fillStyle = "#24191e";
  sctx.fillRect(rug.x, rug.y, rug.width, rug.height);
  sctx.strokeStyle = "#3a2730";
  sctx.lineWidth = 3;
  sctx.strokeRect(rug.x + 7, rug.y + 7, rug.width - 14, rug.height - 14);
  // Frayed rug edges
  sctx.strokeStyle = "#2e2027";
  sctx.lineWidth = 1;
  for (let rx = rug.x + 4; rx < rug.x + rug.width - 4; rx += 6) {
    sctx.beginPath();
    sctx.moveTo(rx, rug.y);
    sctx.lineTo(rx + (rng() - 0.5) * 3, rug.y - 4);
    sctx.moveTo(rx, rug.y + rug.height);
    sctx.lineTo(rx + (rng() - 0.5) * 3, rug.y + rug.height + 4);
    sctx.stroke();
  }

  // 2. Damaged Perimeter Walls
  sctx.fillStyle = "#0d1015";
  // Top, Bottom, Left, Right wall bands
  sctx.fillRect(0, 0, LOGICAL_WIDTH, WALL_THICKNESS);
  sctx.fillRect(0, BASEMENT_BOUNDS.bottom, LOGICAL_WIDTH, WALL_THICKNESS);
  sctx.fillRect(0, 0, WALL_THICKNESS, LOGICAL_HEIGHT);
  sctx.fillRect(BASEMENT_BOUNDS.right, 0, WALL_THICKNESS, LOGICAL_HEIGHT);

  // Exposed brick / crumbling concrete patches on walls
  const damagePatches = [
    { x: 96, y: 12, w: 54, h: 26 },
    { x: 610, y: 14, w: 72, h: 24 },
    { x: 10, y: 140, w: 28, h: 64 },
    { x: 922, y: 260, w: 28, h: 78 },
    { x: 260, y: 502, w: 84, h: 26 },
    { x: 700, y: 504, w: 62, h: 24 },
  ];
  for (const p of damagePatches) {
    sctx.fillStyle = "#191518";
    sctx.fillRect(p.x, p.y, p.w, p.h);
    // Exposed dark bricks inside damaged plaster
    sctx.fillStyle = "#2b1d1b";
    for (let by = p.y + 3; by < p.y + p.h - 4; by += 8) {
      for (let bx = p.x + 3; bx < p.x + p.w - 8; bx += 14) {
        if (rng() > 0.25) {
          sctx.fillRect(bx + ((by % 16 === 0) ? 4 : 0), by, 10, 5);
        }
      }
    }
    sctx.strokeStyle = "#08090c";
    sctx.lineWidth = 1.5;
    sctx.strokeRect(p.x, p.y, p.w, p.h);
  }

  // Wall cracks
  drawCrack(sctx, 310, 48, 38, -Math.PI * 0.45, 5, rng, "rgba(0,0,0,0.8)");
  drawCrack(sctx, 48, 390, 34, Math.PI * 0.9, 5, rng, "rgba(0,0,0,0.8)");
  drawCrack(sctx, 912, 120, 36, 0.2, 5, rng, "rgba(0,0,0,0.8)");

  // Inner wall trim
  sctx.strokeStyle = "#252b38";
  sctx.lineWidth = 3;
  sctx.strokeRect(
    BASEMENT_BOUNDS.x - 1.5,
    BASEMENT_BOUNDS.y - 1.5,
    BASEMENT_BOUNDS.width + 3,
    BASEMENT_BOUNDS.height + 3
  );

  // Ambient occlusion shadow along inner wall perimeter
  const aoSize = 18;
  const topAO = sctx.createLinearGradient(0, BASEMENT_BOUNDS.y, 0, BASEMENT_BOUNDS.y + aoSize);
  topAO.addColorStop(0, "rgba(0,0,0,0.55)");
  topAO.addColorStop(1, "rgba(0,0,0,0)");
  sctx.fillStyle = topAO;
  sctx.fillRect(BASEMENT_BOUNDS.x, BASEMENT_BOUNDS.y, BASEMENT_BOUNDS.width, aoSize);

  const botAO = sctx.createLinearGradient(0, BASEMENT_BOUNDS.bottom, 0, BASEMENT_BOUNDS.bottom - aoSize);
  botAO.addColorStop(0, "rgba(0,0,0,0.55)");
  botAO.addColorStop(1, "rgba(0,0,0,0)");
  sctx.fillStyle = botAO;
  sctx.fillRect(BASEMENT_BOUNDS.x, BASEMENT_BOUNDS.bottom - aoSize, BASEMENT_BOUNDS.width, aoSize);

  const leftAO = sctx.createLinearGradient(BASEMENT_BOUNDS.x, 0, BASEMENT_BOUNDS.x + aoSize, 0);
  leftAO.addColorStop(0, "rgba(0,0,0,0.55)");
  leftAO.addColorStop(1, "rgba(0,0,0,0)");
  sctx.fillStyle = leftAO;
  sctx.fillRect(BASEMENT_BOUNDS.x, BASEMENT_BOUNDS.y, aoSize, BASEMENT_BOUNDS.height);

  const rightAO = sctx.createLinearGradient(BASEMENT_BOUNDS.right, 0, BASEMENT_BOUNDS.right - aoSize, 0);
  rightAO.addColorStop(0, "rgba(0,0,0,0.55)");
  rightAO.addColorStop(1, "rgba(0,0,0,0)");
  sctx.fillStyle = rightAO;
  sctx.fillRect(BASEMENT_BOUNDS.right - aoSize, BASEMENT_BOUNDS.y, aoSize, BASEMENT_BOUNDS.height);

  // Heavy reinforced Exit Door on north wall
  // Interior partition walls for narrow pathways
  for (const wall of ROOM_LAYOUT.interiorWalls) {
    sctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    sctx.fillRect(wall.x + 4, wall.y + 5, wall.width, wall.height);

    sctx.fillStyle = "#3a3f47";
    sctx.fillRect(wall.x, wall.y, wall.width, wall.height);

    sctx.strokeStyle = "#22262c";
    sctx.lineWidth = 2;
    sctx.strokeRect(wall.x, wall.y, wall.width, wall.height);
  }

  const { exitDoor } = ROOM_LAYOUT;
  sctx.fillStyle = "#2b1d17";
  sctx.fillRect(exitDoor.x, exitDoor.y, exitDoor.width, exitDoor.height);
  sctx.strokeStyle = "#4f372b";
  sctx.lineWidth = 2;
  sctx.strokeRect(exitDoor.x, exitDoor.y, exitDoor.width, exitDoor.height);
  // Metal reinforcement bars
  sctx.fillStyle = "#343b46";
  sctx.fillRect(exitDoor.x + 6, exitDoor.y + 8, exitDoor.width - 12, 4);
  sctx.fillRect(exitDoor.x + 6, exitDoor.y + exitDoor.height - 12, exitDoor.width - 12, 4);
  // Rusted padlock / handle
  sctx.fillStyle = "#b45309";
  sctx.beginPath();
  sctx.arc(exitDoor.x + exitDoor.width - 14, exitDoor.y + exitDoor.height / 2, 4, 0, Math.PI * 2);
  sctx.fill();

  // Breaker Box on north wall
  const { breakerBox } = ROOM_LAYOUT;
  sctx.fillStyle = "#28303d";
  sctx.fillRect(breakerBox.x, breakerBox.y, breakerBox.width, breakerBox.height);
  sctx.strokeStyle = "#475569";
  sctx.lineWidth = 1.5;
  sctx.strokeRect(breakerBox.x, breakerBox.y, breakerBox.width, breakerBox.height);
}

function drawCastShadow(cx, cy, w, h) {
  const dx = cx - LIGHT_SOURCE.x;
  const dy = cy - LIGHT_SOURCE.y;
  const dist = Math.hypot(dx, dy) || 1;
  const offset = Math.min(18, 6 + dist * 0.03);
  const sx = (dx / dist) * offset;
  const sy = (dy / dist) * offset;

  ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
  ctx.fillRect(cx - w / 2 + sx, cy - h / 2 + sy, w, h);
}

function renderRoomLayout() {
  // Pipes along walls
  for (const pipe of ROOM_LAYOUT.pipes) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.4)";
    ctx.fillRect(pipe.x + 3, pipe.y + 3, pipe.width, pipe.height);

    ctx.fillStyle = "#3b424c";
    ctx.fillRect(pipe.x, pipe.y, pipe.width, pipe.height);

    // Rust & highlight streak
    ctx.fillStyle = "#5c3424";
    if (pipe.vertical) {
      ctx.fillRect(pipe.x + 2, pipe.y + 24, pipe.width - 4, 18);
      ctx.fillRect(pipe.x + 2, pipe.y + pipe.height - 42, pipe.width - 4, 22);
      // Pipe flanges
      ctx.fillStyle = "#525b68";
      ctx.fillRect(pipe.x - 2, pipe.y + 40, pipe.width + 4, 5);
      ctx.fillRect(pipe.x - 2, pipe.y + pipe.height - 50, pipe.width + 4, 5);
    } else {
      ctx.fillRect(pipe.x + 30, pipe.y + 2, 24, pipe.height - 4);
      ctx.fillStyle = "#525b68";
      ctx.fillRect(pipe.x + 60, pipe.y - 2, 5, pipe.height + 4);
      ctx.fillRect(pipe.x + pipe.width - 65, pipe.y - 2, 5, pipe.height + 4);
    }
  }

  // Metal shelving unit (left wall)
  const { shelf } = ROOM_LAYOUT;
  drawCastShadow(shelf.x + shelf.width / 2, shelf.y + shelf.height / 2, shelf.width, shelf.height);
  ctx.fillStyle = "#262c36";
  ctx.fillRect(shelf.x, shelf.y, shelf.width, shelf.height);
  ctx.strokeStyle = "#475161";
  ctx.lineWidth = 2;
  ctx.strokeRect(shelf.x, shelf.y, shelf.width, shelf.height);
  for (let sy = shelf.y + 32; sy < shelf.y + shelf.height; sy += 32) {
    ctx.beginPath();
    ctx.moveTo(shelf.x, sy);
    ctx.lineTo(shelf.x + shelf.width, sy);
    ctx.stroke();
  }

  // Wooden crates with cast shadows
  for (const crate of ROOM_LAYOUT.crates) {
    const cx = crate.x + crate.width / 2;
    const cy = crate.y + crate.height / 2;
    drawCastShadow(cx, cy, crate.width, crate.height);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(crate.angle || 0);
    const hw = crate.width / 2;
    const hh = crate.height / 2;

    ctx.fillStyle = "#3f2d20";
    ctx.fillRect(-hw, -hh, crate.width, crate.height);
    ctx.strokeStyle = "#5e4430";
    ctx.lineWidth = 2;
    ctx.strokeRect(-hw, -hh, crate.width, crate.height);

    // Plank & diagonal brace
    ctx.beginPath();
    ctx.moveTo(-hw + 4, -hh + 4);
    ctx.lineTo(hw - 4, hh - 4);
    ctx.moveTo(-hw + 4, hh - 4);
    ctx.lineTo(hw - 4, -hh + 4);
    ctx.stroke();
    ctx.restore();
  }

  // Rusted metal barrels
  for (const b of ROOM_LAYOUT.barrels) {
    const dx = b.x - LIGHT_SOURCE.x;
    const dy = b.y - LIGHT_SOURCE.y;
    const dist = Math.hypot(dx, dy) || 1;
    ctx.fillStyle = "rgba(0, 0, 0, 0.48)";
    ctx.beginPath();
    ctx.arc(b.x + (dx / dist) * 10, b.y + (dy / dist) * 10, b.radius, 0, Math.PI * 2);
    ctx.fill();

    // Barrel body
    ctx.fillStyle = "#2d3742";
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
    ctx.fill();

    // Rust patch
    ctx.fillStyle = `rgba(120, 53, 15, ${b.rust * 0.65})`;
    ctx.beginPath();
    ctx.arc(b.x - 4, b.y + 3, b.radius * 0.55, 0, Math.PI * 2);
    ctx.fill();

    // Rim
    ctx.strokeStyle = "#4b5563";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.radius - 1, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Workbench
  const { workbench } = ROOM_LAYOUT;
  drawCastShadow(
    workbench.x + workbench.width / 2,
    workbench.y + workbench.height / 2,
    workbench.width,
    workbench.height
  );
  ctx.fillStyle = "#36271e";
  ctx.fillRect(workbench.x, workbench.y, workbench.width, workbench.height);
  ctx.strokeStyle = "#523c2e";
  ctx.lineWidth = 2;
  ctx.strokeRect(workbench.x, workbench.y, workbench.width, workbench.height);
  // Clutter on workbench (tools/metal plate)
  ctx.fillStyle = "#4b5563";
  ctx.fillRect(workbench.x + 18, workbench.y + 14, 28, 16);
  ctx.fillStyle = "#78350f";
  ctx.fillRect(workbench.x + 92, workbench.y + 18, 34, 8);

  // Old wooden table & chair
  const { table, chair } = ROOM_LAYOUT;
  drawCastShadow(table.x + table.width / 2, table.y + table.height / 2, table.width, table.height);
  ctx.fillStyle = "#33251d";
  ctx.fillRect(table.x, table.y, table.width, table.height);
  ctx.strokeStyle = "#4d382c";
  ctx.lineWidth = 2;
  ctx.strokeRect(table.x, table.y, table.width, table.height);

  drawCastShadow(chair.x + chair.width / 2, chair.y + chair.height / 2, chair.width, chair.height);
  ctx.fillStyle = "#2b1f18";
  ctx.fillRect(chair.x, chair.y, chair.width, chair.height);
  ctx.strokeStyle = "#443227";
  ctx.strokeRect(chair.x, chair.y, chair.width, chair.height);
}

function renderLighting() {
  // Erratic horror-style bulb flicker
  const t = gameState.elapsed;
  const flickerWave =
    Math.sin(t * 7.3) * 0.015 +
    Math.sin(t * 23.7) * 0.01 +
    (Math.sin(t * 53) > 0.96 ? -0.08 : 0);

  // Main overhead warm-sickly tungsten pool
  const grad = ctx.createRadialGradient(
    LIGHT_SOURCE.x,
    LIGHT_SOURCE.y,
    30,
    LIGHT_SOURCE.x,
    LIGHT_SOURCE.y,
    470
  );
  grad.addColorStop(0, `rgba(255, 225, 160, ${(0.11 + flickerWave).toFixed(3)})`);
  grad.addColorStop(0.45, "rgba(18, 22, 30, 0.28)");
  grad.addColorStop(1, "rgba(3, 4, 7, 0.84)");

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  // Subtle breaker-box red/amber indicator glow
  const { breakerBox } = ROOM_LAYOUT;
  const ledPulse = 0.35 + 0.25 * Math.sin(t * 3.2);
  ctx.fillStyle = `rgba(220, 38, 38, ${ledPulse.toFixed(2)})`;
  ctx.beginPath();
  ctx.arc(breakerBox.x + breakerBox.width - 7, breakerBox.y + 8, 2.5, 0, Math.PI * 2);
  ctx.fill();

  // Drifting dust motes in the light cone
  for (let i = gameState.collectibleKeys.length - 1; i >= 0; i--) {
    const keyItem = gameState.collectibleKeys[i];
    const dist = Math.hypot(p.x - keyItem.x, p.y - keyItem.y);
    if (dist < p.radius + keyItem.radius) {
      gameState.collectibleKeys.splice(i, 1);
      gameState.collectedKeysCount += 1;
      gameState.score += 100;
      spawnParticles(keyItem.x, keyItem.y, "#f4cf6a", 14);
      playSound("key");
      if (gameState.collectedKeysCount >= KEY_SPAWN_POINTS.length) {
        gameState.exitUnlocked = true;
        gameState.statusMessage = "All keys collected! Exit door unlocked.";
        gameState.statusTimer = 3.0;
        playSound("unlock");
      }
    }
  }

  // Interior partition walls for narrow pathways
  for (const wall of ROOM_LAYOUT.interiorWalls) {
    sctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    sctx.fillRect(wall.x + 4, wall.y + 5, wall.width, wall.height);

    sctx.fillStyle = "#3a3f47";
    sctx.fillRect(wall.x, wall.y, wall.width, wall.height);

    sctx.strokeStyle = "#22262c";
    sctx.lineWidth = 2;
    sctx.strokeRect(wall.x, wall.y, wall.width, wall.height);
  }

  const { exitDoor } = ROOM_LAYOUT;
  const nearExitX = p.x >= exitDoor.x - 10 && p.x <= exitDoor.x + exitDoor.width + 10;
  const nearExitY = p.y <= BASEMENT_BOUNDS.y + p.radius + 14;
  if (nearExitX && nearExitY) {
    if (gameState.exitUnlocked) {
      gameState.status = "won";
      const timeBonus = Math.ceil(gameState.timeRemaining) * 10;
      gameState.score += 500 + timeBonus;
      gameState.statusMessage =
        gameState.level === 1 ? "Level 1 Complete!" : "You escaped the basement!";
      gameState.statusTimer = 0;
      spawnParticles(p.x, p.y, "#48d178", 22);
      playSound("win");
    } else {
      gameState.statusMessage = `Door locked (${gameState.collectedKeysCount}/${KEY_SPAWN_POINTS.length} keys)`;
      gameState.statusTimer = 1.5;
    }
  }

  updateMovingBlockers(dt);
  const pushedPos = resolvePlayerCollisions(p.x, p.y, p.radius);
  p.x = pushedPos.x;
  p.y = pushedPos.y;

  updateCreature(dt);

  const c = gameState.creature;
  const creatureDist = Math.hypot(p.x - c.x, p.y - c.y);
  const proximityRange = 140;
  gameState.dangerLevel =
    creatureDist < proximityRange
      ? Math.max(0, Math.min(1, 1 - (creatureDist - (p.radius + c.radius)) / (proximityRange - (p.radius + c.radius))))
      : 0;

  if (creatureDist < p.radius + c.radius) {
    gameState.status = "lost";
    gameState.statusMessage = "Caught by the creature!";
    gameState.statusTimer = 0;
    playSound("caught");
  }

  updateParticles(dt);

  for (const m of gameState.dustMotes) {
    const dist = Math.hypot(m.x - LIGHT_SOURCE.x, m.y - LIGHT_SOURCE.y);
    if (dist < 260) {
      const fade = 1 - dist / 260;
      ctx.fillStyle = `rgba(255, 235, 195, ${(m.alpha * fade).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function resolvePlayerCollisions(nx, ny, radius) {
  let x = Math.max(BASEMENT_BOUNDS.x + radius, Math.min(BASEMENT_BOUNDS.right - radius, nx));
  let y = Math.max(BASEMENT_BOUNDS.y + radius, Math.min(BASEMENT_BOUNDS.bottom - radius, ny));

  const solids = [
    ...ROOM_LAYOUT.crates,
    ROOM_LAYOUT.workbench,
    ROOM_LAYOUT.shelf,
    ROOM_LAYOUT.table,
    ROOM_LAYOUT.chair,
    ...ROOM_LAYOUT.interiorWalls,
    ...gameState.movingBlockers,
  ];

  for (const rect of solids) {
    const closestX = Math.max(rect.x, Math.min(x, rect.x + rect.width));
    const closestY = Math.max(rect.y, Math.min(y, rect.y + rect.height));
    const dx = x - closestX;
    const dy = y - closestY;
    const distSq = dx * dx + dy * dy;

    if (distSq < radius * radius) {
      const dist = Math.sqrt(distSq) || 0.001;
      const overlap = radius - dist;
      x += (dx / dist) * overlap;
      y += (dy / dist) * overlap;
    }
  }

  for (const b of ROOM_LAYOUT.barrels) {
    const dx = x - b.x;
    const dy = y - b.y;
    const minDist = radius + b.radius;
    const distSq = dx * dx + dy * dy;
    if (distSq < minDist * minDist) {
      const dist = Math.sqrt(distSq) || 0.001;
      const overlap = minDist - dist;
      x += (dx / dist) * overlap;
      y += (dy / dist) * overlap;
    }
  }

  return { x, y };
}

function renderPlayer() {
  const p = gameState.player;
  const breath = p.isMoving ? 0 : Math.sin(p.idleCycle * 2.6) * 0.8;
  const stride = p.isMoving ? Math.sin(p.walkCycle) : 0;
  const sway = p.isMoving ? Math.cos(p.walkCycle) * 1.2 : 0;

  // Player cast shadow
  const dx = p.x - LIGHT_SOURCE.x;
  const dy = p.y - LIGHT_SOURCE.y;
  const dist = Math.hypot(dx, dy) || 1;
  ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
  ctx.beginPath();
  ctx.ellipse(
    p.x + (dx / dist) * 8,
    p.y + (dy / dist) * 8,
    p.radius + 2,
    p.radius - 1,
    0,
    0,
    Math.PI * 2
  );
  ctx.fill();

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(p.angle);

  // Feet (animated during walk)
  ctx.fillStyle = "#18181b";
  ctx.beginPath();
  ctx.ellipse(stride * 5, -6, 5, 3.5, 0, 0, Math.PI * 2);
  ctx.ellipse(-stride * 5, 6, 5, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Torso / dark jacket
  ctx.fillStyle = "#2b3a4a";
  ctx.beginPath();
  ctx.ellipse(0, sway * 0.5, 9 + breath * 0.4, 13 + breath * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#111827";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Arms
  ctx.fillStyle = "#374151";
  ctx.beginPath();
  ctx.ellipse(3 - stride * 3, -11, 5, 3, 0.2, 0, Math.PI * 2);
  ctx.ellipse(4 + stride * 3, 11, 5, 3, -0.2, 0, Math.PI * 2);
  ctx.fill();

  // Handheld flashlight in right hand
  ctx.fillStyle = "#9ca3af";
  ctx.fillRect(7 + stride * 2, 8, 7, 3);

  // Head
  ctx.fillStyle = "#d6b89c";
  ctx.beginPath();
  ctx.arc(2, 0, 7.5, 0, Math.PI * 2);
  ctx.fill();

  // Hair / hood
  ctx.fillStyle = "#1f2937";
  ctx.beginPath();
  ctx.arc(0, 0, 7.8, Math.PI * 0.55, Math.PI * 1.45);
  ctx.fill();

  ctx.restore();
}

function updateCreature(dt) {
  const c = gameState.creature;
  const p = gameState.player;
  const distToPlayer = Math.hypot(p.x - c.x, p.y - c.y);

  if (distToPlayer < c.detectRange) {
    c.chasing = true;
    const nx = (p.x - c.x) / (distToPlayer || 1);
    const ny = (p.y - c.y) / (distToPlayer || 1);
    const chaseSpeed = c.speed * 1.22;
    c.x += nx * chaseSpeed * dt;
    c.y += ny * chaseSpeed * dt;
    c.angle = Math.atan2(ny, nx);
    c.walkCycle += dt * 9.5;
    return;
  }

  c.chasing = false;
  const target = CREATURE_PATROL_WAYPOINTS[c.patrolIndex];
  const dx = target.x - c.x;
  const dy = target.y - c.y;
  const dist = Math.hypot(dx, dy);

  if (dist < 6) {
    c.patrolIndex = (c.patrolIndex + 1) % CREATURE_PATROL_WAYPOINTS.length;
  } else {
    const nx = dx / dist;
    const ny = dy / dist;
    c.x += nx * c.speed * dt;
    c.y += ny * c.speed * dt;
    c.angle = Math.atan2(ny, nx);
    c.walkCycle += dt * 7;
  }
}

function update(dt) {
  gameState.elapsed += dt;
  if (gameState.statusTimer > 0) {
    gameState.statusTimer = Math.max(0, gameState.statusTimer - dt);
  }

  if (gameState.status !== "playing") {
    return;
  }

  gameState.timeRemaining = Math.max(0, gameState.timeRemaining - dt);
  if (gameState.timeRemaining <= 0) {
    gameState.status = "lost";
    gameState.statusMessage = "Time's up!";
    gameState.statusTimer = 0;
    return;
  }

  const p = gameState.player;
  let moveX = 0;
  let moveY = 0;

  if (gameState.keys.has("KeyW") || gameState.keys.has("ArrowUp")) moveY -= 1;
  if (gameState.keys.has("KeyS") || gameState.keys.has("ArrowDown")) moveY += 1;
  if (gameState.keys.has("KeyA") || gameState.keys.has("ArrowLeft")) moveX -= 1;
  if (gameState.keys.has("KeyD") || gameState.keys.has("ArrowRight")) moveX += 1;

  if (moveX !== 0 || moveY !== 0) {
    const len = Math.hypot(moveX, moveY);
    moveX /= len;
    moveY /= len;

    const nextPos = resolvePlayerCollisions(
      p.x + moveX * p.speed * dt,
      p.y + moveY * p.speed * dt,
      p.radius
    );
    p.x = nextPos.x;
    p.y = nextPos.y;
    p.angle = Math.atan2(moveY, moveX);
    p.isMoving = true;
    p.walkCycle += dt * 11;
  } else {
    p.isMoving = false;
    p.idleCycle += dt;
  }

  for (let i = gameState.collectibleKeys.length - 1; i >= 0; i--) {
    const keyItem = gameState.collectibleKeys[i];
    const dist = Math.hypot(p.x - keyItem.x, p.y - keyItem.y);
    if (dist < p.radius + keyItem.radius) {
      gameState.collectibleKeys.splice(i, 1);
      gameState.collectedKeysCount += 1;
      gameState.score += 100;
      spawnParticles(keyItem.x, keyItem.y, "#f4cf6a", 14);
      playSound("key");
      if (gameState.collectedKeysCount >= KEY_SPAWN_POINTS.length) {
        gameState.exitUnlocked = true;
        gameState.statusMessage = "All keys collected! Exit door unlocked.";
        gameState.statusTimer = 3.0;
        playSound("unlock");
      }
    }
  }

  // Interior partition walls for narrow pathways
  for (const wall of ROOM_LAYOUT.interiorWalls) {
    sctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    sctx.fillRect(wall.x + 4, wall.y + 5, wall.width, wall.height);

    sctx.fillStyle = "#3a3f47";
    sctx.fillRect(wall.x, wall.y, wall.width, wall.height);

    sctx.strokeStyle = "#22262c";
    sctx.lineWidth = 2;
    sctx.strokeRect(wall.x, wall.y, wall.width, wall.height);
  }

  const { exitDoor } = ROOM_LAYOUT;
  const nearExitX = p.x >= exitDoor.x - 10 && p.x <= exitDoor.x + exitDoor.width + 10;
  const nearExitY = p.y <= BASEMENT_BOUNDS.y + p.radius + 14;
  if (nearExitX && nearExitY) {
    if (gameState.exitUnlocked) {
      gameState.status = "won";
      const timeBonus = Math.ceil(gameState.timeRemaining) * 10;
      gameState.score += 500 + timeBonus;
      gameState.statusMessage =
        gameState.level === 1 ? "Level 1 Complete!" : "You escaped the basement!";
      gameState.statusTimer = 0;
      spawnParticles(p.x, p.y, "#48d178", 22);
      playSound("win");
    } else {
      gameState.statusMessage = `Door locked (${gameState.collectedKeysCount}/${KEY_SPAWN_POINTS.length} keys)`;
      gameState.statusTimer = 1.5;
    }
  }

  updateMovingBlockers(dt);
  const pushedPos = resolvePlayerCollisions(p.x, p.y, p.radius);
  p.x = pushedPos.x;
  p.y = pushedPos.y;

  updateCreature(dt);

  const c = gameState.creature;
  const creatureDist = Math.hypot(p.x - c.x, p.y - c.y);
  const proximityRange = 140;
  gameState.dangerLevel =
    creatureDist < proximityRange
      ? Math.max(0, Math.min(1, 1 - (creatureDist - (p.radius + c.radius)) / (proximityRange - (p.radius + c.radius))))
      : 0;

  if (creatureDist < p.radius + c.radius) {
    gameState.status = "lost";
    gameState.statusMessage = "Caught by the creature!";
    gameState.statusTimer = 0;
    playSound("caught");
  }

  updateParticles(dt);

  for (const m of gameState.dustMotes) {
    m.x += m.vx * dt;
    m.y += m.vy * dt;
    if (m.y < BASEMENT_BOUNDS.y) {
      m.y = BASEMENT_BOUNDS.bottom;
    }
    if (m.x < BASEMENT_BOUNDS.x) {
      m.x = BASEMENT_BOUNDS.right;
    } else if (m.x > BASEMENT_BOUNDS.right) {
      m.x = BASEMENT_BOUNDS.x;
    }
  }
}

function renderCollectibleKeys() {
  for (const keyItem of gameState.collectibleKeys) {
    const bob = Math.sin(gameState.elapsed * 3.2 + keyItem.phase) * 2.2;
    const kx = keyItem.x;
    const ky = keyItem.y + bob;

    ctx.save();
    ctx.translate(kx, ky);
    ctx.rotate(-0.35);

    // Subtle floor shadow
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.beginPath();
    ctx.ellipse(0, 7 - bob, 9, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft golden glow
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 16);
    glow.addColorStop(0, "rgba(255, 215, 95, 0.38)");
    glow.addColorStop(1, "rgba(255, 215, 95, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fill();

    // Key bow (ring)
    ctx.strokeStyle = "#e6b84c";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(-5, 0, 4.2, 0, Math.PI * 2);
    ctx.stroke();

    // Key shaft & teeth
    ctx.strokeStyle = "#f4cf6a";
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-0.5, 0);
    ctx.lineTo(9.5, 0);
    ctx.moveTo(6, 0);
    ctx.lineTo(6, 3.5);
    ctx.moveTo(9, 0);
    ctx.lineTo(9, 4.2);
    ctx.stroke();

    ctx.restore();
  }
}

function renderExitDoor() {
  // Interior partition walls for narrow pathways
  for (const wall of ROOM_LAYOUT.interiorWalls) {
    sctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    sctx.fillRect(wall.x + 4, wall.y + 5, wall.width, wall.height);

    sctx.fillStyle = "#3a3f47";
    sctx.fillRect(wall.x, wall.y, wall.width, wall.height);

    sctx.strokeStyle = "#22262c";
    sctx.lineWidth = 2;
    sctx.strokeRect(wall.x, wall.y, wall.width, wall.height);
  }

  const { exitDoor } = ROOM_LAYOUT;
  const cx = exitDoor.x + exitDoor.width / 2;
  const cy = exitDoor.y + exitDoor.height / 2;

  ctx.save();
  if (gameState.exitUnlocked) {
    const glow = ctx.createRadialGradient(cx, cy + 16, 4, cx, cy + 16, 68);
    glow.addColorStop(0, "rgba(92, 224, 138, 0.38)");
    glow.addColorStop(1, "rgba(92, 224, 138, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy + 16, 68, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#48d178";
    ctx.beginPath();
    ctx.arc(exitDoor.x + 14, cy, 4, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = "#d9534f";
    ctx.beginPath();
    ctx.arc(exitDoor.x + 14, cy, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function renderHud() {
  ctx.save();
  ctx.font = "600 14px system-ui, -apple-system, sans-serif";
  const timeSec = Math.ceil(gameState.timeRemaining);
  const totalKeys = KEY_SPAWN_POINTS.length;
  const remainingKeys = totalKeys - gameState.collectedKeysCount;
  const hudText = `Level: ${gameState.level}  |  Keys: ${gameState.collectedKeysCount}/${totalKeys} (${remainingKeys} left)  |  Score: ${gameState.score}  |  Time: ${timeSec}s`;
  const hudW = ctx.measureText(hudText).width + 24;
  ctx.fillStyle = "rgba(18, 20, 24, 0.72)";
  ctx.fillRect(16, 12, hudW, 28);
  ctx.strokeStyle = timeSec <= 10 ? "#d9534f" : "rgba(255, 255, 255, 0.14)";
  ctx.lineWidth = 1;
  ctx.strokeRect(16, 12, hudW, 28);

  ctx.fillStyle = timeSec <= 10 ? "#ff6b6b" : "#f4cf6a";
  ctx.textBaseline = "middle";
  ctx.fillText(hudText, 28, 26);

  // Training environment controls & objective guide
  ctx.font = "500 12px system-ui, -apple-system, sans-serif";
  const guideText = "WASD / Arrows: Move  |  Collect 4 Keys  |  Avoid Creature  |  Reach Top Exit";
  const guideW = ctx.measureText(guideText).width + 28;
  const guideX = (LOGICAL_WIDTH - guideW) / 2;
  const guideY = LOGICAL_HEIGHT - 34;
  ctx.fillStyle = "rgba(18, 20, 24, 0.72)";
  ctx.fillRect(guideX, guideY, guideW, 24);
  ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
  ctx.strokeRect(guideX, guideY, guideW, 24);
  ctx.fillStyle = "#cfd6e0";
  ctx.textAlign = "center";
  ctx.fillText(guideText, LOGICAL_WIDTH / 2, guideY + 12);
  ctx.textAlign = "left";

  if (gameState.status === "start") {
    ctx.fillStyle = "rgba(8, 10, 14, 0.82)";
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

    const panelW = 420;
    const panelH = 210;
    const px = (LOGICAL_WIDTH - panelW) / 2;
    const py = (LOGICAL_HEIGHT - panelH) / 2;

    ctx.fillStyle = "rgba(18, 21, 28, 0.95)";
    ctx.fillRect(px, py, panelW, panelH);
    ctx.strokeStyle = "#e6b84c";
    ctx.lineWidth = 2;
    ctx.strokeRect(px, py, panelW, panelH);

    ctx.fillStyle = "#f4cf6a";
    ctx.font = "700 28px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("BASEMENT ESCAPE", LOGICAL_WIDTH / 2, py + 46);

    ctx.fillStyle = "#cfd6e0";
    ctx.font = "400 14px system-ui, -apple-system, sans-serif";
    ctx.fillText("Collect all 4 keys, avoid the creature, and reach the exit.", LOGICAL_WIDTH / 2, py + 86);
    ctx.fillText("Move with WASD or Arrow Keys before time runs out.", LOGICAL_WIDTH / 2, py + 110);

    const btnW = 170;
    const btnH = 40;
    const btnX = (LOGICAL_WIDTH - btnW) / 2;
    const btnY = py + 142;
    ctx.fillStyle = "#e6b84c";
    ctx.fillRect(btnX, btnY, btnW, btnH);
    ctx.fillStyle = "#12151c";
    ctx.font = "700 15px system-ui, -apple-system, sans-serif";
    ctx.fillText("Start Game", LOGICAL_WIDTH / 2, btnY + btnH / 2);

    gameState.uiButtons = [
      { x: btnX, y: btnY, width: btnW, height: btnH, action: () => resetGame() },
    ];
    ctx.restore();
    return;
  }

  gameState.uiButtons = [];

  if (gameState.dangerLevel > 0 && gameState.status === "playing") {
    ctx.fillStyle = `rgba(160, 18, 24, ${0.22 * gameState.dangerLevel})`;
    ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  }

  const isEnded = gameState.status === "won" || gameState.status === "lost";
  if (isEnded || gameState.statusTimer > 0) {
    const msg = gameState.statusMessage;
    ctx.font = "700 22px system-ui, -apple-system, sans-serif";
    const textWidth = ctx.measureText(msg).width;
    const boxW = isEnded ? Math.max(textWidth + 60, 340) : textWidth + 36;
    const boxH = isEnded ? 148 : 40;
    const bx = (LOGICAL_WIDTH - boxW) / 2;
    const by = isEnded ? LOGICAL_HEIGHT / 2 - boxH / 2 : 62;

    ctx.fillStyle = "rgba(12, 14, 18, 0.92)";
    ctx.fillRect(bx, by, boxW, boxH);
    ctx.strokeStyle =
      gameState.status === "lost"
        ? "#d9534f"
        : gameState.exitUnlocked
        ? "#48d178"
        : "#e6b84c";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, by, boxW, boxH);

    ctx.fillStyle = "#f5f7fa";
    ctx.textAlign = "center";
    ctx.fillText(msg, LOGICAL_WIDTH / 2, by + (isEnded ? 34 : boxH / 2));

    if (isEnded) {
      ctx.font = "500 14px system-ui, -apple-system, sans-serif";
      ctx.fillStyle = "#b8c0cc";
      ctx.fillText(
        `Level ${gameState.level}  |  Total Score: ${gameState.score}`,
        LOGICAL_WIDTH / 2,
        by + 64
      );

      const buttons = [];
      if (gameState.status === "won" && gameState.level === 1) {
        buttons.push({ label: "Next: Level 2", action: () => startLevel(2), primary: true });
        buttons.push({ label: "Restart Level 1", action: () => startLevel(1), primary: false });
      } else {
        buttons.push({
          label: `Restart Level ${gameState.level}`,
          action: () => startLevel(gameState.level),
          primary: true,
        });
        if (gameState.level > 1) {
          buttons.push({ label: "Restart Level 1", action: () => resetGame(), primary: false });
        }
      }

      const btnW = 136;
      const btnH = 34;
      const gap = 14;
      const totalBtnW = buttons.length * btnW + (buttons.length - 1) * gap;
      let startX = (LOGICAL_WIDTH - totalBtnW) / 2;
      const btnY = by + 92;

      for (const b of buttons) {
        ctx.fillStyle = b.primary ? "#e6b84c" : "#2a303b";
        ctx.fillRect(startX, btnY, btnW, btnH);
        ctx.strokeStyle = b.primary ? "#f4cf6a" : "#4b5563";
        ctx.lineWidth = 1;
        ctx.strokeRect(startX, btnY, btnW, btnH);

        ctx.fillStyle = b.primary ? "#12151c" : "#f5f7fa";
        ctx.font = "600 13px system-ui, -apple-system, sans-serif";
        ctx.fillText(b.label, startX + btnW / 2, btnY + btnH / 2);

        gameState.uiButtons.push({
          x: startX,
          y: btnY,
          width: btnW,
          height: btnH,
          action: b.action,
        });
        startX += btnW + gap;
      }
    }
  }
  ctx.restore();
}

function renderCreature() {
  const c = gameState.creature;
  const sway = Math.sin(c.walkCycle) * 2.2;
  const twitch = Math.sin(gameState.elapsed * 14) * 0.06;

  ctx.save();
  ctx.translate(c.x, c.y);

  // Ground shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.5)";
  ctx.beginPath();
  ctx.ellipse(0, 6, 17, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(c.angle + twitch);

  // Eerie dark-red aura
  const auraRadius = c.chasing ? 32 : 26;
  const aura = ctx.createRadialGradient(0, 0, 4, 0, 0, auraRadius);
  aura.addColorStop(0, c.chasing ? "rgba(210, 30, 35, 0.52)" : "rgba(140, 20, 25, 0.35)");
  aura.addColorStop(1, "rgba(140, 20, 25, 0)");
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, auraRadius, 0, Math.PI * 2);
  ctx.fill();

  // Animated reaching limbs
  ctx.strokeStyle = "#1c1417";
  ctx.lineWidth = 4;
  ctx.lineCap = "round";
  for (const side of [-1, 1]) {
    const reach = Math.sin(c.walkCycle + (side === 1 ? Math.PI : 0)) * 5;
    ctx.beginPath();
    ctx.moveTo(2, side * 9);
    ctx.lineTo(13 + reach, side * (13 + sway * 0.3));
    ctx.stroke();
  }

  // Hunched body
  ctx.fillStyle = "#181316";
  ctx.beginPath();
  ctx.ellipse(-2, 0, 14, 12 + Math.sin(c.walkCycle * 2) * 0.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#3b1c22";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Head
  ctx.fillStyle = "#241b1e";
  ctx.beginPath();
  ctx.arc(7, sway * 0.25, 8.5, 0, Math.PI * 2);
  ctx.fill();

  // Glowing eyes
  ctx.fillStyle = "#ff3b30";
  ctx.beginPath();
  ctx.arc(11, -3 + sway * 0.25, 2.1, 0, Math.PI * 2);
  ctx.arc(11, 3 + sway * 0.25, 2.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function renderMovingBlockers() {
  for (const b of gameState.movingBlockers) {
    ctx.save();
    ctx.fillStyle = "rgba(0, 0, 0, 0.35)";
    ctx.fillRect(b.x + 3, b.y + 4, b.width, b.height);

    ctx.fillStyle = "#4b3b2b";
    ctx.fillRect(b.x, b.y, b.width, b.height);

    ctx.strokeStyle = "#d99b26";
    ctx.lineWidth = 2;
    ctx.strokeRect(b.x + 1, b.y + 1, b.width - 2, b.height - 2);

    ctx.strokeStyle = "#8a6820";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(b.x + 6, b.y + 6);
    ctx.lineTo(b.x + b.width - 6, b.y + b.height - 6);
    ctx.moveTo(b.x + b.width - 6, b.y + 6);
    ctx.lineTo(b.x + 6, b.y + b.height - 6);
    ctx.stroke();
    ctx.restore();
  }
}

function render() {
  ctx.drawImage(staticCanvas, 0, 0);
  renderRoomLayout();
  renderMovingBlockers();
  renderExitDoor();
  renderCollectibleKeys();
  renderCreature();
  renderPlayer();
  renderParticles();
  renderLighting();
  renderHud();
}

function gameLoop(timestamp) {
  if (!gameState.lastTime) {
    gameState.lastTime = timestamp;
  }

  const dt = Math.min((timestamp - gameState.lastTime) / 1000, 0.1);
  gameState.lastTime = timestamp;

  update(dt);
  render();

  requestAnimationFrame(gameLoop);
}

function init() {
  buildStaticEnvironment();
  initDustMotes();
  initCollectibleKeys();
  initCreature();
  initMovingBlockers();
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);
  window.addEventListener("keydown", (e) => {
    ensureAudio();
    if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) {
      e.preventDefault();
    }
    if (gameState.status === "start" && (e.code === "Enter" || e.code === "Space")) {
      resetGame();
      return;
    }
    if (gameState.status !== "playing" && (e.code === "KeyR" || e.code === "Enter")) {
      if (e.code === "Enter" && gameState.status === "won" && gameState.level === 1) {
        startLevel(2);
      } else {
        startLevel(gameState.level);
      }
      return;
    }
    gameState.keys.add(e.code);
  });
  canvas.addEventListener("click", (e) => {
    ensureAudio();
    const rect = canvas.getBoundingClientRect();
    const cx = ((e.clientX - rect.left) / rect.width) * LOGICAL_WIDTH;
    const cy = ((e.clientY - rect.top) / rect.height) * LOGICAL_HEIGHT;
    for (const btn of gameState.uiButtons) {
      if (cx >= btn.x && cx <= btn.x + btn.width && cy >= btn.y && cy <= btn.y + btn.height) {
        btn.action();
        break;
      }
    }
  });
  window.addEventListener("keyup", (e) => {
    gameState.keys.delete(e.code);
  });
  window.addEventListener("blur", () => {
    gameState.keys.clear();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      gameState.keys.clear();
    }
  });
  requestAnimationFrame(gameLoop);
}

init();
