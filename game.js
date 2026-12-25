const LOGICAL_WIDTH = 960;
const LOGICAL_HEIGHT = 540;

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

function render() {
  ctx.fillStyle = "#141821";
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  // Subtle ambient pulse for the initial canvas verification
  const alpha = 0.65 + 0.35 * Math.sin(gameState.elapsed * 2);
  ctx.fillStyle = `rgba(226, 232, 240, ${alpha.toFixed(3)})`;
  ctx.font = "bold 36px system-ui, -apple-system, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("BASEMENT ESCAPE", LOGICAL_WIDTH / 2, LOGICAL_HEIGHT / 2 - 16);

  ctx.fillStyle = "#94a3b8";
  ctx.font = "16px system-ui, -apple-system, sans-serif";
  ctx.fillText(
    `Canvas Ready (${LOGICAL_WIDTH}x${LOGICAL_HEIGHT})`,
    LOGICAL_WIDTH / 2,
    LOGICAL_HEIGHT / 2 + 24
  );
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
