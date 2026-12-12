// The Ember Maze — the screenshot scenes behind ?shot=cover|play|end.
// Each scene plays the real rules forward from a fresh world, steered by an
// autopilot that walks the breadth-first path to the exit (detouring for the
// nearest key first when a locked door stands in the way), so every frame is
// what a short game really looks like and the same seed always gives the
// same frame.
import { STEP } from './config.js';
import { EVENT_EXIT, EVENT_OVER } from './world.js';
import { findPath } from './maze.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const COVER_SECONDS = 2;
const PLAY_SECONDS = 24;
const END_LIMIT_SECONDS = 900;

/** The autopilot's next step direction (0=N,1=E,2=S,3=W), or null. */
function autopilot(world) {
  const state = world.state;
  const p = state.player;
  const passable = (from, _to, dir) => {
    const door = state.features.doors.get(`${from[0]},${from[1]},${dir}`);
    return !door || state.keys > 0;
  };
  let path = findPath(state.walls, state.cols, state.rows, [p.x, p.y], state.features.exit, passable);
  if (!path && state.features.keys.length > 0) {
    let bestPath = null;
    for (const key of state.features.keys) {
      const toKey = findPath(state.walls, state.cols, state.rows, [p.x, p.y], key.cell, passable);
      if (toKey && (!bestPath || toKey.length < bestPath.length)) bestPath = toKey;
    }
    path = bestPath;
  }
  if (!path || path.length < 2) return null;
  const next = path[1];
  const dx = next[0] - p.x;
  const dy = next[1] - p.y;
  return [0, 1, 2, 3].find((d) => [0, 1, 0, -1][d] === dx && [-1, 0, 1, 0][d] === dy) ?? null;
}

/**
 * Set `world` to the named scene (cover, play or end; any other name is
 * cover) and return the screen to draw over it, whether the whole maze is
 * revealed, and the best time to show.
 */
export function stageShot(name, world) {
  world.reset(world.state.seed || 1);
  if (name !== 'play' && name !== 'end') {
    // Cover: the title screen over the full maze, lantern at the start.
    for (let index = 0; index < COVER_SECONDS / STEP; index += 1) world.step(STEP, null, true);
    return { screen: SCREEN_TITLE, revealAll: true, best: 0 };
  }
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const steps = Math.floor(limit / STEP);
  for (let index = 0; index < steps; index += 1) {
    const dir = autopilot(world);
    const events = world.step(STEP, dir, false);
    if (events & EVENT_OVER) break;
    if (name === 'play') continue;
    if (events & EVENT_EXIT && world.state.won) break;
  }
  const won = world.state.won;
  const over = world.state.over;
  if (name === 'end' && !won) {
    // The pilot ran out of time without winning: show the play screen mid-run
    // rather than a false victory frame.
    return { screen: SCREEN_PLAY, revealAll: false, best: 0 };
  }
  // A win sets state.won but not state.over, so the victory screen needs both.
  return { screen: over || won ? SCREEN_OVER : SCREEN_PLAY, revealAll: false, best: 0 };
}
