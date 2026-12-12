// The Ember Maze — boot and the one loop.
// Input is read every frame, the world advances in fixed 1/60 s steps (several
// in a slow frame, none in a fast one), and the renderer paints what is there.
// The game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the maze layout. ?shot=cover|play|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createWorld, EVENT_DOOR, EVENT_EXIT, EVENT_KEY, EVENT_LEVEL, EVENT_OVER, EVENT_TIMEOUT, EVENT_TORCH, EVENT_TRAP } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createAudio } from './audio.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld();
world.reset(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best time then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, scene.revealAll);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each event.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    audio.unlock();
    world.reset(seed);
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Three levels. Find the green gate before the clock runs out.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.won) {
      const seconds = Math.round(world.state.totalSeconds);
      if (best === 0 || seconds < best) {
        best = seconds;
        saveBest(best);
      }
      audio.exit();
    }
    announce(world.state.won
      ? `You escaped the maze in ${Math.round(world.state.totalSeconds)} seconds.`
      : 'The light went out. Game over.');
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function handleClick() {
    const click = input.takeClick();
    if (!click) return;
    audio.unlock();
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      startGame();
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const cell = world.cellAt(click.x, click.y);
    if (cell) world.clickTo(cell[0], cell[1]);
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, null, true);
      return;
    }
    const dir = input.takeDirection();
    const events = world.step(STEP, dir ? dir.dir : null, false);
    if (events & EVENT_KEY) {
      audio.key();
      announce('Key picked up. A locked door can open now.');
    }
    if (events & EVENT_TORCH) {
      audio.torch();
      announce('Torch picked up. Your light reaches further.');
    }
    if (events & EVENT_DOOR) audio.door();
    if (events & EVENT_TRAP) {
      audio.trap();
      announce('A trap! Eight seconds lost.');
    }
    if (events & EVENT_TIMEOUT) {
      audio.timeout();
      announce(world.state.lives > 0 ? `Time up. ${world.state.lives} ${world.state.lives === 1 ? 'life' : 'lives'} left.` : 'Time up.');
    }
    if (events & EVENT_LEVEL) {
      audio.exit();
      announce(`Level ${world.state.level + 1}. The maze grows darker.`);
    }
    if (events & EVENT_EXIT && world.state.won) endGame();
    else if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handleClick();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  // M toggles sound without touching the world.
  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyM') {
      const on = audio.toggle();
      announce(on ? 'Sound on.' : 'Sound off.');
    }
  });

  announce('The Ember Maze. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
