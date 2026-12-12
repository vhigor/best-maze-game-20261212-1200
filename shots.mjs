// Screenshot runner for The Ember Maze: serves game/ on a local port, opens
// each scene from shots.json in a 1280x720 Chromium, waits for
// window.__shotReady, and saves a JPEG to screenshots/. Usage:
//   node shots.mjs [--port 8091]
// Playwright is resolved from /home/hatch/workspace/makefun/node_modules.
import { readFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const { chromium } = await import('/home/hatch/workspace/makefun/node_modules/playwright/index.mjs');

const args = process.argv.slice(2);
const portIndex = args.indexOf('--port');
const port = portIndex === -1 ? 8091 : Number(args[portIndex + 1]) || 8091;

const shots = JSON.parse(readFileSync(join(here, 'shots.json'), 'utf8'));

const server = spawn(process.execPath, ['serve.ts', '--port', String(port)], {
  cwd: here,
  stdio: ['ignore', 'pipe', 'pipe'],
});
server.stdout.on('data', (d) => process.stdout.write(`[serve] ${d}`));
server.stderr.on('data', (d) => process.stderr.write(`[serve] ${d}`));

async function waitForServer() {
  for (let i = 0; i < 50; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/index.html`);
      if (res.ok) return;
    } catch {
      // Not up yet.
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('serve.ts did not come up');
}

let browser;
try {
  await waitForServer();
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.error(`[page console] ${msg.text()}`);
  });
  page.on('pageerror', (err) => console.error(`[page error] ${err.message}`));
  for (const shot of shots) {
    await page.goto(`http://127.0.0.1:${port}/${shot.query}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 60000 });
    await page.screenshot({ path: join(here, 'screenshots', shot.name), type: 'jpeg', quality: 84 });
    console.log(`saved screenshots/${shot.name}`);
  }
} finally {
  if (browser) await browser.close();
  server.kill();
}
