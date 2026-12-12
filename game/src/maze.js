// The Ember Maze — seeded maze generation and pathfinding.
// A maze is a grid of cells; each cell keeps a 4-bit wall mask (N=1, E=2, S=4, W=8).
// Walls between two cells are carved by a recursive-backtracker walk, so every
// maze is fully connected and has exactly one simple path between any two cells
// before doors, keys, torches and traps are placed on top of it.

export const N = 1;
export const E = 2;
export const S = 4;
export const W = 8;
export const DX = [0, 1, 0, -1];
export const DY = [-1, 0, 1, 0];
export const OPP = [S, W, N, E];

/** Tiny deterministic PRNG (mulberry32): the same seed always builds the same maze. */
export function createRandom(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(array, rand) {
  for (let i = array.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = array[i];
    array[i] = array[j];
    array[j] = tmp;
  }
  return array;
}

/** A fresh maze of `cols` x `rows` cells, fully carved, walls as bitmasks. */
export function generateMaze(cols, rows, rand) {
  const walls = new Uint8Array(cols * rows).fill(N | E | S | W);
  const seen = new Uint8Array(cols * rows);
  const stack = [[0, 0]];
  seen[0] = 1;
  while (stack.length > 0) {
    const [cx, cy] = stack[stack.length - 1];
    const dirs = shuffle([0, 1, 2, 3], rand);
    let carved = false;
    for (const d of dirs) {
      const nx = cx + DX[d];
      const ny = cy + DY[d];
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows || seen[ny * cols + nx]) continue;
      walls[cy * cols + cx] &= ~[N, E, S, W][d];
      walls[ny * cols + nx] &= ~OPP[d];
      seen[ny * cols + nx] = 1;
      stack.push([nx, ny]);
      carved = true;
      break;
    }
    if (!carved) stack.pop();
  }
  return walls;
}

/**
 * Breadth-first search over open passages. `passable(from, to, dir)` decides
 * whether a wall may be crossed (locked doors are impassable without a key).
 * Returns the list of [x, y] cells from `start` to `goal`, or null.
 */
export function findPath(walls, cols, rows, start, goal, passable) {
  const prev = new Int32Array(cols * rows).fill(-1);
  const queue = [start[1] * cols + start[0]];
  prev[start[1] * cols + start[0]] = start[1] * cols + start[0];
  while (queue.length > 0) {
    const cur = queue.shift();
    const cx = cur % cols;
    const cy = Math.floor(cur / cols);
    if (cx === goal[0] && cy === goal[1]) break;
    for (let d = 0; d < 4; d += 1) {
      if (walls[cur] & [N, E, S, W][d]) continue;
      const nx = cx + DX[d];
      const ny = cy + DY[d];
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (prev[ny * cols + nx] !== -1) continue;
      if (passable && !passable([cx, cy], [nx, ny], d)) continue;
      prev[ny * cols + nx] = cur;
      queue.push(ny * cols + nx);
    }
  }
  const goalIndex = goal[1] * cols + goal[0];
  if (prev[goalIndex] === -1) return null;
  const path = [];
  let cur = goalIndex;
  while (cur !== start[1] * cols + start[0]) {
    path.push([cur % cols, Math.floor(cur / cols)]);
    cur = prev[cur];
  }
  path.push(start);
  return path.reverse();
}

/** The farthest cell from the start along open passages (the maze's deep end). */
export function farthestCell(walls, cols, rows, start) {
  const dist = new Int32Array(cols * rows).fill(-1);
  const queue = [start[1] * cols + start[0]];
  dist[start[1] * cols + start[0]] = 0;
  let best = start;
  let bestDist = 0;
  while (queue.length > 0) {
    const cur = queue.shift();
    const cx = cur % cols;
    const cy = Math.floor(cur / cols);
    for (let d = 0; d < 4; d += 1) {
      if (walls[cur] & [N, E, S, W][d]) continue;
      const nx = cx + DX[d];
      const ny = cy + DY[d];
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (dist[ny * cols + nx] !== -1) continue;
      dist[ny * cols + nx] = dist[cur] + 1;
      if (dist[ny * cols + nx] > bestDist) {
        bestDist = dist[ny * cols + nx];
        best = [nx, ny];
      }
      queue.push(ny * cols + nx);
    }
  }
  return best;
}

/**
 * Place pickups and hazards on a carved maze. The exit goes on the farthest
 * cell; locked doors sit on the solution path so a key is always needed to
 * finish; torches, keys and traps go on random floor cells off the start.
 * Returns { exit, doors, keys, torches, traps } as cell lists / maps.
 */
export function placeFeatures(walls, cols, rows, rand, level) {
  const start = [0, 0];
  const exit = farthestCell(walls, cols, rows, start);
  const solution = findPath(walls, cols, rows, start, exit, null) ?? [start, exit];

  // Locked doors: pick walls along the solution path, spaced apart.
  const doors = new Map();
  const doorSpots = solution.filter((_, i) => i >= 6 && i < solution.length - 2 && i % Math.max(4, Math.floor(solution.length / (level.doors + 1))) === 0);
  for (let i = 0; i < level.doors && i < doorSpots.length; i += 1) {
    const cell = doorSpots[i];
    const next = solution[solution.indexOf(cell) + 1];
    const dir = [0, 1, 2, 3].find((d) => DX[d] === next[0] - cell[0] && DY[d] === next[1] - cell[1]);
    if (dir === undefined) continue;
    // Stored both ways so the door blocks the passage from either side.
    doors.set(`${cell[0]},${cell[1]},${dir}`, { from: cell, dir, id: i });
    doors.set(`${next[0]},${next[1]},${OPP[dir]}`, { from: next, dir: OPP[dir], id: i });
  }

  // Keys must sit where the bearer can reach them WITHOUT opening a door,
  // or the level could never be finished. So features only go on cells
  // reachable from the start when every door counts as a wall.
  const doorBlocked = (from, _to, dir) => !doors.has(`${from[0]},${from[1]},${dir}`);
  const reachable = new Set(['0,0']);
  const queue = [[0, 0]];
  while (queue.length > 0) {
    const [cx, cy] = queue.shift();
    for (let d = 0; d < 4; d += 1) {
      if (walls[cy * cols + cx] & [N, E, S, W][d]) continue;
      if (!doorBlocked([cx, cy], null, d)) continue;
      const nx = cx + DX[d];
      const ny = cy + DY[d];
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (reachable.has(`${nx},${ny}`)) continue;
      reachable.add(`${nx},${ny}`);
      queue.push([nx, ny]);
    }
  }

  const taken = new Set([`0,0`, `${exit[0]},${exit[1]}`]);
  for (const door of doors.values()) taken.add(`${door.from[0]},${door.from[1]}`);
  const freeCells = [];
  for (const key of reachable) {
    if (taken.has(key)) continue;
    const [x, y] = key.split(',').map(Number);
    freeCells.push([x, y]);
  }
  shuffle(freeCells, rand);
  const keys = freeCells.splice(0, level.keys).map((cell, i) => ({ cell, id: i }));
  const torches = freeCells.splice(0, level.torches).map((cell) => ({ cell }));
  const traps = freeCells.splice(0, level.traps).map((cell) => ({ cell, armed: true }));
  return { exit, doors, keys, torches, traps };
}
