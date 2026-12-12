// The Ember Maze — everything on screen.
// The maze is drawn cell by cell, the fog is a dark veil with a lantern hole
// punched around the bearer, and the minimap in the corner fills in only the
// cells the bearer has actually seen. Screens: title, play, paused, over.

import { CELL, FIELD, PALETTE, FONT } from './config.js';
import { N, E, S, W } from './maze.js';
import { cellCentre } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function fmtTime(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');

  function fit() {
    const scale = Math.min(window.innerWidth / FIELD.width, window.innerHeight / FIELD.height);
    const w = Math.floor(FIELD.width * scale);
    const h = Math.floor(FIELD.height * scale);
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawMaze(state, revealAll) {
    const { cols, rows, walls, features } = state;
    const ox = state.originX;
    const oy = state.originY;
    // Floor.
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const seen = revealAll || state.explored.has(`${x},${y}`);
        ctx.fillStyle = seen ? ((x + y) % 2 === 0 ? PALETTE.floor : PALETTE.floorAlt) : PALETTE.backdrop;
        ctx.fillRect(ox + x * CELL, oy + y * CELL, CELL, CELL);
      }
    }
    // Walls: thick strokes on the cell edges that have them.
    ctx.lineCap = 'square';
    for (let y = 0; y < rows; y += 1) {
      for (let x = 0; x < cols; x += 1) {
        const w = walls[y * cols + x];
        const px = ox + x * CELL;
        const py = oy + y * CELL;
        ctx.strokeStyle = PALETTE.wall;
        ctx.lineWidth = 5;
        ctx.beginPath();
        if (w & N) { ctx.moveTo(px - 2, py + 2); ctx.lineTo(px + CELL + 2, py + 2); }
        if (w & W) { ctx.moveTo(px + 2, py - 2); ctx.lineTo(px + 2, py + CELL + 2); }
        if (w & E) { ctx.moveTo(px + CELL - 2, py - 2); ctx.lineTo(px + CELL - 2, py + CELL + 2); }
        if (w & S) { ctx.moveTo(px - 2, py + CELL - 2); ctx.lineTo(px + CELL + 2, py + CELL - 2); }
        ctx.stroke();
        ctx.strokeStyle = PALETTE.wallTop;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        if (w & N) { ctx.moveTo(px, py + 1); ctx.lineTo(px + CELL, py + 1); }
        if (w & W) { ctx.moveTo(px + 1, py); ctx.lineTo(px + 1, py + CELL); }
        ctx.stroke();
      }
    }
    // Locked doors: violet bars across the passage they block.
    for (const door of features.doors.values()) {
      const c = cellCentre(state, door.from[0], door.from[1]);
      const horizontal = door.dir === 1 || door.dir === 3;
      const dx = horizontal ? CELL / 2 : 0;
      const dy = horizontal ? 0 : CELL / 2;
      ctx.fillStyle = PALETTE.door;
      roundRect(c.x + dx - (horizontal ? 4 : 13), c.y + dy - (horizontal ? 13 : 4), horizontal ? 8 : 26, horizontal ? 26 : 8, 3);
      ctx.fill();
      ctx.fillStyle = '#d9ccff';
      ctx.beginPath();
      ctx.arc(c.x + dx, c.y + dy, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    // Exit gate: a glowing green arch on the farthest cell.
    const exit = cellCentre(state, features.exit[0], features.exit[1]);
    const pulse = 0.7 + 0.3 * Math.sin(Date.now() / 280);
    const glow = ctx.createRadialGradient(exit.x, exit.y, 2, exit.x, exit.y, 30);
    glow.addColorStop(0, `rgba(125, 255, 176, ${0.55 * pulse})`);
    glow.addColorStop(1, 'rgba(125, 255, 176, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(exit.x, exit.y, 30, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.exit;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(exit.x, exit.y, 12, Math.PI, 0);
    ctx.moveTo(exit.x - 12, exit.y + 10);
    ctx.lineTo(exit.x - 12, exit.y - 2);
    ctx.moveTo(exit.x + 12, exit.y + 10);
    ctx.lineTo(exit.x + 12, exit.y - 2);
    ctx.stroke();
    // Pickups and traps.
    for (const key of features.keys) {
      const c = cellCentre(state, key.cell[0], key.cell[1]);
      ctx.fillStyle = PALETTE.key;
      ctx.beginPath();
      ctx.arc(c.x - 3, c.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(c.x - 3, c.y - 2, 12, 4);
      ctx.fillRect(c.x + 6, c.y - 2, 3, 5);
      ctx.fillRect(c.x + 6, c.y + 3, 3, 5);
    }
    for (const torch of features.torches) {
      const c = cellCentre(state, torch.cell[0], torch.cell[1]);
      const flicker = 0.75 + 0.25 * Math.sin(Date.now() / 130 + c.x);
      const tg = ctx.createRadialGradient(c.x, c.y, 1, c.x, c.y, 22);
      tg.addColorStop(0, `rgba(255, 122, 60, ${0.5 * flicker})`);
      tg.addColorStop(1, 'rgba(255, 122, 60, 0)');
      ctx.fillStyle = tg;
      ctx.beginPath();
      ctx.arc(c.x, c.y, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.torch;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y - 9);
      ctx.quadraticCurveTo(c.x + 7, c.y + 2, c.x, c.y + 9);
      ctx.quadraticCurveTo(c.x - 7, c.y + 2, c.x, c.y - 9);
      ctx.fill();
    }
    for (const trap of features.traps) {
      if (!trap.armed) continue;
      const c = cellCentre(state, trap.cell[0], trap.cell[1]);
      ctx.strokeStyle = PALETTE.trap;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(c.x, c.y, 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(c.x - 5, c.y - 5);
      ctx.lineTo(c.x + 5, c.y + 5);
      ctx.moveTo(c.x + 5, c.y - 5);
      ctx.lineTo(c.x - 5, c.y + 5);
      ctx.stroke();
    }
  }

  function drawPlayer(state) {
    const p = state.player;
    const glow = ctx.createRadialGradient(p.px, p.py, 2, p.px, p.py, 46);
    glow.addColorStop(0, 'rgba(255, 179, 71, 0.5)');
    glow.addColorStop(1, 'rgba(255, 179, 71, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(p.px, p.py, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.player;
    ctx.beginPath();
    ctx.arc(p.px, p.py, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff3d6';
    ctx.beginPath();
    ctx.arc(p.px, p.py, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.playerGlow;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.px, p.py, 14, 0, Math.PI * 2);
    ctx.stroke();
  }

  // The fog lives on its own canvas: the lantern hole is punched there, so the
  // maze floor underneath is never erased, only covered.
  const fogCanvas = document.createElement('canvas');
  fogCanvas.width = FIELD.width;
  fogCanvas.height = FIELD.height;
  const fogCtx = fogCanvas.getContext('2d');

  function drawFog(state, revealAll) {
    if (revealAll) return;
    const p = state.player;
    const mazeW = state.cols * CELL;
    const mazeH = state.rows * CELL;
    fogCtx.clearRect(0, 0, FIELD.width, FIELD.height);
    fogCtx.fillStyle = PALETTE.fog;
    fogCtx.globalAlpha = 0.94;
    fogCtx.fillRect(state.originX - 4, state.originY - 4, mazeW + 8, mazeH + 8);
    fogCtx.globalAlpha = 1;
    fogCtx.globalCompositeOperation = 'destination-out';
    const radius = state.fog * CELL;
    const hole = fogCtx.createRadialGradient(p.px, p.py, radius * 0.25, p.px, p.py, radius);
    hole.addColorStop(0, 'rgba(0,0,0,1)');
    hole.addColorStop(0.75, 'rgba(0,0,0,0.9)');
    hole.addColorStop(1, 'rgba(0,0,0,0)');
    fogCtx.fillStyle = hole;
    fogCtx.beginPath();
    fogCtx.arc(p.px, p.py, radius, 0, Math.PI * 2);
    fogCtx.fill();
    fogCtx.globalCompositeOperation = 'source-over';
    ctx.drawImage(fogCanvas, 0, 0);
  }

  function drawMinimap(state, revealAll) {
    const scale = 5;
    const w = state.cols * scale;
    const h = state.rows * scale;
    const x0 = FIELD.width - w - 16;
    const y0 = FIELD.height - h - 16;
    ctx.fillStyle = 'rgba(10, 12, 18, 0.85)';
    roundRect(x0 - 8, y0 - 8, w + 16, h + 16, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(154, 163, 178, 0.4)';
    ctx.lineWidth = 1;
    ctx.stroke();
    for (let y = 0; y < state.rows; y += 1) {
      for (let x = 0; x < state.cols; x += 1) {
        const seen = revealAll || state.explored.has(`${x},${y}`);
        ctx.fillStyle = seen ? PALETTE.minimapSeen : PALETTE.minimapFloor;
        ctx.fillRect(x0 + x * scale, y0 + y * scale, scale - 1, scale - 1);
      }
    }
    const exitSeen = revealAll || state.explored.has(`${state.features.exit[0]},${state.features.exit[1]}`);
    if (exitSeen) {
      ctx.fillStyle = PALETTE.exit;
      ctx.fillRect(x0 + state.features.exit[0] * scale - 1, y0 + state.features.exit[1] * scale - 1, scale + 1, scale + 1);
    }
    ctx.fillStyle = PALETTE.player;
    ctx.beginPath();
    ctx.arc(x0 + (state.player.x + 0.5) * scale, y0 + (state.player.y + 0.5) * scale, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `11px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('PETA', x0 - 8, y0 - 12);
  }

  function drawHud(state) {
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 20px ${FONT}`;
    ctx.fillText(`Level ${state.level + 1} / 3`, 20, 26);
    const low = state.timeLeft <= 30;
    ctx.fillStyle = low ? '#ff6b6b' : PALETTE.text;
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillText(`⏱ ${fmtTime(state.timeLeft)}`, 170, 26);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `20px ${FONT}`;
    ctx.fillText(`Langkah ${state.totalSteps}`, 320, 26);
    ctx.fillText(`🔑 ${state.keys}`, 480, 26);
    ctx.fillStyle = '#ff8c6b';
    ctx.fillText('♥'.repeat(Math.max(0, state.lives)) + '♡'.repeat(Math.max(0, 3 - state.lives)), 560, 26);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `15px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText('WASD / panah bergerak · klik untuk jalan · P jeda · M suara', FIELD.width - 20, 26);
    ctx.textAlign = 'left';
  }

  function overlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(8, 10, 15, 0.72)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = accent;
    ctx.font = `bold 54px ${FONT}`;
    ctx.fillText(title, FIELD.width / 2, 250);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `21px ${FONT}`;
    lines.forEach((line, i) => ctx.fillText(line, FIELD.width / 2, 320 + i * 34));
  }

  function draw(state, screen, best, revealAll = false) {
    fit();
    ctx.clearRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = PALETTE.backdrop;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    drawMaze(state, revealAll || screen === SCREEN_TITLE);
    drawPlayer(state);
    if (screen !== SCREEN_TITLE) drawFog(state, revealAll);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      drawHud(state);
      drawMinimap(state, revealAll);
    }
    if (screen === SCREEN_TITLE) {
      overlay('THE EMBER MAZE', [
        'Bawa lentera menembus labirin. Temukan gerbang hijau sebelum waktu habis.',
        'Kunci membuka pintu ungu · obor memperluas cahaya · jebakan merah memakan 8 detik.',
        'Tiga level, makin gelap dan makin besar. Gerak: WASD / panah, atau klik jalan.',
        best > 0 ? `Waktu terbaik: ${fmtTime(best)}` : 'Belum ada yang lolos. Jadilah yang pertama.',
        '',
        'Tekan Spasi atau klik untuk mulai',
      ], PALETTE.player);
    } else if (screen === SCREEN_PAUSED) {
      overlay('JEDA', ['Tekan P atau Spasi untuk lanjut.'], PALETTE.text);
    } else if (screen === SCREEN_OVER) {
      if (state.won) {
        overlay('GERBANG TERBUKA!', [
          `Kamu lolos dari labirin dalam ${fmtTime(state.totalSeconds)} dengan ${state.totalSteps} langkah.`,
          'Lentera tetap menyala. Main lagi? Tekan Spasi.',
        ], PALETTE.exit);
      } else {
        overlay('CAHAYA PADAM', [
          `Level ${state.level + 1} · ${state.totalSteps} langkah · waktu habis.`,
          'Tekan Spasi untuk mencoba lagi.',
        ], '#ff6b6b');
      }
    }
  }

  return { draw, fmtTime };
}
