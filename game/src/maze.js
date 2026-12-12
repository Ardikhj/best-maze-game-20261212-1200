// Maze digging and pathfinding for Ember Vault.
// A maze is a grid of cells; each cell stores its four walls as bits.
// The digger carves a perfect maze, then knocks through a few extra walls
// so the vault has loops: a wrong turn can circle back instead of dead-ending.

export const NORTH = 1;
export const EAST = 2;
export const SOUTH = 4;
export const WEST = 8;

export const DIRS = [
  { name: "north", dx: 0, dy: -1, wall: NORTH, opposite: SOUTH },
  { name: "east", dx: 1, dy: 0, wall: EAST, opposite: WEST },
  { name: "south", dx: 0, dy: 1, wall: SOUTH, opposite: NORTH },
  { name: "west", dx: -1, dy: 0, wall: WEST, opposite: EAST },
];

export function cellIndex(maze, x, y) {
  return y * maze.width + x;
}

export function inside(maze, x, y) {
  return x >= 0 && y >= 0 && x < maze.width && y < maze.height;
}

export function openNeighbours(maze, x, y) {
  const walls = maze.cells[cellIndex(maze, x, y)];
  const out = [];
  for (const dir of DIRS) {
    if (walls & dir.wall) continue;
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (inside(maze, nx, ny)) out.push({ x: nx, y: ny, dir });
  }
  return out;
}

export function canWalk(maze, x, y, dir) {
  if (!inside(maze, x + dir.dx, y + dir.dy)) return false;
  return (maze.cells[cellIndex(maze, x, y)] & dir.wall) === 0;
}

function carve(maze, x, y, dir) {
  maze.cells[cellIndex(maze, x, y)] &= ~dir.wall;
  maze.cells[cellIndex(maze, x + dir.dx, y + dir.dy)] &= ~dir.opposite;
}

export function digMaze(width, height, rng, braidRatio = 0.09) {
  const maze = {
    width,
    height,
    cells: new Uint8Array(width * height).fill(NORTH | EAST | SOUTH | WEST),
  };
  const visited = new Uint8Array(width * height);
  const stack = [{ x: 0, y: 0 }];
  visited[0] = 1;
  while (stack.length > 0) {
    const here = stack[stack.length - 1];
    const options = DIRS.filter((dir) => {
      const nx = here.x + dir.dx;
      const ny = here.y + dir.dy;
      return inside(maze, nx, ny) && !visited[cellIndex(maze, nx, ny)];
    });
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = rng.pick(options);
    carve(maze, here.x, here.y, dir);
    const nx = here.x + dir.dx;
    const ny = here.y + dir.dy;
    visited[cellIndex(maze, nx, ny)] = 1;
    stack.push({ x: nx, y: ny });
  }
  // Braid: remove a share of interior walls to create loops and shortcuts.
  const knockThroughs = Math.floor(width * height * braidRatio);
  for (let i = 0; i < knockThroughs; i++) {
    const x = rng.int(0, width - 1);
    const y = rng.int(0, height - 1);
    const dir = rng.pick(DIRS);
    if (inside(maze, x + dir.dx, y + dir.dy)) carve(maze, x, y, dir);
  }
  return maze;
}

// Breadth-first distances from one cell; -1 where unreachable (never, in a dug maze).
export function distancesFrom(maze, start) {
  const dist = new Int32Array(maze.width * maze.height).fill(-1);
  const queue = [start];
  dist[cellIndex(maze, start.x, start.y)] = 0;
  for (let head = 0; head < queue.length; head++) {
    const here = queue[head];
    const d = dist[cellIndex(maze, here.x, here.y)];
    for (const next of openNeighbours(maze, here.x, here.y)) {
      const idx = cellIndex(maze, next.x, next.y);
      if (dist[idx] === -1) {
        dist[idx] = d + 1;
        queue.push(next);
      }
    }
  }
  return dist;
}

// Shortest walking path as a list of cells, start excluded, goal included.
export function findPath(maze, start, goal) {
  if (start.x === goal.x && start.y === goal.y) return [];
  const cameFrom = new Int32Array(maze.width * maze.height).fill(-2);
  cameFrom[cellIndex(maze, start.x, start.y)] = -1;
  const queue = [start];
  for (let head = 0; head < queue.length; head++) {
    const here = queue[head];
    if (here.x === goal.x && here.y === goal.y) break;
    for (const next of openNeighbours(maze, here.x, here.y)) {
      const idx = cellIndex(maze, next.x, next.y);
      if (cameFrom[idx] === -2) {
        cameFrom[idx] = cellIndex(maze, here.x, here.y);
        queue.push(next);
      }
    }
  }
  const path = [];
  let cursor = cellIndex(maze, goal.x, goal.y);
  if (cameFrom[cursor] === -2) return null;
  while (cursor !== -1) {
    path.push({ x: cursor % maze.width, y: Math.floor(cursor / maze.width) });
    cursor = cameFrom[cursor];
  }
  path.reverse();
  path.shift();
  return path;
}

export function deadEnds(maze) {
  const out = [];
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      if (openNeighbours(maze, x, y).length === 1) out.push({ x, y });
    }
  }
  return out;
}

// Lay out one depth: start in a corner, the sun door at the farthest cell,
// shards spread over far dead ends, wisps patrolling the long corridors.
export function layOutDepth(maze, rng, options = {}) {
  const shardCount = options.shards ?? 3;
  const wispCount = options.wisps ?? 2;
  const start = { x: 0, y: maze.height - 1 };
  const dist = distancesFrom(maze, start);
  let exit = start;
  let farthest = -1;
  for (let y = 0; y < maze.height; y++) {
    for (let x = 0; x < maze.width; x++) {
      const d = dist[cellIndex(maze, x, y)];
      if (d > farthest) {
        farthest = d;
        exit = { x, y };
      }
    }
  }
  const taken = new Set([cellIndex(maze, start.x, start.y), cellIndex(maze, exit.x, exit.y)]);
  const candidates = rng.shuffle(deadEnds(maze))
    .filter((c) => !taken.has(cellIndex(maze, c.x, c.y)))
    .sort((a, b) => dist[cellIndex(maze, b.x, b.y)] - dist[cellIndex(maze, a.x, a.y)]);
  const shards = [];
  for (const cand of candidates) {
    if (shards.length >= shardCount) break;
    const tooClose = shards.some((s) => Math.abs(s.x - cand.x) + Math.abs(s.y - cand.y) < 5);
    if (!tooClose) {
      shards.push({ x: cand.x, y: cand.y, taken: false });
      taken.add(cellIndex(maze, cand.x, cand.y));
    }
  }
  // Fall back to far open cells if the maze offered too few dead ends.
  if (shards.length < shardCount) {
    const farCells = [];
    for (let y = 0; y < maze.height; y++) {
      for (let x = 0; x < maze.width; x++) {
        if (!taken.has(cellIndex(maze, x, y))) farCells.push({ x, y, d: dist[cellIndex(maze, x, y)] });
      }
    }
    farCells.sort((a, b) => b.d - a.d);
    for (const cell of farCells) {
      if (shards.length >= shardCount) break;
      if (shards.some((s) => Math.abs(s.x - cell.x) + Math.abs(s.y - cell.y) < 4)) continue;
      shards.push({ x: cell.x, y: cell.y, taken: false });
      taken.add(cellIndex(maze, cell.x, cell.y));
    }
  }
  const wisps = [];
  for (let i = 0; i < wispCount; i++) {
    const cell = candidates.find((c) => !taken.has(cellIndex(maze, c.x, c.y)))
      || { x: Math.floor(maze.width / 2), y: Math.floor(maze.height / 2) };
    taken.add(cellIndex(maze, cell.x, cell.y));
    wisps.push({ x: cell.x, y: cell.y, px: cell.x, py: cell.y, from: null, to: null, t: 0, last: null });
  }
  // Par prices the door run plus a fair detour allowance for each shard.
  const par = farthest + shards.reduce((sum, s) => sum + Math.floor(dist[cellIndex(maze, s.x, s.y)] / 3), 0);
  return { start, exit, shards, wisps, par, shortest: farthest };
}
