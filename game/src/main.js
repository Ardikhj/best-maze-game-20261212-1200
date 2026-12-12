// Ember Vault: five depths of maze, three sun shards a depth, one lit door.
// Walk with WASD/arrows or click a corridor to path-walk. The chart fills in
// as you explore, the run is timed and step-counted, and par is there to beat.

import { makeRng, hashSeed } from "./random.js";
import { DIRS, digMaze, layOutDepth, findPath, canWalk, openNeighbours, cellIndex } from "./maze.js";
import { drawStage, drawMinimap, drawCompass, cameraFor, TILE } from "./render.js";
import { VaultAudio } from "./audio.js";

const DEPTHS = [
  { name: "The Drowned Steps", size: 15, wisps: 1, braid: 0.1 },
  { name: "Hall of Wet Bells", size: 19, wisps: 2, braid: 0.09 },
  { name: "The Cartographer's Regret", size: 23, wisps: 3, braid: 0.08 },
  { name: "Where Threads Go Thin", size: 27, wisps: 4, braid: 0.07 },
  { name: "The Sunken Sun", size: 31, wisps: 5, braid: 0.06 },
];

const el = (id) => document.getElementById(id);
const stage = el("stage");
const stageCtx = stage.getContext("2d");
const mapCtx = el("minimap").getContext("2d");
const compassCtx = el("compass").getContext("2d");
const audio = new VaultAudio();

const params = new URLSearchParams(location.search);
const shotMode = params.get("shot");

const game = {
  seedText: params.get("seed") || `vault-${Math.floor(Math.random() * 1e9)}`,
  depth: 1,
  depthName: DEPTHS[0].name,
  maze: null,
  layout: null,
  player: { x: 0, y: 0, px: 0, py: 0, facing: { x: 1, y: 0 }, moving: false },
  checkpoint: { x: 0, y: 0 },
  explored: new Set(),
  seenShards: new Set(),
  shardsHeld: 0,
  steps: 0,
  depthSteps: 0,
  elapsed: 0,
  penalty: 0,
  score: 0,
  threads: 3,
  threadPath: null,
  threadUntil: 0,
  particles: [],
  keys: new Set(),
  walkQueue: [],
  stepAnim: null,
  state: "playing", // playing | cleared | won
  clearedDepths: new Set(),
  now: performance.now(),
  startedAt: null,
  toastUntil: 0,
  wispCooldownUntil: 0,
};

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, "0")}`;
}

function toast(text, ms = 2600) {
  const node = el("toast");
  node.textContent = text;
  node.hidden = false;
  game.toastUntil = game.now + ms;
}

function burst(x, y, color, count = 16) {
  for (let i = 0; i < count; i++) {
    game.particles.push({
      x: x + (Math.random() - 0.5) * 0.7,
      y: y + (Math.random() - 0.5) * 0.7,
      born: game.now + Math.random() * 160,
      life: 650 + Math.random() * 500,
      size: 2 + Math.random() * 3.4,
      color,
    });
  }
}

function revealAround(x, y, radius = 2.6) {
  const { maze } = game;
  for (let cy = Math.max(0, Math.floor(y - radius)); cy <= Math.min(maze.height - 1, Math.ceil(y + radius)); cy++) {
    for (let cx = Math.max(0, Math.floor(x - radius)); cx <= Math.min(maze.width - 1, Math.ceil(x + radius)); cx++) {
      if (Math.hypot(cx - x, cy - y) <= radius) game.explored.add(cellIndex(maze, cx, cy));
    }
  }
  for (const shard of game.layout.shards) {
    if (Math.hypot(shard.x - x, shard.y - y) <= radius + 0.6) {
      game.seenShards.add(cellIndex(maze, shard.x, shard.y));
    }
  }
}

function startDepth(depth, keepRun = true) {
  const spec = DEPTHS[depth - 1];
  const rng = makeRng(hashSeed(`${game.seedText}:depth:${depth}`));
  game.depth = depth;
  game.depthName = spec.name;
  game.maze = digMaze(spec.size, spec.size, rng, spec.braid);
  game.layout = layOutDepth(game.maze, rng, { shards: 3, wisps: spec.wisps });
  game.player = {
    x: game.layout.start.x, y: game.layout.start.y,
    px: game.layout.start.x, py: game.layout.start.y,
    facing: { x: 1, y: 0 }, moving: false,
  };
  game.checkpoint = { ...game.layout.start };
  game.explored = new Set();
  game.seenShards = new Set();
  game.shardsHeld = 0;
  game.depthSteps = 0;
  game.threads = 3;
  game.threadPath = null;
  game.walkQueue = [];
  game.stepAnim = null;
  game.particles = [];
  game.state = "playing";
  if (!keepRun) {
    game.steps = 0;
    game.elapsed = 0;
    game.penalty = 0;
    game.score = 0;
    game.clearedDepths = new Set();
  }
  revealAround(game.player.x, game.player.y);
  el("overlay").hidden = true;
  refreshDepthPicker();
  updateHud();
}

function refreshDepthPicker() {
  const picker = el("depth-picker");
  picker.innerHTML = "";
  DEPTHS.forEach((spec, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = String(i + 1);
    btn.title = spec.name;
    if (i + 1 === game.depth) btn.classList.add("active");
    if (game.clearedDepths.has(i + 1)) btn.classList.add("cleared");
    btn.addEventListener("click", () => {
      audio.wake();
      startDepth(i + 1);
      toast(`Depth ${i + 1} — ${spec.name}`);
    });
    picker.appendChild(btn);
  });
}

function updateHud() {
  el("stat-time").textContent = formatTime(game.elapsed + game.penalty);
  el("stat-steps").textContent = String(game.steps);
  el("stat-par").textContent = game.layout ? String(game.layout.par) : "–";
  el("stat-depth").textContent = `${game.depth} / ${DEPTHS.length}`;
  const total = game.layout ? game.layout.shards.length : 3;
  el("stat-shards").textContent = "◆".repeat(game.shardsHeld) + "◇".repeat(total - game.shardsHeld);
  el("stat-thread").textContent = "🧵".repeat(game.threads) || "—";
  el("stat-score").textContent = String(game.score);
  const charted = game.maze ? Math.round((game.explored.size / (game.maze.width * game.maze.height)) * 100) : 0;
  el("map-percent").textContent = `${charted}% charted`;
  el("quest-shards").classList.toggle("done", game.shardsHeld >= total);
  el("quest-door").classList.toggle("done", game.state !== "playing");
  el("quest-par").classList.toggle("done", game.state !== "playing" && game.depthSteps <= (game.layout?.par ?? 0));
}

function tryStep(dir) {
  if (game.state !== "playing" || game.stepAnim) return false;
  const p = game.player;
  p.facing = { x: dir.dx, y: dir.dy };
  if (!canWalk(game.maze, p.x, p.y, dir)) {
    audio.bump();
    // A small lean into the wall so a dead end is felt, not just seen.
    game.stepAnim = { fromX: p.x, fromY: p.y, toX: p.x + dir.dx * 0.16, toY: p.y + dir.dy * 0.16, t: 0, bump: true };
    return false;
  }
  game.stepAnim = { fromX: p.x, fromY: p.y, toX: p.x + dir.dx, toY: p.y + dir.dy, t: 0, bump: false };
  p.x += dir.dx;
  p.y += dir.dy;
  p.moving = true;
  game.steps += 1;
  game.depthSteps += 1;
  audio.step();
  return true;
}

function arrive() {
  const p = game.player;
  revealAround(p.x, p.y);
  for (const shard of game.layout.shards) {
    if (!shard.taken && shard.x === p.x && shard.y === p.y) {
      shard.taken = true;
      game.shardsHeld += 1;
      game.checkpoint = { x: p.x, y: p.y };
      game.score += 150;
      burst(p.x, p.y, "#ffb340", 22);
      audio.shard();
      if (game.shardsHeld >= game.layout.shards.length) {
        toast("The sun door wakes — follow the needle to the EXIT!");
        audio.doorWake();
        burst(game.layout.exit.x, game.layout.exit.y, "#39d0c4", 26);
      } else {
        toast(`Sun shard ${game.shardsHeld} of ${game.layout.shards.length} — checkpoint set`);
      }
    }
  }
  const { exit } = game.layout;
  if (p.x === exit.x && p.y === exit.y) {
    if (game.shardsHeld >= game.layout.shards.length) clearDepth();
    else toast(`The door sleeps. It wants ${game.layout.shards.length - game.shardsHeld} more sun shard(s).`);
  }
  updateHud();
}

function clearDepth() {
  const par = game.layout.par;
  const stepBonus = Math.max(0, (par - game.depthSteps) * 4);
  const chartBonus = Math.round((game.explored.size / (game.maze.width * game.maze.height)) * 200);
  const depthScore = 500 + stepBonus + chartBonus;
  game.score += depthScore;
  game.clearedDepths.add(game.depth);
  burst(game.layout.exit.x, game.layout.exit.y, "#8fe8dd", 40);
  audio.win();
  const final = game.depth >= DEPTHS.length;
  game.state = final ? "won" : "cleared";
  el("overlay-kicker").textContent = final ? "THE VAULT GIVES UP ITS SUN" : `DEPTH ${game.depth} CLEARED`;
  el("overlay-title").textContent = final ? "You brought the sun home" : "The door sighs open";
  el("overlay-body").textContent = final
    ? "Five depths charted, fifteen shards carried, one keeper still standing. The vault is yours — run it again faster, or dig a fresh one."
    : `${game.depthName} is charted. Below, the stone gets older and the wisps get bolder.`;
  el("overlay-stats").innerHTML = [
    ["TIME", formatTime(game.elapsed + game.penalty)],
    ["STEPS", `${game.depthSteps} / par ${par}`],
    ["CHARTED", `${Math.round((game.explored.size / (game.maze.width * game.maze.height)) * 100)}%`],
    ["SCORE", String(game.score)],
  ].map(([label, value]) =>
    `<div class="stat"><span class="stat-label">${label}</span><strong>${value}</strong></div>`).join("");
  el("overlay-button").textContent = final ? "Run the vault again" : `Descend to depth ${game.depth + 1}`;
  el("overlay").hidden = false;
  if (final) saveBest();
  refreshDepthPicker();
  updateHud();
}

function saveBest() {
  try {
    const total = game.elapsed + game.penalty;
    const prev = Number(localStorage.getItem("ember-vault-best") || 0);
    if (!prev || total < prev) localStorage.setItem("ember-vault-best", String(total));
    showBest();
  } catch { /* storage may be unavailable; the run still counts */ }
}

function showBest() {
  try {
    const best = Number(localStorage.getItem("ember-vault-best") || 0);
    el("best-line").textContent = best ? `Best vault run: ${formatTime(best)}` : "Best vault run: —";
  } catch { el("best-line").textContent = "Best vault run: —"; }
}

function burnThread() {
  if (game.state !== "playing") return;
  if (game.threads <= 0) {
    toast("No thread left — trust the chart and the needle.");
    return;
  }
  const goal = game.shardsHeld >= game.layout.shards.length
    ? game.layout.exit
    : game.layout.shards.filter((s) => !s.taken)
        .sort((a, b) => (findPath(game.maze, game.player, a)?.length ?? 1e9)
          - (findPath(game.maze, game.player, b)?.length ?? 1e9))[0];
  game.threadPath = findPath(game.maze, game.player, goal);
  game.threadUntil = game.now + 4200;
  game.threads -= 1;
  game.penalty += 10;
  audio.thread();
  toast("Thread burned: the way glows pink (+10s)");
  updateHud();
}

function wispTick(dt) {
  for (const wisp of game.layout.wisps) {
    if (!wisp.to) {
      const options = openNeighbours(game.maze, wisp.x, wisp.y)
        .filter((n) => !(wisp.last && n.x === wisp.last.x && n.y === wisp.last.y));
      const pool = options.length ? options : openNeighbours(game.maze, wisp.x, wisp.y);
      if (!pool.length) continue;
      const next = pool[Math.floor(Math.random() * pool.length)];
      wisp.from = { x: wisp.x, y: wisp.y };
      wisp.to = { x: next.x, y: next.y };
      wisp.t = 0;
    }
    wisp.t += dt / 0.62;
    if (wisp.t >= 1) {
      wisp.last = wisp.from;
      wisp.x = wisp.to.x;
      wisp.y = wisp.to.y;
      wisp.px = wisp.x;
      wisp.py = wisp.y;
      wisp.to = null;
    } else {
      wisp.px = wisp.from.x + (wisp.to.x - wisp.from.x) * wisp.t;
      wisp.py = wisp.from.y + (wisp.to.y - wisp.from.y) * wisp.t;
    }
    const touching = Math.hypot(wisp.px - game.player.px, wisp.py - game.player.py) < 0.45;
    if (touching && game.state === "playing" && game.now > game.wispCooldownUntil) {
      game.wispCooldownUntil = game.now + 1600;
      game.penalty += 5;
      game.player.x = game.checkpoint.x;
      game.player.y = game.checkpoint.y;
      game.player.px = game.checkpoint.x;
      game.player.py = game.checkpoint.y;
      game.walkQueue = [];
      game.stepAnim = null;
      burst(game.player.x, game.player.y, "#bfe6ff", 18);
      audio.wisp();
      toast("A pale wisp snuffs your lantern — back to your last shard (+5s)");
      revealAround(game.player.x, game.player.y);
      updateHud();
    }
  }
}

const KEY_DIRS = {
  arrowup: DIRS[0], w: DIRS[0],
  arrowright: DIRS[1], d: DIRS[1],
  arrowdown: DIRS[2], s: DIRS[2],
  arrowleft: DIRS[3], a: DIRS[3],
};

window.addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (KEY_DIRS[key]) {
    event.preventDefault();
    audio.wake();
    game.keys.add(key);
    game.walkQueue = [];
  } else if (key === "h") {
    audio.wake();
    burnThread();
  } else if (key === "r") {
    startDepth(game.depth);
    toast(`Depth ${game.depth} rewound — ${game.depthName}`);
  } else if (key === "enter" && game.state !== "playing") {
    el("overlay-button").click();
  }
});
window.addEventListener("keyup", (event) => game.keys.delete(event.key.toLowerCase()));

stage.addEventListener("pointerdown", (event) => {
  audio.wake();
  if (game.state !== "playing") return;
  const rect = stage.getBoundingClientRect();
  const cam = cameraFor(game, stage.width, stage.height);
  const cellX = Math.floor((event.clientX - rect.left - cam.x) / TILE);
  const cellY = Math.floor((event.clientY - rect.top - cam.y) / TILE);
  if (cellX < 0 || cellY < 0 || cellX >= game.maze.width || cellY >= game.maze.height) return;
  const path = findPath(game.maze, game.player, { x: cellX, y: cellY });
  if (path && path.length) {
    game.walkQueue = path;
    toast(`Path-walking ${path.length} steps — any key takes back control`, 1500);
  }
});

el("btn-thread").addEventListener("click", () => { audio.wake(); burnThread(); });
el("btn-restart").addEventListener("click", () => {
  startDepth(game.depth);
  toast(`Depth ${game.depth} rewound — ${game.depthName}`);
});
el("btn-sound").addEventListener("click", (event) => {
  const on = audio.toggle();
  event.currentTarget.textContent = on ? "🔊 Sound on" : "🔇 Sound off";
});
el("btn-new").addEventListener("click", () => {
  game.seedText = `vault-${Math.floor(Math.random() * 1e9)}`;
  startDepth(1, false);
  toast("A fresh vault is dug beneath you");
});
el("overlay-button").addEventListener("click", () => {
  audio.wake();
  if (game.state === "won") startDepth(1, false);
  else startDepth(Math.min(DEPTHS.length, game.depth + 1));
  toast(`Depth ${game.depth} — ${game.depthName}`);
});

// Deterministic staged states so screenshots are real renders of real play:
// walk the keeper along true paths, charting the map as the game itself does.
function stageShot(kind) {
  const walkTo = (goal, stopShort = 0) => {
    const path = findPath(game.maze, game.player, goal) || [];
    const steps = path.slice(0, Math.max(0, path.length - stopShort));
    for (const cell of steps) {
      game.player.x = cell.x;
      game.player.y = cell.y;
      game.steps += 1;
      game.depthSteps += 1;
      revealAround(cell.x, cell.y);
      for (const shard of game.layout.shards) {
        if (!shard.taken && shard.x === cell.x && shard.y === cell.y) {
          shard.taken = true;
          game.shardsHeld += 1;
          game.checkpoint = { x: cell.x, y: cell.y };
          game.score += 150;
        }
      }
    }
    game.player.px = game.player.x;
    game.player.py = game.player.y;
  };
  if (kind === "cover") {
    startDepth(2, false);
    const first = game.layout.shards[0];
    walkTo(first);
    walkTo(game.layout.shards[1], 7);
    game.elapsed = 74.6;
    game.threads = 2;
    game.threadPath = findPath(game.maze, game.player, game.layout.shards[1]);
    game.threadUntil = game.now + 60000;
    toast("Sun shard 1 of 3 — the pink thread shows the way (+10s)", 60000);
  } else if (kind === "deep") {
    startDepth(4, false);
    for (const shard of game.layout.shards.slice(0, 2)) walkTo(shard);
    walkTo(game.layout.shards[2], 6);
    game.elapsed = 213.4;
    game.penalty = 15;
    game.score += 900;
    toast("Depth 4 — one shard left, wisps closing in", 60000);
  } else if (kind === "door") {
    startDepth(3, false);
    for (const shard of game.layout.shards) walkTo(shard);
    walkTo(game.layout.exit, 3);
    game.elapsed = 141.2;
    game.score += 600;
    toast("The sun door wakes — follow the needle to the EXIT!", 60000);
  } else if (kind === "win") {
    startDepth(5, false);
    for (const shard of game.layout.shards) walkTo(shard);
    walkTo(game.layout.exit);
    game.elapsed = 486.8;
    game.penalty = 20;
    game.clearedDepths = new Set([1, 2, 3, 4]);
    clearDepth();
  }
  updateHud();
}

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;
  game.now = now;
  if (game.state === "playing" && !shotMode) game.elapsed += dt;
  if (game.toastUntil && now > game.toastUntil) {
    el("toast").hidden = true;
    game.toastUntil = 0;
  }
  // Movement: held keys first, then the click-to-walk queue.
  if (game.state === "playing" && !game.stepAnim) {
    const held = [...game.keys].map((k) => KEY_DIRS[k]).filter(Boolean).pop();
    if (held) tryStep(held);
    else if (game.walkQueue.length) {
      const next = game.walkQueue[0];
      const dir = DIRS.find((d) => game.player.x + d.dx === next.x && game.player.y + d.dy === next.y);
      if (dir && tryStep(dir)) game.walkQueue.shift();
      else game.walkQueue = [];
    }
  }
  if (game.stepAnim) {
    const anim = game.stepAnim;
    anim.t += dt / (anim.bump ? 0.16 : 0.145);
    const t = Math.min(1, anim.t);
    const eased = anim.bump ? Math.sin(t * Math.PI) : t * t * (3 - 2 * t);
    game.player.px = anim.fromX + (anim.toX - anim.fromX) * eased;
    game.player.py = anim.fromY + (anim.toY - anim.fromY) * eased;
    if (t >= 1) {
      game.player.px = game.player.x;
      game.player.py = game.player.y;
      game.player.moving = false;
      game.stepAnim = null;
      if (!anim.bump) arrive();
    }
  }
  if (!shotMode) wispTick(dt);
  else for (const wisp of game.layout.wisps) { wisp.px = wisp.x; wisp.py = wisp.y; }
  game.particles = game.particles.filter((p) => now - p.born < p.life);
  drawStage(stageCtx, game);
  drawMinimap(mapCtx, game);
  drawCompass(compassCtx, game);
  if (!shotMode) updateHud();
  requestAnimationFrame(frame);
}

startDepth(1, false);
showBest();
if (shotMode) stageShot(shotMode);
else toast("Gather 3 sun shards, then reach the glowing sun door — WASD, arrows, or click a corridor.", 4200);
requestAnimationFrame(frame);
