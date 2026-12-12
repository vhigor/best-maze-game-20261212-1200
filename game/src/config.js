// The Ember Maze — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One maze cell, in pixels, on the main canvas. */
export const CELL = 34;

export const PLAYER = {
  radius: 11,
  /** Cells per second while sliding between cells. */
  speed: 9,
};

/** Lives for a whole run (all three levels). */
export const LIVES = 3;

/** The three levels: grid size, seconds on the clock, fog and hazard counts. */
export const LEVELS = [
  { cols: 15, rows: 11, time: 150, torches: 3, keys: 1, doors: 1, traps: 4, fog: 4.2 },
  { cols: 21, rows: 15, time: 210, torches: 4, keys: 2, doors: 2, traps: 8, fog: 3.6 },
  { cols: 27, rows: 19, time: 300, torches: 5, keys: 3, doors: 3, traps: 13, fog: 3.1 },
];

/** Seconds a trap steals from the clock when stepped on. */
export const TRAP_COST = 8;
/** Cells of light radius one torch pickup adds. */
export const TORCH_BONUS = 1.6;
/** Seconds of grace after a trap or a door before the next hazard can bite. */
export const HURT_GRACE = 0.8;

export const PALETTE = {
  backdrop: '#0d0f14',
  floor: '#1c212b',
  floorAlt: '#202634',
  wall: '#3d4b63',
  wallTop: '#55688a',
  fog: '#05060a',
  player: '#ffb347',
  playerGlow: '#ff8c1a',
  exit: '#7dffb0',
  exitGlow: '#2ee66b',
  key: '#ffd94d',
  torch: '#ff7a3c',
  trap: '#c94b6d',
  door: '#8a6fd6',
  text: '#f2ead8',
  muted: '#9aa3b2',
  panel: '#171c26',
  minimapWall: '#4a5872',
  minimapFloor: '#2b3345',
  minimapSeen: '#6b7d9e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best clear time is kept between visits (this browser only). */
export const BEST_KEY = 'ember-maze.best-seconds';
