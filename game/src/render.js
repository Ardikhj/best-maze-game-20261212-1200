// Painting Ember Vault: the stone stage, the chart that fills as you walk,
// and the compass needle. All art is drawn with canvas paths — no images.

import { NORTH, EAST, SOUTH, WEST, cellIndex } from "./maze.js";

export const TILE = 46;

const PALETTE = {
  floorA: "#2c2340",
  floorB: "#261d38",
  floorSeen: "#3a2d55",
  wallFace: "#57497c",
  wallTop: "#7a68a6",
  wallEdge: "#171126",
  ember: "#ffb340",
  emberHot: "#ff7a2f",
  teal: "#39d0c4",
  parchment: "#f3e9d2",
};

function cellHash(x, y, salt) {
  let h = (x * 374761393 + y * 668265263 + salt * 974634211) >>> 0;
  h = Math.imul(h ^ (h >> 13), 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967296;
}

export function cameraFor(game, viewW, viewH) {
  const worldW = game.maze.width * TILE;
  const worldH = game.maze.height * TILE;
  const focusX = (game.player.px + 0.5) * TILE;
  const focusY = (game.player.py + 0.5) * TILE;
  const clampAxis = (focus, view, world) =>
    world <= view ? (view - world) / 2 : Math.min(0, Math.max(view - world, view / 2 - focus));
  return { x: clampAxis(focusX, viewW, worldW), y: clampAxis(focusY, viewH, worldH) };
}

function drawFloor(ctx, game, cam, viewW, viewH) {
  ctx.fillStyle = "#0d0917";
  ctx.fillRect(0, 0, viewW, viewH);
  const { maze } = game;
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      const sx = cam.x + x * TILE;
      const sy = cam.y + y * TILE;
      if (sx + TILE < 0 || sy + TILE < 0 || sx > viewW || sy > viewH) continue;
      const seen = game.explored.has(cellIndex(maze, x, y));
      ctx.fillStyle = seen ? PALETTE.floorSeen : (x + y) % 2 ? PALETTE.floorA : PALETTE.floorB;
      ctx.fillRect(sx, sy, TILE, TILE);
      // Worn flagstone detail, stable per cell so the floor never shimmers.
      const r = cellHash(x, y, game.depth);
      ctx.fillStyle = "rgba(0,0,0,0.16)";
      if (r < 0.4) ctx.fillRect(sx + 6 + r * 30, sy + TILE - 9, 12, 3);
      if (r > 0.72) {
        ctx.beginPath();
        ctx.arc(sx + 10 + r * 24, sy + 12 + r * 18, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = "rgba(10,6,20,0.35)";
      ctx.lineWidth = 1;
      ctx.strokeRect(sx + 0.5, sy + 0.5, TILE - 1, TILE - 1);
    }
  }
}

function wallSegment(ctx, x1, y1, x2, y2) {
  ctx.strokeStyle = PALETTE.wallEdge;
  ctx.lineWidth = 13;
  ctx.lineCap = "square";
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = PALETTE.wallFace;
  ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = PALETTE.wallTop;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x1, y1 - 2); ctx.lineTo(x2, y2 - 2); ctx.stroke();
}

function drawWalls(ctx, game, cam, viewW, viewH) {
  const { maze } = game;
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      const sx = cam.x + x * TILE;
      const sy = cam.y + y * TILE;
      if (sx + TILE < -16 || sy + TILE < -16 || sx > viewW + 16 || sy > viewH + 16) continue;
      const walls = maze.cells[cellIndex(maze, x, y)];
      if (walls & NORTH) wallSegment(ctx, sx, sy, sx + TILE, sy);
      if (walls & WEST) wallSegment(ctx, sx, sy, sx, sy + TILE);
      if (x === maze.width - 1 && (walls & EAST)) wallSegment(ctx, sx + TILE, sy, sx + TILE, sy + TILE);
      if (y === maze.height - 1 && (walls & SOUTH)) wallSegment(ctx, sx, sy + TILE, sx + TILE, sy + TILE);
      // Torch sconces on some wall corners: warm dots that sell the depth.
      if ((walls & NORTH) && cellHash(x, y, 77) > 0.86) {
        const flicker = 0.75 + Math.sin(game.now / 130 + x * 3 + y) * 0.25;
        const grad = ctx.createRadialGradient(sx + TILE / 2, sy + 8, 1, sx + TILE / 2, sy + 8, 30);
        grad.addColorStop(0, `rgba(255,190,90,${0.55 * flicker})`);
        grad.addColorStop(1, "rgba(255,140,40,0)");
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(sx + TILE / 2, sy + 8, 30, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#ffd98a";
        ctx.beginPath(); ctx.arc(sx + TILE / 2, sy + 8, 3, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
}

function drawSunDoor(ctx, game, cam) {
  const { exit } = game.layout;
  const cx = cam.x + (exit.x + 0.5) * TILE;
  const cy = cam.y + (exit.y + 0.5) * TILE;
  const awake = game.shardsHeld >= game.layout.shards.length;
  const pulse = 0.5 + Math.sin(game.now / 420) * 0.5;
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, TILE * (awake ? 1.9 : 1.2));
  glow.addColorStop(0, awake ? `rgba(120,255,230,${0.5 + pulse * 0.25})` : "rgba(57,208,196,0.28)");
  glow.addColorStop(1, "rgba(57,208,196,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, TILE * 1.9, 0, Math.PI * 2); ctx.fill();
  // Arched door slab.
  ctx.fillStyle = awake ? "#0e4a45" : "#123332";
  ctx.strokeStyle = awake ? "#8fe8dd" : PALETTE.teal;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 15, cy + 19);
  ctx.lineTo(cx - 15, cy - 4);
  ctx.arc(cx, cy - 4, 15, Math.PI, 0);
  ctx.lineTo(cx + 15, cy + 19);
  ctx.closePath();
  ctx.fill(); ctx.stroke();
  // Sun disc with rays, brighter once the shards wake it.
  ctx.strokeStyle = awake ? "#ffe9b8" : "#7fb8b2";
  ctx.fillStyle = awake ? PALETTE.ember : "#3f7a74";
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + game.now / 4000;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 9, cy - 2 + Math.sin(a) * 9);
    ctx.lineTo(cx + Math.cos(a) * 13.5, cy - 2 + Math.sin(a) * 13.5);
    ctx.stroke();
  }
  ctx.beginPath(); ctx.arc(cx, cy - 2, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = awake ? "#fff3c4" : "#9fd8d2";
  ctx.font = "bold 11px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText(awake ? "SUN DOOR OPEN" : "SUN DOOR", cx, cy + 32);
}

function drawShard(ctx, game, cam, shard) {
  if (shard.taken) return;
  const cx = cam.x + (shard.x + 0.5) * TILE;
  const bob = Math.sin(game.now / 380 + shard.x * 2 + shard.y) * 3;
  const cy = cam.y + (shard.y + 0.5) * TILE + bob;
  const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, 34);
  glow.addColorStop(0, "rgba(255,200,90,0.65)");
  glow.addColorStop(1, "rgba(255,140,40,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PALETTE.ember;
  ctx.strokeStyle = "#fff3c4";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx, cy - 14); ctx.lineTo(cx + 9, cy); ctx.lineTo(cx, cy + 14); ctx.lineTo(cx - 9, cy);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#fff8e0";
  ctx.beginPath();
  ctx.moveTo(cx, cy - 8); ctx.lineTo(cx + 4.5, cy); ctx.lineTo(cx, cy + 8); ctx.lineTo(cx - 4.5, cy);
  ctx.closePath(); ctx.fill();
}

function drawWisp(ctx, game, cam, wisp) {
  const cx = cam.x + (wisp.px + 0.5) * TILE;
  const cy = cam.y + (wisp.py + 0.5) * TILE + Math.sin(game.now / 300 + wisp.x) * 3;
  const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, 30);
  glow.addColorStop(0, "rgba(190,230,255,0.8)");
  glow.addColorStop(1, "rgba(120,180,255,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, 30, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#e8f6ff";
  ctx.beginPath(); ctx.arc(cx, cy, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#274b73";
  ctx.beginPath(); ctx.arc(cx - 3.4, cy - 1, 1.9, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + 3.4, cy - 1, 1.9, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(190,230,255,0.75)";
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(cx - 6, cy + 8);
  ctx.quadraticCurveTo(cx, cy + 17 + Math.sin(game.now / 180) * 3, cx + 6, cy + 8);
  ctx.stroke();
}

function drawKeeper(ctx, game, cam) {
  const p = game.player;
  const cx = cam.x + (p.px + 0.5) * TILE;
  const cy = cam.y + (p.py + 0.5) * TILE;
  const flicker = 0.85 + Math.sin(game.now / 110) * 0.1 + Math.sin(game.now / 47) * 0.05;
  const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, TILE * 3.1 * flicker);
  glow.addColorStop(0, "rgba(255,205,110,0.34)");
  glow.addColorStop(0.55, "rgba(255,160,60,0.13)");
  glow.addColorStop(1, "rgba(255,140,40,0)");
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, TILE * 3.1, 0, Math.PI * 2); ctx.fill();
  // Shadow, cloak, hood, face, lantern arm.
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.beginPath(); ctx.ellipse(cx, cy + 16, 13, 5, 0, 0, Math.PI * 2); ctx.fill();
  const sway = p.moving ? Math.sin(game.now / 90) * 1.6 : 0;
  ctx.fillStyle = "#b3402a";
  ctx.beginPath();
  ctx.moveTo(cx - 11, cy + 16);
  ctx.quadraticCurveTo(cx - 13 + sway, cy - 2, cx - 6, cy - 12);
  ctx.lineTo(cx + 6, cy - 12);
  ctx.quadraticCurveTo(cx + 13 - sway, cy - 2, cx + 11, cy + 16);
  ctx.quadraticCurveTo(cx, cy + 11, cx - 11, cy + 16);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#8c2f1e";
  ctx.beginPath(); ctx.arc(cx, cy - 11, 9.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#f2c99a";
  ctx.beginPath(); ctx.arc(cx + p.facing.x * 2.4, cy - 10 + p.facing.y * 1.6, 6.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#2a1a12";
  ctx.beginPath(); ctx.arc(cx + p.facing.x * 4 - 2.4, cy - 11, 1.25, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(cx + p.facing.x * 4 + 2.4, cy - 11, 1.25, 0, Math.PI * 2); ctx.fill();
  const lx = cx + 14 + p.facing.x * 3;
  const ly = cy + 4 + Math.sin(game.now / 160) * 1.6;
  ctx.strokeStyle = "#5a3a16";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cx + 8, cy - 2); ctx.lineTo(lx, ly - 7); ctx.stroke();
  ctx.fillStyle = "#3a2a12";
  ctx.fillRect(lx - 5, ly - 7, 10, 13);
  ctx.fillStyle = "#ffd98a";
  ctx.fillRect(lx - 3.4, ly - 5, 6.8, 9);
  ctx.fillStyle = "#fff6da";
  ctx.beginPath(); ctx.arc(lx, ly, 2.6, 0, Math.PI * 2); ctx.fill();
}

function drawThread(ctx, game, cam) {
  if (!game.threadPath || game.now > game.threadUntil) return;
  const fade = Math.min(1, (game.threadUntil - game.now) / 700);
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.strokeStyle = "#ff5f8f";
  ctx.lineWidth = 3.4;
  ctx.setLineDash([2, 9]);
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cam.x + (game.player.px + 0.5) * TILE, cam.y + (game.player.py + 0.5) * TILE);
  for (const cell of game.threadPath) {
    ctx.lineTo(cam.x + (cell.x + 0.5) * TILE, cam.y + (cell.y + 0.5) * TILE);
  }
  ctx.stroke();
  ctx.restore();
}

function drawFog(ctx, game, cam, viewW, viewH) {
  // Unexplored stone sits in gloom; the lantern pushes a warm clearing.
  const { maze } = game;
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      if (game.explored.has(cellIndex(maze, x, y))) continue;
      const sx = cam.x + x * TILE;
      const sy = cam.y + y * TILE;
      if (sx + TILE < 0 || sy + TILE < 0 || sx > viewW || sy > viewH) continue;
      const d = Math.hypot(x - game.player.px, y - game.player.py);
      const alpha = Math.max(0.1, Math.min(0.4, 0.08 + d * 0.055));
      ctx.fillStyle = `rgba(7,4,15,${alpha})`;
      ctx.fillRect(sx, sy, TILE, TILE);
    }
  }
  const vignette = ctx.createRadialGradient(viewW / 2, viewH / 2, viewH * 0.34, viewW / 2, viewH / 2, viewH * 0.78);
  vignette.addColorStop(0, "rgba(0,0,0,0)");
  vignette.addColorStop(1, "rgba(4,2,10,0.5)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, viewW, viewH);
}

function drawParticles(ctx, game, cam) {
  for (const p of game.particles) {
    const age = (game.now - p.born) / p.life;
    if (age >= 1) continue;
    ctx.globalAlpha = 1 - age;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(cam.x + (p.x + 0.5) * TILE, cam.y + (p.y + 0.5) * TILE - age * 26, p.size * (1 - age * 0.5), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function drawStage(ctx, game) {
  const viewW = ctx.canvas.width;
  const viewH = ctx.canvas.height;
  const cam = cameraFor(game, viewW, viewH);
  drawFloor(ctx, game, cam, viewW, viewH);
  drawThread(ctx, game, cam);
  drawSunDoor(ctx, game, cam);
  for (const shard of game.layout.shards) drawShard(ctx, game, cam, shard);
  drawWalls(ctx, game, cam, viewW, viewH);
  for (const wisp of game.layout.wisps) drawWisp(ctx, game, cam, wisp);
  drawKeeper(ctx, game, cam);
  drawParticles(ctx, game, cam);
  drawFog(ctx, game, cam, viewW, viewH);
  // Depth banner burned into the corner of the stage itself.
  ctx.fillStyle = "rgba(10,6,20,0.72)";
  ctx.beginPath();
  ctx.roundRect(14, viewH - 52, 360, 38, 10);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,179,64,0.55)";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = PALETTE.parchment;
  ctx.font = "bold 16px Georgia, serif";
  ctx.textAlign = "left";
  ctx.fillText(`DEPTH ${game.depth} OF 5 · ${game.depthName}`, 28, viewH - 28);
}

export function drawMinimap(ctx, game) {
  const size = ctx.canvas.width;
  const { maze } = game;
  const cell = size / Math.max(maze.width, maze.height);
  const ox = (size - cell * maze.width) / 2;
  const oy = (size - cell * maze.height) / 2;
  ctx.fillStyle = "#141021";
  ctx.fillRect(0, 0, size, size);
  // Parchment grain.
  for (let i = 0; i < 130; i++) {
    const rx = cellHash(i, 3, 9) * size;
    const ry = cellHash(3, i, 9) * size;
    ctx.fillStyle = "rgba(243,233,210,0.05)";
    ctx.fillRect(rx, ry, 2, 2);
  }
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      const seen = game.explored.has(cellIndex(maze, x, y));
      ctx.fillStyle = seen ? "#4a3a6e" : "#211839";
      ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
    }
  }
  // Corridor walls only where charted: the map literally fills as you go.
  ctx.strokeStyle = "#cdbcf0";
  ctx.lineWidth = Math.max(1.4, cell * 0.16);
  ctx.lineCap = "square";
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      if (!game.explored.has(cellIndex(maze, x, y))) continue;
      const walls = maze.cells[cellIndex(maze, x, y)];
      const sx = ox + x * cell;
      const sy = oy + y * cell;
      ctx.beginPath();
      if (walls & NORTH) { ctx.moveTo(sx, sy); ctx.lineTo(sx + cell, sy); }
      if (walls & WEST) { ctx.moveTo(sx, sy); ctx.lineTo(sx, sy + cell); }
      if (walls & EAST) { ctx.moveTo(sx + cell, sy); ctx.lineTo(sx + cell, sy + cell); }
      if (walls & SOUTH) { ctx.moveTo(sx, sy + cell); ctx.lineTo(sx + cell, sy + cell); }
      ctx.stroke();
    }
  }
  // Thread route on the chart too, while it burns.
  if (game.threadPath && game.now <= game.threadUntil) {
    ctx.strokeStyle = "#ff5f8f";
    ctx.lineWidth = 2;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(ox + (game.player.px + 0.5) * cell, oy + (game.player.py + 0.5) * cell);
    for (const c of game.threadPath) ctx.lineTo(ox + (c.x + 0.5) * cell, oy + (c.y + 0.5) * cell);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const shard of game.layout.shards) {
    if (shard.taken || !game.seenShards.has(cellIndex(maze, shard.x, shard.y))) continue;
    const cx = ox + (shard.x + 0.5) * cell;
    const cy = oy + (shard.y + 0.5) * cell;
    ctx.fillStyle = PALETTE.ember;
    ctx.beginPath();
    ctx.moveTo(cx, cy - cell * 0.42); ctx.lineTo(cx + cell * 0.3, cy);
    ctx.lineTo(cx, cy + cell * 0.42); ctx.lineTo(cx - cell * 0.3, cy);
    ctx.closePath(); ctx.fill();
  }
  // The sun door is always charted: the way out is marked, the route is earned.
  const ex = ox + (game.layout.exit.x + 0.5) * cell;
  const ey = oy + (game.layout.exit.y + 0.5) * cell;
  const pulse = 1 + Math.sin(game.now / 420) * 0.18;
  ctx.strokeStyle = PALETTE.teal;
  ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(ex, ey, cell * 0.62 * pulse, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = PALETTE.teal;
  ctx.beginPath(); ctx.arc(ex, ey, cell * 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#bff5ef";
  ctx.font = `bold ${Math.max(10, cell * 0.62)}px Georgia, serif`;
  ctx.textAlign = "center";
  ctx.fillText("EXIT", ex, ey - cell * 0.85);
  // Keeper dot with lantern halo.
  const px = ox + (game.player.px + 0.5) * cell;
  const py = oy + (game.player.py + 0.5) * cell;
  const halo = ctx.createRadialGradient(px, py, 1, px, py, cell * 1.7);
  halo.addColorStop(0, "rgba(255,205,110,0.75)");
  halo.addColorStop(1, "rgba(255,160,60,0)");
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(px, py, cell * 1.7, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#fff3c4";
  ctx.strokeStyle = "#9a5a16";
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(px, py, Math.max(3.4, cell * 0.34), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
}

export function drawCompass(ctx, game) {
  const size = ctx.canvas.width;
  const c = size / 2;
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = "#171126";
  ctx.strokeStyle = "#7a68a6";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(c, c, c - 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  ctx.fillStyle = "#c9b48c";
  ctx.font = "bold 10px Georgia, serif";
  ctx.textAlign = "center";
  ctx.fillText("N", c, 13);
  const dx = game.layout.exit.x - game.player.px;
  const dy = game.layout.exit.y - game.player.py;
  const angle = Math.atan2(dy, dx);
  ctx.save();
  ctx.translate(c, c);
  ctx.rotate(angle);
  ctx.fillStyle = PALETTE.teal;
  ctx.beginPath();
  ctx.moveTo(20, 0); ctx.lineTo(-6, -6); ctx.lineTo(-2, 0); ctx.lineTo(-6, 6);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#5a4a7e";
  ctx.beginPath();
  ctx.moveTo(-18, 0); ctx.lineTo(-4, -4.6); ctx.lineTo(-4, 4.6);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = PALETTE.ember;
  ctx.beginPath(); ctx.arc(c, c, 3.4, 0, Math.PI * 2); ctx.fill();
  const dist = Math.round(Math.hypot(dx, dy));
  ctx.fillStyle = "#f3e9d2";
  ctx.font = "bold 10px Georgia, serif";
  ctx.fillText(`${dist}`, c, size - 5);
}
