// Records the short gameplay loops and stills in public/previews from the real
// games, for the signed-out page (one at a time, large) and the first-game
// chooser (six at once, from the half-size `-small` copies). Run it again when
// one of these games changes its look:
//
//   node scripts/sync-dev-routes.js generate && npx next dev -p 3217   (one shell)
//   node scripts/capture-previews.mjs [game ...]                       (another)
//   node scripts/sync-dev-routes.js clean                              (after)
//
// PREVIEW_URL names the dev server; FFMPEG any ffmpeg with libvpx (the one
// Playwright downloads for video will do). PREVIEW_CDP is a running browser's
// debugging address, used in place of starting one. PREVIEW_OUT is another
// folder to write to. PREVIEW_DEBUG is a folder that gets some frames of each
// clip to look at; with PREVIEW_WHOLE=1 they are the whole picture and no clip
// is written, to choose a game's FRAME from. PREVIEW_FRAMES is a folder that
// gets every frame of each clip; PREVIEW_FROM encodes from such a folder again,
// with no browser or server, to try another PREVIEW_BITRATE.
//
// A card is small, so each game is framed on its action (FRAME) and not shown
// whole. After recording, look at every clip: a game that changes its look or
// its internals can leave its pilot here playing badly.

import { chromium } from '@playwright/test';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const URL_BASE = process.env.PREVIEW_URL ?? 'http://127.0.0.1:3217';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = process.env.PREVIEW_OUT ?? path.resolve(HERE, '../public/previews');
const DEBUG = process.env.PREVIEW_DEBUG;
/** With PREVIEW_DEBUG: the whole picture, to choose a FRAME from. */
const WHOLE = process.env.PREVIEW_WHOLE === '1';
/** Every frame of each clip goes here, and a clip can be encoded again from there. */
const KEEP = process.env.PREVIEW_FRAMES;
const FROM = process.env.PREVIEW_FROM;
/** The front page shows one of these large: this is the stage's size on a desktop. */
const WIDTH = 640;
const HEIGHT = 480;
const FPS = 15;
/** About 200 KB for four seconds. The first one is most of the front page's first load. */
const BITRATE = process.env.PREVIEW_BITRATE ?? '400k';
/** Where six play at once, small (the first-game chooser), each has a half-size copy. */
const SMALL = { width: WIDTH / 2, height: HEIGHT / 2, bitrate: '110k' };
/** The game is drawn at twice its size, so a close frame is still sharp. */
const SCALE = 2;
/** Frames over which the end of a loop dissolves into its start. */
const BLEND = 6;
/**
 * The part of each game's 800 by 600 picture that a clip shows: left, top and
 * width, at 4:3. HUD rows and empty edges are left out.
 */
const FRAME = {
  // The hero, the ground ahead and the coins over it.
  runner: [0, 250, 460],
  // Close enough to see its face; the view follows the head (see its pilot).
  snake: [180, 135, 440],
  // The field's upper rows, where the pilot works.
  minesweeper: [222, 30, 552],
  // Wall to paddle, side to side: the balls use all of it.
  breakout: [53, 80, 693],
  // The table and the rail of pairs won.
  memory: [12, 60, 648],
  // The five lanes and the canyon's edges, without the rows of figures.
  tapdodge: [68, 58, 664],
};
/**
 * These spread their action out: play on for this many steps past the warm-up
 * and keep the busiest stretch.
 */
const SEARCH = { runner: 60 * 25, breakout: 60 * 30, tapdodge: 60 * 60 };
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
const record = async ({ id, steps, search, every, width, height, frame, scale, blend }) => {
  const gc = window.__gc;
  const g = gc.game();
  const source = document.querySelector('[data-testid="game-capture-canvas"]');
  const small = document.createElement('canvas');
  small.width = width;
  small.height = height;
  const ctx = small.getContext('2d');
  ctx.imageSmoothingQuality = 'high';

  const [fx, fy, fw] = frame;
  const fh = (fw * height) / width;

  let heldFor = 0;
  let turn = 0;
  let armed = false;
  let burst = -1000;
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
      // Coins and hazards inside the frame; nothing once the run is over.
      busy: () =>
        g.gameState !== 'playing'
          ? -100
          : [...g.coins, ...g.obstacles, ...g.flyingEnemies, ...g.hoverEnemies].filter(
              o => o.position.x > 60 && o.position.x < fx + fw
            ).length,
    },
    snake: {
      setup() {
        gc.press('ArrowRight', 2);
        gc.step(8);
        // Long enough to read as a snake, and to have to steer around itself.
        g.snake = Array.from({ length: 15 }, (_, i) => ({ x: 19 - i, y: 12 }));
        g.prevTail = { x: 4, y: 12 };
        g.turns.force('right');
        g.food.setPosition(24, 7);
      },
      play() {
        if (g.turns.pending.length > 0) return;
        const head = g.snake[0];
        const steps = { right: [1, 0], left: [-1, 0], down: [0, 1], up: [0, -1] };
        const back = { right: 'left', left: 'right', up: 'down', down: 'up' };
        const heading = g.turns.heading;
        const dx = g.food.x - head.x;
        const dy = g.food.y - head.y;
        const across = dx > 0 ? 'right' : 'left';
        const along = dy > 0 ? 'down' : 'up';
        // Toward the apple by the longer way first, then straight on, then anywhere free.
        const wanted = [
          ...(Math.abs(dx) >= Math.abs(dy) ? [dx && across, dy && along] : [dy && along, dx && across]),
          heading,
          'up',
          'right',
          'down',
          'left',
        ].filter(Boolean);
        const body = g.snake.slice(0, -1);
        const free = dir => {
          const x = head.x + steps[dir][0];
          const y = head.y + steps[dir][1];
          return (
            dir !== back[heading] &&
            x >= 0 && y >= 0 && x < 31 && y < 19 &&
            !body.some(cell => cell.x === x && cell.y === y)
          );
        };
        const go = wanted.find(free);
        if (go && go !== heading) g.turns.push(go);
      },
      // The head, leaning toward the apple, so both are in the picture.
      aim() {
        const at = cell => [28 + (cell.x + 0.5) * 24, 82 + (cell.y + 0.5) * 24];
        const [hx, hy] = at(g.snake[0]);
        const [ax, ay] = at(g.food);
        return [hx + Math.max(-90, Math.min(90, (ax - hx) * 0.4)), hy + Math.max(-70, Math.min(70, (ay - hy) * 0.4))];
      },
      within: [14, 68, 786, 550],
    },
    minesweeper: {
      setup() {
        // One click puts the how-to card away. The clip opens the ground itself.
        const L = g.layout;
        gc.click(L.board.x + L.cell * 4.5, L.board.y + L.cell * 2.5, 0, 2);
        gc.step(30);
      },
      play(step) {
        const L = g.layout;
        const B = g.board;
        const at = (r, c, button) =>
          gc.click(L.board.x + L.cell * (c + 0.5), L.board.y + L.cell * (r + 0.5), button, 1);
        const opened = B.cells.some(row => row.some(cell => cell.revealed));
        // The first move opens a stretch of ground; it waits for the clip to begin.
        if (!opened) {
          if (step === 40) at(2, 4, 0);
          return;
        }
        if (step % 20 !== 12) return;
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
        // In the rows the frame shows, while there is anything left there.
        const shown = frontier.filter(cell => cell.r < 6);
        const from = shown.length ? shown : frontier;
        const pick = from[(turn++ * 7) % Math.max(1, from.length)];
        if (pick) at(pick.r, pick.c, pick.mine ? 2 : 0);
      },
    },
    breakout: {
      setup() {
        gc.press('Space');
        gc.step(30);
        g.splitBalls();
      },
      play(step) {
        // Keep several balls in the air, and go to the lowest falling one.
        if (step % 40 === 20 && g.balls.length < 4) g.splitBalls();
        // A score cut in half by the frame's edge reads as a smear.
        g.particles.popups = g.particles.popups.filter(p => p.x > fx + 56 && p.x < fx + fw - 56);
        // A blast now and then: the next brick hit takes its neighbours with it.
        if (step % 170 === 60) g.powers.blast = true;
        if (armed && !g.powers.blast) burst = step;
        armed = g.powers.blast;
        const ball =
          g.balls.filter(b => b.vy > 0).sort((a, b) => b.y - a.y)[0] ?? g.balls[0];
        if (ball) g.paddle.cx = ball.x + 24 * Math.sin(step / 90);
      },
      busy: step =>
        g.gameState !== 'playing'
          ? -100
          : g.balls.filter(b => b.y < 560).length * 2 +
            g.capsules.length +
            // A wall still standing reads as the game; an empty field does not.
            Math.min(30, g.bricks.filter(b => b.alive).length) * 0.4 +
            (step - burst > 20 && step - burst < 90 ? 10 : 0),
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
  const warmup = { runner: 150, snake: 0, minesweeper: 0, breakout: 60, memory: 0, tapdodge: 1500 }[
    id
  ];
  for (let step = 0; step < warmup; step += 1) {
    pilot.play(step);
    gc.step(1);
  }
  const frames = [];
  const stills = [];
  const busy = [];
  // A pilot with an `aim` has the view follow it, eased, inside `within`.
  const [x0, y0, x1, y1] = pilot.within ?? [0, 0, 800, 600];
  const look = () => {
    const [ax, ay] = pilot.aim();
    return [
      Math.max(x0, Math.min(x1 - fw, ax - fw / 2)),
      Math.max(y0, Math.min(y1 - fh, ay - fh / 2)),
    ];
  };
  let [vx, vy] = pilot.aim ? look() : [fx, fy];
  for (let step = 0; step < steps + search + blend * every; step += 1) {
    pilot.play(step);
    gc.step(1);
    if (pilot.aim) {
      const [tx, ty] = look();
      vx += (tx - vx) * 0.045;
      vy += (ty - vy) * 0.045;
    }
    if (step % every === 0) {
      ctx.drawImage(source, vx * scale, vy * scale, fw * scale, fh * scale, 0, 0, width, height);
      frames.push(small.toDataURL('image/jpeg', 0.95));
      // The still is downloaded with the page, so it is squeezed harder.
      stills.push(small.toDataURL('image/jpeg', 0.72));
      busy.push(pilot.busy?.(step) ?? 0);
    }
  }
  const length = steps / every;
  const total = from => busy.slice(from, from + length).reduce((a, b) => a + b, 0);
  // The frames before the start are what the end dissolves into.
  let start = blend;
  for (let from = blend + 1; from <= frames.length - length; from += 1) {
    if (total(from) > total(start)) start = from;
  }
  // A loop that ends where it began does not jump: the last frames fade into
  // the ones that came just before the first.
  const picture = async url => createImageBitmap(await (await fetch(url)).blob());
  for (let i = 0; i < blend; i += 1) {
    const at = start + length - blend + i;
    ctx.globalAlpha = 1;
    ctx.drawImage(await picture(frames[at]), 0, 0);
    ctx.globalAlpha = (i + 1) / (blend + 1);
    ctx.drawImage(await picture(frames[at - length]), 0, 0);
    frames[at] = small.toDataURL('image/jpeg', 0.95);
  }
  ctx.globalAlpha = 1;
  const kept = busy.slice(start, start + length);
  // The still is the fullest moment; where nothing counts, a little past halfway.
  const fullest = Math.max(...kept);
  const still = fullest > 0 ? kept.indexOf(fullest) : Math.floor(length * 0.6);
  // The same moment at half size, for where the clips play small.
  const half = document.createElement('canvas');
  half.width = width / 2;
  half.height = height / 2;
  const halfCtx = half.getContext('2d');
  halfCtx.imageSmoothingQuality = 'high';
  halfCtx.drawImage(await picture(frames[start + still]), 0, 0, half.width, half.height);
  return {
    frames: frames.slice(start, start + length),
    still: stills[start + still],
    smallStill: half.toDataURL('image/jpeg', 0.72),
    state: gc.state(),
  };
};

const bytes = dataUrl => Buffer.from(dataUrl.split(',')[1], 'base64');

const ffmpeg = findFfmpeg();
mkdirSync(OUT, { recursive: true });
if (WHOLE && !DEBUG) throw new Error('PREVIEW_WHOLE needs PREVIEW_DEBUG, a folder for the frames');
const shared = process.env.PREVIEW_CDP;
const browser = FROM
  ? null
  : shared
  ? await chromium.connectOverCDP(
      // The browser names its own address; it is reached at the one given.
      (await (await fetch(`${shared}/json/version`)).json()).webSocketDebuggerUrl.replace(
        /^ws:\/\/[^/]+/,
        shared.replace(/^http/, 'ws')
      )
    )
  : await chromium.launch({
      executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE?.replace(/^~/, homedir()),
    });
const context = await browser?.newContext({ viewport: { width: 860, height: 700 } });
const page = await context?.newPage();
if (DEBUG) mkdirSync(DEBUG, { recursive: true });
const only = process.argv.slice(2);
let total = 0;

for (const id of only.length ? only : GAMES) {
  let frames;
  let poster;
  let smallPoster;
  let state = 'saved frames';
  if (FROM) {
    const dir = path.join(FROM, id);
    if (!existsSync(dir)) {
      console.log(`${id.padEnd(12)} has no frames in ${FROM}`);
      continue;
    }
    const names = readdirSync(dir).filter(name => /^\d+\.jpg$/.test(name)).sort();
    frames = names.map(name => readFileSync(path.join(dir, name)));
    poster = readFileSync(path.join(dir, 'still.jpg'));
    smallPoster = readFileSync(path.join(dir, 'still-small.jpg'));
  } else {
    // A game whose page will not load (a busy server, a file half saved) keeps
    // the clip it has.
    let loaded = false;
    for (let attempt = 0; attempt < 3 && !loaded; attempt += 1) {
      try {
        await page.goto(`${URL_BASE}/dev/game?game=${id}&seed=7&scale=${SCALE}`, {
          waitUntil: 'domcontentloaded',
          timeout: 60_000,
        });
        await page.waitForFunction(() => window.__gc?.ready === true, undefined, { timeout: 60_000 });
        loaded = true;
      } catch {
        // Try again.
      }
    }
    if (!loaded) {
      console.log(`${id.padEnd(12)} did not load: left as it was`);
      continue;
    }
    const got = await page.evaluate(record, {
      id,
      steps: STEPS,
      search: SEARCH[id] ?? 0,
      every: EVERY,
      width: WHOLE ? 800 : WIDTH,
      height: WHOLE ? 600 : HEIGHT,
      frame: WHOLE ? [0, 0, 800] : FRAME[id],
      scale: SCALE,
      blend: BLEND,
    });
    frames = got.frames.map(bytes);
    poster = bytes(got.still);
    smallPoster = bytes(got.smallStill);
    state = got.state;
  }
  if (KEEP && !WHOLE) {
    mkdirSync(path.join(KEEP, id), { recursive: true });
    frames.forEach((frame, at) =>
      writeFileSync(path.join(KEEP, id, `${String(at).padStart(2, '0')}.jpg`), frame)
    );
    writeFileSync(path.join(KEEP, id, 'still.jpg'), poster);
    writeFileSync(path.join(KEEP, id, 'still-small.jpg'), smallPoster);
  }
  if (DEBUG) {
    for (const at of [0, 10, 20, 30, 40, 50, 56, 59]) {
      writeFileSync(path.join(DEBUG, `${id}-${String(at).padStart(2, '0')}.jpg`), frames[at]);
    }
    writeFileSync(path.join(DEBUG, `${id}-still.jpg`), poster);
  }
  if (WHOLE) {
    console.log(`${id.padEnd(12)} whole frames written, ended in "${state}"`);
    continue;
  }
  const encode = (file, bitrate, scale) => {
    const encoded = spawnSync(
      ffmpeg,
      [
        ...['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS)],
        ...['-c:v', 'mjpeg', '-i', 'pipe:0', '-an', '-c:v', 'libvpx'],
        // The slow, careful encoder: one of these plays large on the front page.
        ...['-deadline', 'best', '-cpu-used', '0', '-auto-alt-ref', '1', '-lag-in-frames', '16'],
        ...(scale ? ['-vf', `scale=${scale}`] : []),
        ...['-b:v', bitrate, '-crf', '24', '-pix_fmt', 'yuv420p', file],
      ],
      { input: Buffer.concat(frames), maxBuffer: 1 << 26 }
    );
    if (encoded.status !== 0) throw new Error(`${id}: ${encoded.stderr}`);
    return statSync(file).size;
  };
  const size = encode(path.join(OUT, `${id}.webm`), BITRATE);
  const small = encode(
    path.join(OUT, `${id}-small.webm`),
    SMALL.bitrate,
    `${SMALL.width}:${SMALL.height}`
  );
  // The stills: what reduced motion and data saver get, and the videos' posters.
  writeFileSync(path.join(OUT, `${id}.jpg`), poster);
  writeFileSync(path.join(OUT, `${id}-small.jpg`), smallPoster);
  total += size + small + poster.length + smallPoster.length;
  const kb = n => (n / 1024).toFixed(0).padStart(4);
  console.log(
    `${id.padEnd(12)} loop ${kb(size)} KB  still ${kb(poster.length)} KB  small ${kb(small)} and ${kb(
      smallPoster.length
    )} KB  ${frames.length} frames, ended in "${state}"`
  );
}

if (!DEBUG) console.log(`total ${(total / 1024).toFixed(0)} KB`);
await context?.close();
// A shared browser is left running for whoever else is using it.
if (!shared) await browser?.close();
process.exit(0);
