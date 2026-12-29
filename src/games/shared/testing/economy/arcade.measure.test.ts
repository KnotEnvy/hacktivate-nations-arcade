// Payout measurement: the Free Play arcade games. See record.ts to run it.

import { boot } from '@/games/breakout/testing/rig';
import { playBot } from '@/games/breakout/testing/bot';
import { MemoryMatchGame } from '@/games/memory/MemoryMatchGame';
import { DIFFICULTIES } from '@/games/minesweeper/systems/Board';
import { RunnerGame } from '@/games/runner/RunnerGame';
import { SnakeGame } from '@/games/snake/SnakeGame';
import { COLS, ROWS } from '@/games/snake/constants';
import { DIRS, DIR_VEC, OPPOSITE, type Dir } from '@/games/snake/systems/TurnQueue';
import { TapDodgeGame } from '@/games/tapdodge/TapDodgeGame';
import {
  LEVELS, LONG, RUNS, proof, quietGame, record, sample, seeded, seedRandom,
  type Level, type Sample,
} from './record';

const DT = 1 / 60;
afterEach(() => jest.restoreAllMocks());

const measure = (name: string, play: (level: Level, seed: number) => Sample, runs = RUNS) =>
  proof(name, () => {
    it.each(LEVELS)('%s', level => {
      const out = Array.from({ length: runs }, (_, i) => {
        seedRandom(101 + i * 17);
        const result = play(level, 7 + i * 13);
        jest.restoreAllMocks();
        return result;
      });
      record(name, level, out);
    }, LONG);
  });

// ---- Runner: reflexes, with some hazards simply not seen --------------------

const RUNNER = { beginner: 0.16, average: 0.07, good: 0.022 };

/* eslint-disable @typescript-eslint/no-explicit-any */
measure('runner', (level, seed) => {
  const h = quietGame(new RunnerGame());
  const g = h.game as any;
  const input = h.services.input as any;
  const want = { jump: false, slide: false, left: false, right: false };
  input.isActionPressed = () => want.jump;
  input.isDownPressed = () => want.slide;
  input.isLeftPressed = () => want.left;
  input.isRightPressed = () => want.right;
  g.gameState = 'playing';
  const rng = seeded(seed);
  const missed = new WeakMap<object, boolean>();
  const seen = (thing: object) => {
    let miss = missed.get(thing);
    if (miss === undefined) missed.set(thing, (miss = rng() < RUNNER[level]));
    return !miss;
  };
  let hold = 0;
  for (let frame = 0; frame < 60 * 900; frame++) {
    if (g.gameState !== 'playing' && g.gameState !== 'boss-victory') break;
    want.jump = want.slide = want.left = want.right = false;
    if (g.gameState === 'playing') {
      const pxPerSecond = 200 * g.gameSpeed;
      const edge = g.player.position.x + 32;
      const within = (x: number, s: number) => x - edge > -14 && x - edge < pxPerSecond * s;
      let jump = false;
      const boss = g.boss;
      if (hold > 0) jump = true;
      else if (boss && !boss.isDefeated() && boss.getPhase() !== 'intro') {
        if (g.bossProjectiles.some((p: any) => seen(p) && within(p.position.x, 0.18))) want.slide = true;
        else if (g.groundPounds.some((p: any) => seen(p) && within(p.position.x, 0.25))) jump = true;
        else if (!g.player.getIsGrounded()) want.right = true;
        else if (boss.isExposed()) {
          const offset = boss.position.x - 10 - (g.player.position.x + 16);
          if (Math.abs(offset) > 14) want[offset < 0 ? 'left' : 'right'] = true;
          else jump = g.groundY - boss.position.y < 190;
        }
      } else {
        for (const o of g.obstacles) {
          if (!seen(o)) continue;
          if (o.type === 'high-barrier') {
            const lead = o.position.x - edge;
            if (lead > -(o.size.x + 40) && lead < pxPerSecond * 0.2) want.slide = true;
          } else if (within(o.position.x, 0.3)) jump = true;
        }
        if (g.hoverEnemies.some((e: any) => seen(e) && within(e.position.x, 0.28))) jump = true;
        if (g.flyingEnemies.some((e: any) => seen(e) && within(e.position.x, 0.2))) want.slide = true;
      }
      if (jump && hold === 0) hold = 12;
      else if (hold > 0) hold--;
      want.jump = jump && hold > 0;
    }
    h.game.update(DT);
  }
  return sample(h);
});

// ---- Snake: nearest food by breadth-first search, with slips ----------------

const SNAKE = {
  beginner: { slip: 0.05, greed: 0.35 },
  average: { slip: 0.022, greed: 0.65 },
  good: { slip: 0.007, greed: 0.95 },
};
const KEY: Record<Dir, string> = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };

function snakeTurn(g: any, coins: boolean): Dir | null {
  const key = (p: any) => `${p.x},${p.y}`;
  const head = g.snake[0];
  const heading: Dir = g.turns.last();
  const blocked = new Set(g.snake.slice(0, -1).map(key));
  const ahead = (c: any, d: Dir) => ({ x: c.x + DIR_VEC[d].x, y: c.y + DIR_VEC[d].y });
  const free = (c: any) => c.x >= 0 && c.x < COLS && c.y >= 0 && c.y < ROWS && !blocked.has(key(c));
  const room = (start: any) => {
    const seen = new Set([key(start)]);
    const queue = [start];
    while (queue.length && seen.size < 400) {
      const c = queue.shift();
      for (const d of DIRS) {
        const n = ahead(c, d);
        if (!seen.has(key(n)) && free(n)) { seen.add(key(n)); queue.push(n); }
      }
    }
    return seen.size;
  };
  const legal = DIRS.filter(d => d !== OPPOSITE[heading] && free(ahead(head, d)));
  if (!legal.length) return null;
  const targets = new Set<string>(coins ? g.coins.map(key) : []);
  if (g.food.isPlaced()) targets.add(key(g.food));
  let pick: Dir | null = null;
  const first = new Map<string, Dir>();
  const queue: any[] = [];
  for (const d of legal) { const n = ahead(head, d); first.set(key(n), d); queue.push(n); }
  while (queue.length) {
    const c = queue.shift();
    if (targets.has(key(c))) { pick = first.get(key(c))!; break; }
    for (const d of DIRS) {
      const n = ahead(c, d);
      if (!first.has(key(n)) && free(n)) { first.set(key(n), first.get(key(c))!); queue.push(n); }
    }
  }
  if (!pick || room(ahead(head, pick)) < Math.min(g.snake.length + 2, 300)) {
    let best = -1;
    for (const d of legal) { const r = room(ahead(head, d)); if (r > best) { best = r; pick = d; } }
  }
  return pick;
}

measure('snake', (level, seed) => {
  const h = quietGame(new SnakeGame());
  const g = h.game as any;
  const rng = seeded(seed);
  const skill = SNAKE[level];
  let lastHead = '';
  let wantsCoins = true;
  for (let f = 0; f < 60 * 900 && !h.game.isGameOver?.(); f++) {
    h.held.clear();
    const head = `${g.snake[0].x},${g.snake[0].y}`;
    const waiting = g.gameState === 'ready' || g.gameState === 'respawn';
    if ((g.gameState === 'playing' && head !== lastHead) || (waiting && f % 20 === 5)) {
      if (f % 180 === 0 || head !== lastHead) wantsCoins = rng() < skill.greed;
      // A slip is a turn missed or a wrong one.
      if (!waiting && rng() < skill.slip) {
        if (rng() < 0.5) h.held.add(KEY[DIRS[Math.floor(rng() * 4)]]);
      } else {
        const d = snakeTurn(g, wantsCoins);
        if (d && (waiting || d !== g.turns.last())) h.held.add(KEY[d]);
      }
    }
    lastHead = head;
    h.game.update(DT);
  }
  return sample(h);
});

// ---- Tap Dodge: reads the nearest row, sometimes not at all -----------------

const DODGE = {
  beginner: { lapse: 0.14, reaction: 0.3 },
  average: { lapse: 0.06, reaction: 0.22 },
  good: { lapse: 0.018, reaction: 0.18 },
};

measure('tapdodge', (level, seed) => {
  const h = quietGame(new TapDodgeGame());
  const g = h.game as any;
  const rng = seeded(seed);
  const skill = DODGE[level];
  for (let i = 0; i < 20; i++) h.game.update(DT);
  h.held.add('Space');
  h.game.update(DT);
  h.held.clear();
  h.game.update(DT);
  let time = 0;
  let planned = -1;
  let last = -1;
  const queue: Array<{ at: number; key: string }> = [];
  for (let i = 0; i < 60 * 900 && g.gameState === 'play'; i++) {
    time += DT;
    h.held.clear();
    const ship = g.player.hitbox();
    let nearest: any[] | null = null;
    let id = -1;
    let front = -Infinity;
    for (const o of g.obstacles) {
      if (o.destroyed || o.passed) continue;
      const b = o.hitbox();
      if (b.y > ship.y + ship.h) continue;
      if (b.y + b.h > front) { front = b.y + b.h; id = o.rowId; }
    }
    if (id >= 0) nearest = g.obstacles.filter((o: any) => o.rowId === id && !o.destroyed && !o.passed);
    if (nearest && id !== planned) {
      const laser = nearest.find(o => o.kind === 'laser');
      if (laser) {
        if ((ship.y - front) / g.progression.speed() <= 0.14 && g.player.canDodge()) {
          planned = id;
          if (rng() >= skill.lapse) queue.push({ at: time, key: laser.band === 'high' ? 'ArrowDown' : 'ArrowUp' });
        }
      } else {
        planned = id;
        const blocked = new Set(nearest.map(o => o.lane));
        const from = g.player.lane;
        // Goes for a coin in a safe lane, else steps the shortest way.
        const coin = g.coins.find((c: any) => !c.collected && c.y < ship.y && !blocked.has(c.lane));
        let target = from;
        for (let d = 0; d <= 4; d++) {
          const options = [from - d, from + d].filter(l => l >= 0 && l <= 4 && !blocked.has(l));
          if (options.length) { target = options.sort((a, b) => Math.abs(a - 2) - Math.abs(b - 2))[0]; break; }
        }
        if (coin && Number.isInteger(coin.lane) && !blocked.has(from)) target = coin.lane;
        if (rng() >= skill.lapse) {
          const key = target < from ? 'ArrowLeft' : 'ArrowRight';
          for (let k = 0; k < Math.abs(target - from); k++) queue.push({ at: time + skill.reaction + k * 0.14, key });
        }
      }
    }
    const next = queue[0];
    if (next && next.at <= time && time - last >= 0.14) {
      h.held.add(next.key);
      queue.shift();
      last = time;
    }
    h.game.update(DT);
  }
  return sample(h);
});

// ---- Breakout: the suite's reflex bot, seeing the ball late -----------------

const DELAY = { beginner: 0.24, average: 0.16, good: 0.08 };

measure('breakout', level => {
  const r = boot();
  playBot(r, 900, DELAY[level]);
  return sample(r.h);
}, Math.min(RUNS, 8));

// ---- Memory: recalls some of what it saw, thinks between cards --------------

const MEMORY = {
  beginner: { recall: 0.4, think: 2 },
  average: { recall: 0.65, think: 1.4 },
  good: { recall: 0.9, think: 0.9 },
};

measure('memory', (level, seed) => {
  const { recall, think } = MEMORY[level];
  const rand = seeded(seed);
  const h = quietGame(new MemoryMatchGame());
  const g = h.game as any;
  g.beginRun('classic', false);
  const memory = new Map<number, number>();
  let table = -1;
  let wait = 0;
  let t = 0;
  let first: any = null;
  const see = (c: any) => { if (rand() < recall) memory.set(c.id, c.value); };
  while (t < 1800 && !h.game.isGameOver?.()) {
    h.game.update(1 / 30);
    t += 1 / 30;
    if (g.tableIndex !== table) { table = g.tableIndex; memory.clear(); }
    if (g.phase !== 'play' || g.compare || g.reveal) continue;
    wait -= 1 / 30;
    if (wait > 0) continue;
    wait = think;
    const open = g.cards.filter((c: any) => !c.matched);
    const known = (c: any) => memory.has(c.id) && !c.faceUp;
    if (!first) {
      const byValue = new Map<number, any[]>();
      for (const c of open.filter(known)) byValue.set(c.value, [...(byValue.get(c.value) ?? []), c]);
      const pair = [...byValue.values()].find(p => p.length === 2);
      const unseen = open.filter((c: any) => !memory.has(c.id));
      const choice = pair ? pair[0] : (unseen[Math.floor(rand() * unseen.length)] ?? open[0]);
      if (g.pick(choice)) { see(choice); first = choice; }
    } else {
      const held = first;
      const partner = open.find((c: any) => c !== held && known(c) && memory.get(c.id) === held.value);
      const unseen = open.filter((c: any) => c !== held && !memory.has(c.id));
      const pool = unseen.length ? unseen : open.filter((c: any) => c !== held);
      const choice = partner ?? pool[Math.floor(rand() * pool.length)];
      if (g.pick(choice)) see(choice);
      first = null;
      for (const id of [...memory.keys()]) if (rand() < 0.03) memory.delete(id);
    }
  }
  return sample(h);
});

// ---- Minesweeper: from the scoring rules ------------------------------------
// One run is one field: 10 a safe cell opened; a win adds the clear bonus, 10
// a second under par, and one pickup per standing flag. The first press's
// opening (`OPENING` cells) is scored only by a win.

const MINES = {
  beginner: { field: 'easy', win: 0.45, winSeconds: 110, lossSeconds: 55, opened: 0.45, flags: 0.6 },
  average: { field: 'medium', win: 0.5, winSeconds: 270, lossSeconds: 140, opened: 0.45, flags: 0.7 },
  good: { field: 'medium', win: 0.8, winSeconds: 150, lossSeconds: 90, opened: 0.5, flags: 0.8 },
} as const;
const OPENING = { easy: 38, medium: 49 } as const;

measure('minesweeper', (level, seed) => {
  const skill = MINES[level];
  const spec = DIFFICULTIES[skill.field];
  const safe = spec.cols * spec.rows - spec.mines;
  const rng = seeded(seed);
  if (rng() < skill.win) {
    const seconds = skill.winSeconds * (0.8 + rng() * 0.4);
    return {
      score: safe * 10 + spec.clearBonus + Math.round(Math.max(0, spec.par - seconds) * 10),
      pickups: Math.round(spec.mines * skill.flags),
      seconds,
    };
  }
  const seconds = skill.lossSeconds * (0.5 + rng());
  const past = safe - OPENING[skill.field];
  return { score: Math.round(past * skill.opened * (0.4 + rng() * 1.2)) * 10, pickups: 0, seconds };
}, 200);
