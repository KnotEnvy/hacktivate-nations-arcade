/**
 * The upright phone: the sand is taller and the readouts larger, and nothing
 * else about the game may change with it.
 */
import { initGame } from '@/games/shared/gameTestHarness';
import { BattleArenaGame } from '../BattleArenaGame';
import { draftBoons } from '../content/boons';
import { aim, held } from '../render/camera';
import { setView, viewFor, WIDE } from '../render/view';
import { parseProgress } from '../save/progress';
import {
  bracketHots,
  draftHots,
  endingHots,
  resultsHots,
  type Summary,
} from '../screens/between';
import type { Hot } from '../screens/menu';
import { selectHots } from '../screens/select';
import { titleHots } from '../screens/title';
import { trialHots } from '../screens/trials';
import { strikeFighter } from '../sim/combat';
import { alive, setState } from '../sim/fighter';
import { newRun, planBout } from '../sim/run';
import { Bot } from '../testing/bot';
import { keysFor } from '../testing/drive';

// The shared canvas mock remembers every call, which a long bout cannot afford.
const noop = (): void => {};
const gradient = { addColorStop: noop };
const answers: Record<string, unknown> = {
  createLinearGradient: () => gradient,
  createRadialGradient: () => gradient,
  createPattern: () => null,
  getLineDash: () => [],
};

interface Lettering {
  value: string;
  size: number;
}

/** A context that remembers how large every word came out on the canvas. */
function reading(): { ctx: CanvasRenderingContext2D; words: Lettering[] } {
  const words: Lettering[] = [];
  const stack: number[] = [];
  let scale = 1;
  const state: Record<string | symbol, unknown> = { font: '10px sans' };
  const calls: Record<string, unknown> = {
    ...answers,
    save: () => stack.push(scale),
    restore: () => (scale = stack.pop() ?? 1),
    scale: (x: number) => (scale *= Math.abs(x)),
    fillText: (value: string) => {
      const px = Number(/([\d.]+)px/.exec(String(state.font))?.[1]);
      words.push({ value: String(value), size: px * scale });
    },
    measureText: (value: string) => ({ width: value.length * 12 }),
  };
  const ctx = new Proxy(state, {
    get: (t, key) =>
      (calls as Record<string | symbol, unknown>)[key] ??
      (key in t ? t[key] : noop),
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, words };
}

HTMLCanvasElement.prototype.getContext = function () {
  return reading().ctx;
} as unknown as HTMLCanvasElement['getContext'];

/** The parts of the game a test has to reach into. */
interface Inside {
  go(screen: string, focus?: string): void;
  finishBout(won: boolean): void;
  onRender(ctx: CanvasRenderingContext2D): void;
  onRenderEnded(ctx: CanvasRenderingContext2D): void;
}

function bench(height = 600, seed = 11) {
  let state = seed;
  jest.spyOn(Math, 'random').mockImplementation(() => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  });
  const game = new BattleArenaGame();
  const h = initGame(game);
  const keys = new Set<string>();
  jest
    .mocked(h.services.input.isKeyPressed)
    .mockImplementation((code: string) => keys.has(code));
  game.resize?.(800, height);
  const inside = game as unknown as Inside;
  const run = (frames: number) => {
    for (let i = 0; i < frames; i++) game.update(1 / 60);
  };
  const press = (code: string) => {
    keys.add(code);
    run(2);
    keys.delete(code);
    run(2);
  };
  /** The words of one picture. */
  const picture = (ended = false) => {
    const { ctx, words } = reading();
    if (ended) inside.onRenderEnded(ctx);
    else inside.onRender(ctx);
    return words;
  };
  run(2);
  return { game, inside, keys, run, press, picture };
}

type Bench = ReturnType<typeof bench>;

/** Fells every rival with real blows. */
function clearSand(b: Bench): void {
  const w = b.game.world;
  const me = w.fighters.find(f => f.isPlayer)!;
  for (const f of w.fighters) {
    if (f === me || f.state === 'ko') continue;
    f.invuln = 0;
    setState(f, 'free');
    strikeFighter(
      w,
      me,
      f,
      { dmg: 9999, poise: 0, push: 0, unblockable: true },
      { source: 'script', moveId: 'test', x: me.x, y: me.y, sweet: false }
    );
  }
}

function until(b: Bench, done: () => boolean): void {
  for (let i = 0; i < 900 && !done(); i++) b.run(1);
  expect(done()).toBe(true);
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  jest.restoreAllMocks();
  setView(600);
});

const HEIGHTS = [800, 960, 1340, 1650];

const summary = (trial: boolean): Summary => ({
  headline: 'Fell in bout 3',
  victory: false,
  stats: [
    ['SCORE', '526'],
    ['FELLED', '1'],
    ['BOUTS', '1'],
    ['PARRIES', '0'],
  ],
  xpBefore: 0,
  xpAfter: 72,
  level: 1,
  levelFrom: 0,
  levelTo: 300,
  next: 'Guards fold to the heavy. Parry the wind-up.',
  unlocks: ['Sun Thrust unlocked', 'A new colour for Vela Marr'],
  trial,
});

function everyMenu(): Array<[string, Hot[]]> {
  const p = parseProgress(null);
  const saved = parseProgress(null);
  saved.checkpoint = { mode: 'gauntlet', round: 2, kind: 'vela' } as never;
  const run = newRun('gauntlet', 'vela', 'squire', 5);
  planBout(run);
  return [
    ['title', titleHots(p)],
    ['title with a saved run', titleHots(saved)],
    ['select', selectHots()],
    ['trials', trialHots()],
    ['draft', draftHots(draftBoons(run.boons, run.rng))],
    ['bracket', bracketHots()],
    ['ending', endingHots()],
    ['results', resultsHots(summary(false))],
    ['trial results', resultsHots(summary(true))],
  ];
}

it('gives every menu thumb-sized buttons that stay apart', () => {
  for (const height of HEIGHTS) {
    setView(height);
    for (const [name, hots] of everyMenu()) {
      for (const a of hots) {
        const where = `${name} ${a.id} at ${height}`;
        expect([where, a.x >= 0 && a.x + a.w <= 800]).toEqual([where, true]);
        expect([where, a.y >= 0 && a.y + a.h <= height]).toEqual([where, true]);
        expect([where, a.w >= 110]).toEqual([where, true]);
        // Twelve drills share the shortest screen; elsewhere a full thumb.
        const least = height < 960 ? 84 : 100;
        expect([where, a.h >= least]).toEqual([where, true]);
        for (const b of hots) {
          if (a === b) continue;
          const apart =
            a.x + a.w <= b.x ||
            b.x + b.w <= a.x ||
            a.y + a.h <= b.y ||
            b.y + b.h <= a.y;
          expect([where, b.id, apart]).toEqual([where, b.id, true]);
        }
      }
    }
  }
});

const small = (words: Lettering[], least: number) =>
  words.filter(w => w.value && w.size < least - 0.01);

it.each([960, 1340])('letters every screen for a small phone at %i', height => {
  const b = bench(height);
  expect(small(b.picture(), 28)).toEqual([]); // title
  b.press('Enter');
  expect(b.game.screen).toBe('select');
  expect(small(b.picture(), 28)).toEqual([]);
  b.inside.go('trials');
  expect(small(b.picture(), 28)).toEqual([]);

  b.game.startRun('vela');
  b.run(40);
  expect(small(b.picture(), 28)).toEqual([]); // the call to the sand
  b.press('Enter');
  expect(b.game.screen).toBe('fight');
  const ready = b.picture();
  expect(ready.map(w => w.value)).toEqual(
    expect.arrayContaining(['READY', 'Tap to start now', 'Stick', 'Hit x3'])
  );
  expect(ready.map(w => w.value)).not.toContain('WASD');
  expect(small(ready, 28)).toEqual([]);
  b.run(100);
  expect(small(b.picture(), 28)).toEqual([]);

  clearSand(b);
  until(b, () => b.game.screen === 'verdict');
  b.run(30);
  expect(small(b.picture(), 28)).toEqual([]);
  until(b, () => b.game.screen === 'draft');
  b.run(40);
  expect(small(b.picture(), 28)).toEqual([]);

  b.game.run!.round = 2; // a champion's bout
  (b.game as unknown as { startBout(): void }).startBout();
  b.run(30);
  expect(small(b.picture(), 28)).toEqual([]);
  b.press('Enter');
  b.run(100);
  expect(small(b.picture(), 28)).toEqual([]);

  b.game.run!.victory = true;
  b.inside.go('ending', 'on');
  b.run(300);
  expect(small(b.picture(), 28)).toEqual([]);
  b.game.run!.victory = false;

  b.inside.finishBout(false);
  until(b, () => b.game.screen === 'results');
  b.run(90);
  expect(small(b.picture(), 28)).toEqual([]);
  // The shell shrinks the picture once the run has ended.
  const ended = b.picture(true);
  expect(ended.map(w => w.value)).not.toContain('LEAVE THE SAND');
  expect(small(ended, 42)).toEqual([]);

  b.game.restart();
  b.game.progress.mode = 'tournament';
  b.game.startRun('vela');
  expect(b.game.screen).toBe('bracket');
  expect(small(b.picture(), 28)).toEqual([]);
  b.game.startTrial('vela-parry');
  b.run(40);
  b.press('Enter');
  b.run(100);
  expect(small(b.picture(), 28)).toEqual([]);
});

/** Plays a seeded gauntlet by bot and notes how it stood as it went. */
function play(height: number, turnAt: number[] = []): string[] {
  jest.restoreAllMocks();
  localStorage.clear(); // each run starts from the same empty record
  const b = bench(height, 23);
  b.game.startRun('vela');
  let bot = new Bot('sharp', 5);
  const log: string[] = [];
  for (let frame = 0; frame < 60 * 80; frame++) {
    if (turnAt.includes(frame)) {
      b.game.resize?.(800, frame % 2 ? 600 : 1340);
    }
    b.keys.clear();
    if (b.game.screen === 'fight') {
      for (const key of keysFor(bot.act(b.game.world))) b.keys.add(key);
    } else if (frame % 12 < 2) b.keys.add('Enter');
    if (b.game.screen === 'intro') bot = new Bot('sharp', 5);
    b.game.update(1 / 60);
    if (frame % 30 === 0) {
      b.picture();
      const w = b.game.world;
      const stood = w.fighters.map(
        f => `${f.x.toFixed(3)},${f.y.toFixed(3)},${f.hp.toFixed(2)},${f.state}`
      );
      log.push(
        `${b.game.screen} ${b.game.getScore().score} ${stood.join(' ')}`
      );
    }
  }
  return log;
}

it('plays a seeded run the same upright as on a desktop', () => {
  const wide = play(600);
  const tall = play(1340);
  expect(wide.some(line => line.startsWith('fight'))).toBe(true);
  expect(wide.some(line => line.startsWith('draft'))).toBe(true);
  expect(tall).toEqual(wide);
  // And turned back and forth in the middle of it all.
  expect(play(600, [301, 700, 1101, 2000, 2901])).toEqual(wide);
}, 60_000);

it('keeps the run, and what was chosen, when the phone turns', () => {
  const b = bench();
  b.press('Enter');
  b.press('ArrowLeft');
  const chosen = b.game.focus;
  b.game.resize?.(800, 1340);
  b.run(2);
  expect(b.game.screen).toBe('select');
  expect(b.game.focus).toBe(chosen);

  b.game.startRun('vela');
  b.run(40);
  b.press('Enter');
  b.run(90);
  const w = b.game.world;
  const time = w.time;
  const stood = JSON.stringify(w.fighters.map(f => [f.x, f.y, f.hp]));
  b.game.resize?.(800, 600);
  b.picture();
  expect(b.game.world).toBe(w);
  expect(b.game.screen).toBe('fight');
  expect(JSON.stringify(w.fighters.map(f => [f.x, f.y, f.hp]))).toBe(stood);
  b.run(30);
  expect(b.game.world.time).toBeGreaterThan(time);
});

it('moves in close without losing anything a desktop would show', () => {
  const b = bench();
  b.game.startRun('vela');
  b.run(40);
  b.press('Enter');
  const bot = new Bot('sharp', 9);
  let looked = 0;
  let closer = 0;
  for (let frame = 0; frame < 2400; frame++) {
    if (b.game.screen !== 'fight') {
      if (b.game.screen === 'results') break;
      b.keys.clear();
      if (frame % 12 < 2) b.keys.add('Enter');
      b.run(1);
      continue;
    }
    b.keys.clear();
    for (const key of keysFor(bot.act(b.game.world))) b.keys.add(key);
    b.run(1);
    const w = b.game.world;
    const me = w.fighters.find(f => f.isPlayer)!;
    if (frame % 15 || !alive(me)) continue;
    const wide = aim(WIDE, w, me);
    const a = held(wide.x, wide.y, wide.zoom, 600);
    for (const height of HEIGHTS) {
      const v = viewFor(height);
      const tall = aim(v, w, me);
      const t = held(tall.x, tall.y, tall.zoom, height);
      if (height === 1340 && tall.zoom > wide.zoom + 0.05) closer += 1;
      for (const f of w.fighters) {
        if (!alive(f)) continue;
        const x = (400 + f.x - a.x) * wide.zoom + 400;
        const y = (WIDE.cy + f.y * WIDE.squash - a.y) * wide.zoom + 300;
        if (x < 0 || x > 800 || y < WIDE.top || y > WIDE.bottom) continue;
        looked += 1;
        const across = (400 + f.x - t.x) * tall.zoom + 400;
        const down = (v.cy + f.y * v.squash - t.y) * tall.zoom + height / 2;
        const where = `frame ${frame} at ${height}, ${f.name}`;
        expect([where, across > -1 && across < 801]).toEqual([where, true]);
        expect([where, down > v.top + 10 && down < v.bottom + 60]).toEqual([
          where,
          true,
        ]);
      }
    }
  }
  expect(looked).toBeGreaterThan(200);
  // A duel at close quarters is framed closer than on a desktop.
  expect(closer).toBeGreaterThan(5);
});
