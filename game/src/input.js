// The Ember Maze — keyboard and mouse input.
// Arrow keys / WASD queue a step in that direction; a click on the maze asks
// the world for a path to that cell. Space / Enter confirms on menus, P pauses.
// The input layer never touches the world: it only reports what the player did.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

/** Directions as [dx, dy]; index matches the maze module's N/E/S/W order. */
export const DIRS = [
  { key: 'ArrowUp', alt: 'KeyW', dx: 0, dy: -1, dir: 0 },
  { key: 'ArrowRight', alt: 'KeyD', dx: 1, dy: 0, dir: 1 },
  { key: 'ArrowDown', alt: 'KeyS', dx: 0, dy: 1, dir: 2 },
  { key: 'ArrowLeft', alt: 'KeyA', dx: -1, dy: 0, dir: 3 },
];

export function createInput(canvas) {
  let queuedDir = null;
  let queuedClick = null;
  let actions = 0;

  function onKey(event) {
    for (const entry of DIRS) {
      if (event.code === entry.key || event.code === entry.alt) {
        queuedDir = entry;
        event.preventDefault();
        return;
      }
    }
    if (event.code === 'Space' || event.code === 'Enter') {
      actions |= ACTION_CONFIRM;
      event.preventDefault();
    } else if (event.code === 'KeyP' || event.code === 'Escape') {
      actions |= ACTION_PAUSE;
      event.preventDefault();
    }
  }

  function onPointer(event) {
    const rect = canvas.getBoundingClientRect();
    queuedClick = {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  window.addEventListener('keydown', onKey);
  canvas.addEventListener('pointerdown', onPointer);

  return {
    /** The next queued step direction, or null. Consumed on read. */
    takeDirection() {
      const dir = queuedDir;
      queuedDir = null;
      return dir;
    },
    /** The next queued click in logical canvas coordinates, or null. */
    takeClick() {
      const click = queuedClick;
      queuedClick = null;
      return click;
    },
    /** One-shot actions (confirm / pause) since the last read. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
