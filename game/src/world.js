// The Ember Maze — the world: one run across three levels.
// The world owns the maze grid, the lantern-bearer, the clock, the step count
// and every pickup. Movement is cell to cell with a short slide; a step only
// counts when the bearer actually enters a new cell. Traps bite once, doors
// open with a key, and the exit only counts when the bearer stands on it.

import { CELL, HURT_GRACE, LEVELS, LIVES, TORCH_BONUS, TRAP_COST } from './config.js';
import { E, N, OPP, S, W, createRandom, farthestCell, findPath, generateMaze, placeFeatures } from './maze.js';

export const EVENT_TRAP = 1;
export const EVENT_KEY = 2;
export const EVENT_TORCH = 4;
export const EVENT_DOOR = 8;
export const EVENT_EXIT = 16;
export const EVENT_TIMEOUT = 32;
export const EVENT_OVER = 64;
export const EVENT_LEVEL = 128;

/** Pixel centre of a cell, in the maze's own coordinate frame. */
export function cellCentre(state, x, y) {
  return { x: state.originX + x * CELL + CELL / 2, y: state.originY + y * CELL + CELL / 2 };
}

export function createWorld(rand) {
  const state = {
    level: 0,
    lives: LIVES,
    totalSteps: 0,
    totalSeconds: 0,
    levelSteps: 0,
    timeLeft: 0,
    keys: 0,
    fog: 4,
    won: false,
    over: false,
    cols: 0,
    rows: 0,
    walls: null,
    features: null,
    player: { x: 0, y: 0, px: 0, py: 0, fromX: 0, fromY: 0, slide: 1 },
    explored: new Set(),
    clickPath: [],
    grace: 0,
    originX: 0,
    originY: 0,
    seed: 0,
  };

  function buildLevel(index) {
    const level = LEVELS[index];
    const levelRand = createRandom(state.seed + index * 7919 + 13);
    const walls = generateMaze(level.cols, level.rows, levelRand);
    const features = placeFeatures(walls, level.cols, level.rows, levelRand, level);
    state.level = index;
    state.cols = level.cols;
    state.rows = level.rows;
    state.walls = walls;
    state.features = features;
    state.timeLeft = level.time;
    state.levelSteps = 0;
    state.keys = 0;
    state.fog = level.fog;
    state.grace = 0;
    state.clickPath = [];
    state.pendingClick = null;
    state.clickTarget = null;
    state.player = { x: 0, y: 0, px: 0, py: 0, fromX: 0, fromY: 0, slide: 1 };
    state.explored = new Set(['0,0']);
    state.originX = Math.floor((1280 - level.cols * CELL) / 2);
    state.originY = Math.floor((720 - level.rows * CELL) / 2) + 18;
    const start = cellCentre(state, 0, 0);
    state.player.px = start.x;
    state.player.py = start.y;
    revealAround(0, 0);
  }

  /** Mark the cells around (x, y) as explored, out to the current fog radius. */
  function revealAround(x, y) {
    const r = Math.ceil(state.fog);
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= state.cols || ny >= state.rows) continue;
        if (Math.hypot(dx, dy) <= state.fog) state.explored.add(`${nx},${ny}`);
      }
    }
  }

  function doorAt(x, y, dir) {
    return state.features.doors.get(`${x},${y},${dir}`) ?? null;
  }

  /** Can the bearer step from (x, y) in direction `dir`? Doors need a key. */
  function canStep(x, y, dir) {
    const walls = state.walls[y * state.cols + x];
    if (walls & [N, E, S, W][dir]) return 'wall';
    const door = doorAt(x, y, dir);
    if (door) return state.keys > 0 ? 'door' : 'locked';
    return 'open';
  }

  function enterCell(x, y) {
    const p = state.player;
    p.fromX = p.x;
    p.fromY = p.y;
    p.x = x;
    p.y = y;
    p.slide = 0;
    state.levelSteps += 1;
    state.totalSteps += 1;
    revealAround(x, y);
  }

  /** What happens when the bearer arrives in a cell; returns event flags. */
  function arrive() {
    let events = 0;
    const p = state.player;
    const key = state.features.keys.find((k) => k.cell[0] === p.x && k.cell[1] === p.y);
    if (key) {
      state.features.keys = state.features.keys.filter((k) => k !== key);
      state.keys += 1;
      events |= EVENT_KEY;
      // A click target was waiting behind a locked door: re-route now that
      // a key is in hand (clickTo keeps the target pending if more keys are
      // still needed).
      if (state.pendingClick) {
        const target = state.pendingClick;
        state.pendingClick = null;
        clickTo(target[0], target[1]);
      }
    }
    const torch = state.features.torches.find((t) => t.cell[0] === p.x && t.cell[1] === p.y);
    if (torch) {
      state.features.torches = state.features.torches.filter((t) => t !== torch);
      state.fog += TORCH_BONUS;
      events |= EVENT_TORCH;
    }
    const trap = state.features.traps.find((t) => t.cell[0] === p.x && t.cell[1] === p.y && t.armed);
    if (trap && state.grace <= 0) {
      trap.armed = false;
      state.timeLeft = Math.max(0, state.timeLeft - TRAP_COST);
      state.grace = HURT_GRACE;
      events |= EVENT_TRAP;
    }
    if (p.x === state.features.exit[0] && p.y === state.features.exit[1]) events |= EVENT_EXIT;
    return events;
  }

  /** Try one step in `dir` (0=N,1=E,2=S,3=W). Returns event flags. */
  function tryStep(dir) {
    const p = state.player;
    if (p.slide < 1) return 0;
    const nx = p.x + [0, 1, 0, -1][dir];
    const ny = p.y + [-1, 0, 1, 0][dir];
    if (nx < 0 || ny < 0 || nx >= state.cols || ny >= state.rows) return 0;
    const verdict = canStep(p.x, p.y, dir);
    if (verdict === 'wall' || verdict === 'locked') return 0;
    let opened = 0;
    if (verdict === 'door') {
      state.keys -= 1;
      state.features.doors.delete(`${p.x},${p.y},${dir}`);
      state.features.doors.delete(`${nx},${ny},${OPP[dir]}`);
      opened = EVENT_DOOR;
    }
    enterCell(nx, ny);
    return arrive() | opened;
  }

  /** Follow a click path one cell at a time; returns event flags. */
  function followClickPath() {
    const p = state.player;
    if (p.slide < 1 || state.clickPath.length === 0) return 0;
    const path = state.clickPath;
    const next = path[0];
    const dx = next[0] - p.x;
    const dy = next[1] - p.y;
    const dir = [0, 1, 2, 3].find((d) => [0, 1, 0, -1][d] === dx && [-1, 0, 1, 0][d] === dy);
    if (dir === undefined) {
      state.clickPath = [];
      return 0;
    }
    // Only consume the next path cell when the bearer actually entered it:
    // shifting on a failed step (mid-slide, or a door that just locked) eats
    // the whole path while the bearer stands still. When arrive() re-pathed
    // (a key was picked up), the path is already new: leave it alone.
    const beforeX = p.x;
    const beforeY = p.y;
    const events = tryStep(dir);
    if (state.clickPath !== path) return events;
    if (p.x !== beforeX || p.y !== beforeY) {
      state.clickPath.shift();
      return events;
    }
    // Blocked mid-path (a locked door, no key in hand): fetch the nearest
    // key and resume toward the clicked cell instead of giving up.
    if (state.features.keys.length > 0 && state.clickTarget) {
      const passable = (from, _to, d) => {
        const door = doorAt(from[0], from[1], d);
        return !door || state.keys > 0;
      };
      let best = null;
      for (const key of state.features.keys) {
        const toKey = findPath(state.walls, state.cols, state.rows, [p.x, p.y], key.cell, passable);
        if (toKey && toKey.length > 1 && (!best || toKey.length < best.length)) best = toKey;
      }
      if (best) {
        state.clickPath = best.slice(1);
        state.pendingClick = state.clickTarget;
        return events;
      }
    }
    state.clickPath = [];
    return events;
  }

  function reset(seed) {
    state.seed = seed >>> 0;
    state.lives = LIVES;
    state.totalSteps = 0;
    state.totalSeconds = 0;
    state.won = false;
    state.over = false;
    buildLevel(0);
  }

  function step(dt, dir, attract) {
    if (state.over || state.won) return 0;
    state.totalSeconds += dt;
    if (state.grace > 0) state.grace -= dt;
    const p = state.player;
    if (p.slide < 1) {
      p.slide = Math.min(1, p.slide + dt * 9);
      const from = cellCentre(state, p.fromX, p.fromY);
      const to = cellCentre(state, p.x, p.y);
      p.px = from.x + (to.x - from.x) * p.slide;
      p.py = from.y + (to.y - from.y) * p.slide;
      if (p.slide >= 1) {
        // Arrival effects were applied on entry; nothing more to do here.
      }
    }
    let events = 0;
    if (!attract) {
      state.timeLeft -= dt;
      if (state.timeLeft <= 0) {
        state.timeLeft = 0;
        state.lives -= 1;
        events |= EVENT_TIMEOUT;
        if (state.lives <= 0) {
          state.over = true;
          return events | EVENT_OVER;
        }
        buildLevel(state.level);
        return events;
      }
      if (dir !== null && dir !== undefined) {
        // A keyboard step cancels any click walk: the keys are steering now.
        state.clickPath = [];
        state.pendingClick = null;
        state.clickTarget = null;
        events |= tryStep(dir);
      } else events |= followClickPath();
      if (events & EVENT_EXIT) {
        if (state.level >= LEVELS.length - 1) {
          state.won = true;
          return events | EVENT_OVER;
        }
        buildLevel(state.level + 1);
        return events | EVENT_LEVEL;
      }
    }
    return events;
  }

  /**
   * Queue a click path to the clicked cell. Locked doors are the catch: the
   * maze is a tree, so the only route to a cell past a door may cross it. With
   * no key, first walk to the nearest key and resume to the target once it is
   * picked up; if no key is reachable, walk as far as the open passages allow
   * and stop at the door.
   */
  function clickTo(cellX, cellY) {
    if (cellX < 0 || cellY < 0 || cellX >= state.cols || cellY >= state.rows) return;
    const p = state.player;
    const passable = (from, to, dir) => {
      const door = doorAt(from[0], from[1], dir);
      return !door || state.keys > 0;
    };
    const path = findPath(state.walls, state.cols, state.rows, [p.x, p.y], [cellX, cellY], passable);
    if (path && path.length > 1) {
      state.clickPath = path.slice(1);
      state.pendingClick = null;
      state.clickTarget = [cellX, cellY];
      return;
    }
    if (state.features.keys.length > 0) {
      let best = null;
      for (const key of state.features.keys) {
        const toKey = findPath(state.walls, state.cols, state.rows, [p.x, p.y], key.cell, passable);
        if (toKey && toKey.length > 1 && (!best || toKey.length < best.length)) best = toKey;
      }
      if (best) {
        state.clickPath = best.slice(1);
        state.pendingClick = [cellX, cellY];
        state.clickTarget = [cellX, cellY];
        return;
      }
    }
    const open = findPath(state.walls, state.cols, state.rows, [p.x, p.y], [cellX, cellY], null);
    if (open && open.length > 1) {
      state.clickPath = open.slice(1);
      state.pendingClick = null;
      state.clickTarget = [cellX, cellY];
    }
  }

  /** Which cell, if any, a logical canvas point falls in. */
  function cellAt(px, py) {
    const x = Math.floor((px - state.originX) / CELL);
    const y = Math.floor((py - state.originY) / CELL);
    if (x < 0 || y < 0 || x >= state.cols || y >= state.rows) return null;
    return [x, y];
  }

  return {
    state,
    reset,
    step,
    clickTo,
    cellAt,
    buildLevel,
    farthestCell: () => farthestCell(state.walls, state.cols, state.rows, [0, 0]),
  };
}
