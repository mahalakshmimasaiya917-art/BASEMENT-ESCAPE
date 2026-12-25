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

const ROOM_LAYOUT = {
  exitDoor: { x: LOGICAL_WIDTH / 2 - 44, y: 12, width: 88, height: 36 },
  crates: [
    { x: 76, y: 80, width: 56, height: 56 },
    { x: 140, y: 84, width: 44, height: 44 },
    { x: 816, y: 404, width: 64, height: 64 },
  ],
  workbench: { x: 740, y: 76, width: 140, height: 52 },
  rug: { x: 380, y: 210, width: 200, height: 120 },
  pipes: [
    { x: 48, y: 200, width: 14, height: 180 },
    { x: 898, y: 160, width: 14, height: 200 },
  ],
};

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");

const gameState = {
  lastTime: 0,
  elapsed: 0,
  scale: 1,
};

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

function update(dt) {
  gameState.elapsed += dt;
}

function renderFloor() {
  ctx.fillStyle = "#1c202b";
  ctx.fillRect(
    BASEMENT_BOUNDS.x,
    BASEMENT_BOUNDS.y,
    BASEMENT_BOUNDS.width,
    BASEMENT_BOUNDS.height
  );

  // Subtle concrete tile grid
  ctx.strokeStyle = "rgba(255, 255, 255, 0.04)";
  ctx.lineWidth = 1;
  for (let x = BASEMENT_BOUNDS.x; x <= BASEMENT_BOUNDS.right; x += TILE_SIZE) {
    ctx.beginPath();
    ctx.moveTo(x, BASEMENT_BOUNDS.y);
    ctx.lineTo(x, BASEMENT_BOUNDS.bottom);
    ctx.stroke();
  }
  for (let y = BASEMENT_BOUNDS.y; y <= BASEMENT_BOUNDS.bottom; y += TILE_SIZE) {
    ctx.beginPath();
    ctx.moveTo(BASEMENT_BOUNDS.x, y);
    ctx.lineTo(BASEMENT_BOUNDS.right, y);
    ctx.stroke();
  }

  // Worn basement rug
  const { rug } = ROOM_LAYOUT;
  ctx.fillStyle = "#2b2229";
  ctx.fillRect(rug.x, rug.y, rug.width, rug.height);
  ctx.strokeStyle = "#463541";
  ctx.lineWidth = 3;
  ctx.strokeRect(rug.x + 6, rug.y + 6, rug.width - 12, rug.height - 12);
}

function renderWalls() {
  // Outer wall base
  ctx.fillStyle = "#10131a";
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  // Re-clear interior floor area before drawing wall trim
  renderFloor();

  // Wall inner border / trim
  ctx.strokeStyle = "#2e3546";
  ctx.lineWidth = 4;
  ctx.strokeRect(
    BASEMENT_BOUNDS.x - 2,
    BASEMENT_BOUNDS.y - 2,
    BASEMENT_BOUNDS.width + 4,
    BASEMENT_BOUNDS.height + 4
  );

  // Locked exit door on north wall
  const { exitDoor } = ROOM_LAYOUT;
  ctx.fillStyle = "#3b2a22";
  ctx.fillRect(exitDoor.x, exitDoor.y, exitDoor.width, exitDoor.height);
  ctx.strokeStyle = "#6b4c3b";
  ctx.lineWidth = 2;
  ctx.strokeRect(exitDoor.x, exitDoor.y, exitDoor.width, exitDoor.height);

  // Door handle / lock indicator
  ctx.fillStyle = "#d97706";
  ctx.beginPath();
  ctx.arc(exitDoor.x + exitDoor.width - 14, exitDoor.y + exitDoor.height / 2, 4, 0, Math.PI * 2);
  ctx.fill();
}

function renderRoomLayout() {
  // Wall pipes
  ctx.fillStyle = "#3a4356";
  for (const pipe of ROOM_LAYOUT.pipes) {
    ctx.fillRect(pipe.x, pipe.y, pipe.width, pipe.height);
  }

  // Wooden crates
  for (const crate of ROOM_LAYOUT.crates) {
    ctx.fillStyle = "#4a3525";
    ctx.fillRect(crate.x, crate.y, crate.width, crate.height);
    ctx.strokeStyle = "#6e5038";
    ctx.lineWidth = 2;
    ctx.strokeRect(crate.x, crate.y, crate.width, crate.height);

    // Diagonal brace
    ctx.beginPath();
    ctx.moveTo(crate.x + 4, crate.y + 4);
    ctx.lineTo(crate.x + crate.width - 4, crate.y + crate.height - 4);
    ctx.stroke();
  }

  // Workbench
  const { workbench } = ROOM_LAYOUT;
  ctx.fillStyle = "#3d2e24";
  ctx.fillRect(workbench.x, workbench.y, workbench.width, workbench.height);
  ctx.strokeStyle = "#5c4536";
  ctx.lineWidth = 2;
  ctx.strokeRect(workbench.x, workbench.y, workbench.width, workbench.height);
}

function renderLighting() {
  // Subtle overhead basement bulb vignette
  const cx = LOGICAL_WIDTH / 2;
  const cy = LOGICAL_HEIGHT / 2;
  const flicker = 0.03 * Math.sin(gameState.elapsed * 7);
  const gradient = ctx.createRadialGradient(cx, cy, 80, cx, cy, 520);
  gradient.addColorStop(0, `rgba(255, 235, 180, ${(0.06 + flicker).toFixed(3)})`);
  gradient.addColorStop(1, "rgba(5, 7, 11, 0.55)");

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
}

function render() {
  renderWalls();
  renderRoomLayout();
  renderLighting();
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
  resizeCanvas();
  window.addEventListener("resize", resizeCanvas);
  requestAnimationFrame(gameLoop);
}

init();
