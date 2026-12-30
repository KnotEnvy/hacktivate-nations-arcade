// Records the short gameplay loops and stills in public/previews from the real
// games, for the signed-out page and the first-game chooser. Run it again when
// one of these games changes its look:
//
//   node scripts/sync-dev-routes.js generate && npx next dev -p 3217   (one shell)
//   node scripts/capture-previews.mjs [game ...]                       (another)
//   node scripts/sync-dev-routes.js clean                              (after)
//
// PREVIEW_URL names the dev server; FFMPEG any ffmpeg with libvpx (the one
// Playwright downloads for video will do).

import { chromium } from '@playwright/test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const URL_BASE = process.env.PREVIEW_URL ?? 'http://127.0.0.1:3217';
const OUT = path.resolve('public/previews');
const WIDTH = 400;
const HEIGHT = 300;
const FPS = 15;
/**
 * These spread their action out: play on for this many steps past the warm-up
 * and keep the busiest stretch.
 */
const SEARCH = { breakout: 60 * 30, tapdodge: 60 * 60 };
/** The sim runs at 60 steps a second; every fourth one is a frame. */
const STEPS = 60 * 4;
const EVERY = 60 / FPS;
const GAMES = ['runner', 'snake', 'minesweeper', 'breakout', 'memory', 'tapdodge'];

const findFfmpeg = () => {
  if (process.env.FFMPEG) return process.env.FFMPEG;
  const cache = path.join(homedir(), '.cache/ms-playwright');
  const dir = existsSync(cache) && readdirSync(cache).find(name => name.startsWith('ffmpeg-'));
  const bundled = dir && path.join(cache, dir, 'ffmpeg-linux');
  if (bundled && existsSync(bundled)) return bundled;
  return execFileSync('which', ['ffmpeg']).toString().trim();
};

/**
 * Runs inside the page: plays the game with a small scripted player and keeps
 * every EVERY-th frame. `warmup` steps pass before the first kept frame.
 */
const record = ({ id, steps, search, every, width, height }) => {
  const gc = window.__gc;
  const g = gc.game();
  const source = document.querySelector('[data-testid="game-capture-canvas"]');
  const small = document.createElement('canvas');
  small.width = width;
  small.height = height;
  const ctx = small.getContext('2d');
  ctx.imageSmoothingQuality = 'high';

  let heldFor = 0;
  let turn = 0;
  const pilots = {
    runner: {
      setup() {
        g.gameState = 'playing';
      },
      play() {
        const me = g.player.position;
        const near = [...g.obstacles, ...g.flyingEnemies, ...g.hoverEnemies].some(o => {
          const gap = o.position.x - me.x;
          return gap > 0 && gap < 105 && o.position.y + o.size.y > me.y - 8;
        });
        if (near && heldFor <= 0) {
          gc.hold('Space');
          heldFor = 13;
        }
        if (heldFor-- === 1) gc.release('Space');
      },
    },
    snake: {
      setup() {
        gc.press('ArrowRight', 2);
        gc.step(8);
        g.snake = Array.from({ length: 9 }, (_, i) => ({ x: 14 - i, y: 9 }));
        g.prevTail = { x: 5, y: 9 };
        g.turns.force('right');
        g.food.setPosition(20, 6);
      },
      play() {
        const head = g.snake[0];
        const { x, y } = g.food;
        if (x > head.x) g.turns.push('right');
        else if (x < head.x) g.turns.push('left');
        if (x === head.x) g.turns.push(y > head.y ? 'down' : 'up');
      },
    },
    minesweeper: {
      setup() {
        // The first click puts the how-to card away, the second opens ground.
        const L = g.layout;
        const x = L.board.x + L.cell * 4.5;
        const y = L.board.y + L.cell * 4.5;
        gc.click(x, y, 0, 2);
        gc.step(30);
        if (!g.board.cells.some(row => row.some(cell => cell.revealed))) gc.click(x, y, 0, 2);
      },
      play(step) {
        if (step % 16 !== 8) return;
        const L = g.layout;
        const B = g.board;
        const frontier = [];
        for (let r = 0; r < B.rows; r++) {
          for (let c = 0; c < B.cols; c++) {
            const cell = B.cells[r][c];
            if (cell.revealed || cell.flagged) continue;
            if (B.neighbours(r, c).some(p => B.cells[p.row][p.col].revealed)) {
              frontier.push({ r, c, mine: cell.mine });
            }
          }
        }
        const pick = frontier[(turn++ * 7) % Math.max(1, frontier.length)];
        if (!pick) return;
        const px = L.board.x + L.cell * (pick.c + 0.5);
        const py = L.board.y + L.cell * (pick.r + 0.5);
        gc.click(px, py, pick.mine ? 2 : 0, 1);
      },
    },
    breakout: {
      setup() {
        gc.press('Space');
        gc.step(30);
        g.splitBalls();
      },
      play(step) {
        // Keep more than one ball in the air, and go to the lowest falling one.
        if (step % 200 === 150 && g.balls.length < 3) g.splitBalls();
        const ball =
          g.balls.filter(b => b.vy > 0).sort((a, b) => b.y - a.y)[0] ?? g.balls[0];
        if (ball) g.paddle.cx = ball.x + 24 * Math.sin(step / 90);
      },
      busy: () => g.balls.length * 2 + g.capsules.length,
    },
    memory: {
      setup() {
        const ticket = g.hud.modeTickets().classic;
        gc.click(ticket.x + 60, ticket.y + 50);
        gc.mouseMove(796, 300);
        gc.step(140);
      },
      play(step) {
        if (step % 26 !== 0) return;
        const free = g.cards.filter(c => !c.matched && !c.faceUp);
        const open = g.picks?.[0];
        // Mostly pairs, with one miss so the table looks played.
        const target =
          open && turn++ !== 2
            ? free.find(c => c.value === open.value)
            : open
              ? free.find(c => c.value !== open.value)
              : free[(turn * 5) % Math.max(1, free.length)];
        if (!target) return;
        gc.click(target.x + target.w / 2, target.y + target.h / 2, 0, 1);
        gc.mouseMove(796, 300);
      },
    },
    tapdodge: {
      setup() {
        gc.press('Space');
        gc.step(90);
      },
      play() {
        if (g.gameState !== 'play') return;
        const ship = g.player.hitbox();
        const rows = {};
        for (const o of g.obstacles) {
          if (o.destroyed || o.passed || o.hitbox().y > ship.y + ship.h) continue;
          (rows[o.rowId] ||= []).push(o);
        }
        let nearest = null;
        let front = -Infinity;
        for (const list of Object.values(rows)) {
          const edge = Math.max(...list.map(o => o.hitbox().y + o.hitbox().h));
          if (edge > front) [front, nearest] = [edge, list];
        }
        if (!nearest) return;
        const laser = nearest.find(o => o.kind === 'laser');
        if (laser) {
          if ((ship.y - front) / g.progression.speed() < 0.14 && g.player.canDodge()) {
            g.player.startDodge(laser.band === 'high' ? 'duck' : 'jump');
          }
          return;
        }
        const blocked = nearest.map(o => o.lane);
        const open = [0, 1, 2, 3, 4]
          .filter(lane => !blocked.includes(lane))
          .sort((a, b) => Math.abs(a - g.player.lane) - Math.abs(b - g.player.lane))[0];
        if (open !== undefined && open !== g.player.lane) {
          g.player.lane += Math.sign(open - g.player.lane);
        }
      },
      busy: () =>
        g.obstacles.filter(o => !o.destroyed && o.hitbox().y > 60 && o.hitbox().y < 500).length,
    },
  };

  const pilot = pilots[id];
  // Title cards ignore input for a moment after they appear.
  gc.step(90);
  pilot.setup();
  // Past the title and its banner, into the middle of a run.
  const warmup = { runner: 150, snake: 0, minesweeper: 70, breakout: 600, memory: 0, tapdodge: 1500 }[
    id
  ];
  for (let step = 0; step < warmup; step += 1) {
    pilot.play(step);
    gc.step(1);
  }
  const frames = [];
  const stills = [];
  const busy = [];
  for (let step = 0; step < steps + search; step += 1) {
    pilot.play(step);
    gc.step(1);
    if (step % every === 0) {
      ctx.drawImage(source, 0, 0, width, height);
      frames.push(small.toDataURL('image/jpeg', 0.92));
      // The still is downloaded with the page, so it is squeezed harder.
      stills.push(small.toDataURL('image/jpeg', 0.75));
      busy.push(pilot.busy?.() ?? 0);
    }
  }
  const length = steps / every;
  const total = from => busy.slice(from, from + length).reduce((a, b) => a + b, 0);
  let start = 0;
  for (let from = 1; from <= frames.length - length; from += 1) {
    if (total(from) > total(start)) start = from;
  }
  const kept = busy.slice(start, start + length);
  // The still is the fullest moment; where nothing counts, a little past halfway.
  const fullest = Math.max(...kept);
  const still = fullest > 0 ? kept.indexOf(fullest) : Math.floor(length * 0.6);
  return { frames: frames.slice(start, start + length), still: stills[start + still], state: gc.state() };
};

const bytes = dataUrl => Buffer.from(dataUrl.split(',')[1], 'base64');

const ffmpeg = findFfmpeg();
mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?.replace(/^~/, homedir()),
});
const page = await browser.newPage({ viewport: { width: 860, height: 700 } });
const only = process.argv.slice(2);
let total = 0;

for (const id of only.length ? only : GAMES) {
  await page.goto(`${URL_BASE}/dev/game?game=${id}&seed=7&scale=1`);
  await page.waitForFunction(() => window.__gc?.ready === true, undefined, { timeout: 90_000 });
  const { frames, still: poster, state } = await page.evaluate(record, {
    id,
    steps: STEPS,
    search: SEARCH[id] ?? 0,
    every: EVERY,
    width: WIDTH,
    height: HEIGHT,
  });
  const video = path.join(OUT, `${id}.webm`);
  const encoded = spawnSync(
    ffmpeg,
    [
      ...['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS)],
      ...['-c:v', 'mjpeg', '-i', 'pipe:0', '-an', '-c:v', 'libvpx'],
      // Six of these share a phone's first screen: keep each one small.
      ...['-b:v', '130k', '-crf', '30', '-pix_fmt', 'yuv420p', video],
    ],
    { input: Buffer.concat(frames.map(bytes)), maxBuffer: 1 << 26 }
  );
  if (encoded.status !== 0) throw new Error(`${id}: ${encoded.stderr}`);
  // The still: what reduced motion and data saver get, and the video's poster.
  writeFileSync(path.join(OUT, `${id}.jpg`), bytes(poster));
  const size = statSync(video).size;
  const still = statSync(path.join(OUT, `${id}.jpg`)).size;
  total += size + still;
  console.log(
    `${id.padEnd(12)} loop ${(size / 1024).toFixed(0).padStart(4)} KB  still ${(still / 1024)
      .toFixed(0)
      .padStart(3)} KB  ${frames.length} frames, ended in "${state}"`
  );
}

console.log(`total ${(total / 1024).toFixed(0)} KB`);
await browser.close();
