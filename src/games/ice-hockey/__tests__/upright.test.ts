/**
 * The upright phone: the rink is turned to run up the screen, and nothing else
 * about the game may change with it.
 */
import { makeCanvas } from '@/games/shared/gameTestHarness';
import { TEAMS } from '../content/teams';
import { definition } from '../definition';
import {
  BOTTOM_BAND,
  TOP_BAND,
  toScreen,
  uprightZoom,
  type View,
} from '../render/view';
import { CY, GOAL_LINE, RINK_H, RINK_W } from '../sim/rink';
import { idleCommand, type Match } from '../sim/types';
import { Bot, SKILLS } from '../testing/bot';
import { Driver } from '../testing/driver';
import { quietCanvases } from '../testing/quiet';
import { startSeason } from '../testing/runs';
import { turnCommand } from '../ui/input';
import type { Button } from '../ui/menu';

quietCanvases();
beforeEach(() => localStorage.clear());

const TALL = 1340;

const fresh = (height = 600, seed = 7) => {
  const d = new Driver(makeCanvas(), seed);
  d.game.resize?.(800, height);
  return d;
};

interface Scened {
  scene: { view: View };
}
const viewOf = (d: Driver): View => (d.screen as unknown as Scened).scene.view;

interface Shooting {
  attempt: { match: Match };
  goals: boolean[][];
}

/** A league match, past the opening draw. */
function inPlay(d: Driver): Match {
  startSeason(d);
  d.click('play');
  const m = d.match!;
  for (let i = 0; i < 600 && m.phase !== 'play'; i++) d.frames(1);
  expect(m.phase).toBe('play');
  return m;
}

// ------------------------------------------------------------- lettering ---

interface Lettering {
  value: string;
  size: number;
}

/** A context that remembers how big every word came out. */
function reading(): { ctx: CanvasRenderingContext2D; words: Lettering[] } {
  const words: Lettering[] = [];
  const stack: number[] = [];
  let scale = 1;
  const state: Record<string | symbol, unknown> = { font: '10px sans' };
  const gradient = { addColorStop: () => {} };
  const calls: Record<string, (...a: never[]) => unknown> = {
    save: () => stack.push(scale),
    restore: () => (scale = stack.pop() ?? 1),
    scale: (x: number) => (scale *= Math.abs(x)),
    fillText: (value: string) => {
      const px = Number(/([\d.]+)px/.exec(String(state.font))?.[1]);
      words.push({ value: String(value), size: px * scale });
    },
    measureText: (value: string) => ({ width: value.length * 12 }),
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createPattern: () => null,
    getLineDash: () => [],
  };
  const ctx = new Proxy(state, {
    get: (t, key) =>
      (calls as Record<string | symbol, unknown>)[key] ??
      (key in t ? t[key] : () => {}),
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, words };
}

/** Jersey numbers are paint on a player, not words to read. */
const tiny = (words: Lettering[]) =>
  words.filter(w => w.size < 27.5 && !/^\d{1,2}$/.test(w.value));

function wellSet(d: Driver, height: number): void {
  const buttons: Button[] = d.buttons();
  for (const b of buttons) {
    const where = `${d.screenName} ${b.id} at ${height}`;
    expect([where, b.x >= 0 && b.x + b.w <= 800]).toEqual([where, true]);
    expect([where, b.y >= 0 && b.y + b.h <= height]).toEqual([where, true]);
    // 44 CSS px on a phone 320 wide.
    if (height >= 960) expect([where, b.h >= 110]).toEqual([where, true]);
    for (const other of buttons) {
      if (other === b) continue;
      const apart =
        b.x + b.w <= other.x ||
        other.x + other.w <= b.x ||
        b.y + b.h <= other.y ||
        other.y + other.h <= b.y;
      expect([where, other.id, apart]).toEqual([where, other.id, true]);
    }
  }
  const { ctx, words } = reading();
  d.game.render(ctx);
  expect(words.length).toBeGreaterThan(0);
  expect([d.screenName, height, tiny(words)]).toEqual([
    d.screenName,
    height,
    [],
  ]);
}

describe('the upright picture', () => {
  it('is asked for', () => {
    expect(definition.upright).toBe(true);
  });

  it('lays out every menu with thumb-sized buttons and readable words', () => {
    for (const height of [800, 960, 1340, 1650]) {
      localStorage.clear();
      const d = fresh(height);
      const see = () => {
        d.frames(1);
        wellSet(d, height);
      };
      see(); // title
      d.click('settings');
      see();
      d.click('back');
      for (const mode of ['exhibition', 'shootout']) {
        d.click(mode);
        see(); // your club
        d.click(`club-${TEAMS[0].id}`);
        see(); // their club
        d.click(`club-${TEAMS[1].id}`);
        see(); // the matchup
        d.click('back');
        d.click('back');
        d.click('back');
      }
      d.click('season');
      d.click(`club-${TEAMS[0].id}`);
      see(); // the league
      d.click('start');
      see(); // the hub
      d.click('tactics');
      see();
      d.click('back');
      d.click('training');
      see();
    }
  });

  it('keeps words readable through a match and its ending', () => {
    for (const height of [960, TALL]) {
      localStorage.clear();
      const d = fresh(height);
      const m = inPlay(d);
      const see = (n: number) => {
        d.frames(n);
        const { ctx, words } = reading();
        d.game.render(ctx);
        expect([height, tiny(words)]).toEqual([height, []]);
      };
      see(30);
      // A goal, and its replay.
      Object.assign(m.puck, { owner: -1, keeper: -1, x: 656, y: 212 });
      Object.assign(m.puck, { vx: 420, vy: 0 });
      m.goalies[1].y = 262;
      see(12);
      expect(m.score[0]).toBe(1);
      see(100);
      d.frames(500);
      // The final horn and the card.
      m.period = 3;
      m.phase = 'play';
      m.clock = 0.1;
      see(20);
      for (let i = 0; i < 900 && d.screenName === 'PlayScreen'; i++) {
        d.frames(1);
      }
      expect(d.screenName).toBe('ResultScreen');
      d.frames(60);
      wellSet(d, height);
    }
  });
});

describe('the stick on a turned rink', () => {
  it('moves the way it is pushed on the screen', () => {
    const view: View = {
      zoom: uprightZoom('auto', TALL),
      tx: 400,
      ty: 900,
      turned: true,
      height: TALL,
    };
    for (const [sx, sy] of [
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
      [1, -1],
    ]) {
      const c = turnCommand({ ...idleCommand(), mx: sx, my: sy });
      const a = toScreen(view, 100, 100);
      const b = toScreen(view, 100 + c.mx, 100 + c.my);
      expect(Math.sign(b.x - a.x)).toBe(sx);
      expect(Math.sign(b.y - a.y)).toBe(sy);
    }
  });

  it('skates toward the far net when pushed up, and right when pushed right', () => {
    const d = fresh(TALL);
    const m = inPlay(d);
    const me = m.skaters[m.controlled];
    const drive = (key: string) => {
      for (const s of m.skaters) {
        if (s !== me) Object.assign(s, { x: 120, y: 40 + s.id * 8 });
      }
      Object.assign(me, { x: 370, y: 212, vx: 0, vy: 0, stun: 0 });
      Object.assign(m.puck, { owner: me.id, keeper: -1 });
      const before = toScreen(viewOf(d), me.x, me.y);
      d.keys.clear();
      d.keys.add(key);
      d.frames(24);
      d.keys.clear();
      const moved = { x: me.x - 370, y: me.y - 212 };
      const after = toScreen(viewOf(d), me.x, me.y);
      return { moved, dy: after.y - before.y };
    };
    expect(drive('ArrowUp').moved.x).toBeGreaterThan(8);
    expect(drive('ArrowRight').moved.y).toBeGreaterThan(8);
  });
});

describe('the same match on every screen', () => {
  /**
   * A scripted player says where to go on the ice; each screen has its own
   * arrows for that. The far net is to the right on a desktop and up on a phone.
   */
  const DESK = {
    forward: 'ArrowRight',
    back: 'ArrowLeft',
    left: 'ArrowUp',
    right: 'ArrowDown',
  };
  const UPRIGHT = {
    forward: 'ArrowUp',
    back: 'ArrowDown',
    left: 'ArrowLeft',
    right: 'ArrowRight',
  };

  const drive = (d: Driver, keys: typeof DESK, bot: Bot) => {
    const c = bot.play(d.match!, 1 / 60);
    d.keys.clear();
    if (c.mx > 0) d.keys.add(keys.forward);
    if (c.mx < 0) d.keys.add(keys.back);
    if (c.my < 0) d.keys.add(keys.left);
    if (c.my > 0) d.keys.add(keys.right);
    if (c.sprint) d.keys.add('KeyC');
    if (c.shootHeld || c.shootPressed) d.keys.add('Space');
    if (c.passPressed) d.keys.add('KeyX');
    if (c.pokePressed) d.keys.add('KeyZ');
    d.frames(1);
  };

  const told = (m: Match) => ({
    puck: { ...m.puck, shot: m.puck.shot && { ...m.puck.shot } },
    skaters: m.skaters.map(s => [s.x, s.y, s.heading, s.stamina]),
    score: [...m.score],
    stats: m.stats.map(s => ({ ...s })),
    clock: m.clock,
    controlled: m.controlled,
  });

  it('plays out identically from the same intended moves', () => {
    const play = (height: number, keys: typeof DESK) => {
      localStorage.clear();
      const d = fresh(height, 23);
      startSeason(d);
      d.click('play');
      const bot = new Bot(SKILLS.expert, 5);
      for (let i = 0; i < 60 * 45 && d.match; i++) {
        drive(d, keys, bot);
        if (i % 30 === 0) d.game.render(reading().ctx);
      }
      return { state: told(d.match!), score: d.game.getScore().score };
    };
    const desk = play(600, DESK);
    const phone = play(TALL, UPRIGHT);
    expect(phone).toEqual(desk);
    // The script has to have done something for that to mean anything.
    expect(
      desk.state.stats[0].shots + desk.state.stats[1].shots
    ).toBeGreaterThan(0);
  });

  it('plays a shoot-out identically too, shooting and keeping', () => {
    const play = (height: number, keys: typeof DESK) => {
      localStorage.clear();
      const d = fresh(height, 31);
      d.click('shootout');
      d.click(`club-${TEAMS[0].id}`);
      d.click(`club-${TEAMS[1].id}`);
      d.click('start');
      const seen: unknown[] = [];
      for (let i = 0; i < 60 * 40; i++) {
        d.keys.clear();
        const beat = Math.floor(i / 20) % 4;
        d.keys.add(beat === 3 ? keys.back : keys.forward);
        if (beat === 1) d.keys.add(keys.left);
        if (beat === 2) d.keys.add(keys.right);
        if (i % 90 > 50 && i % 90 < 72) d.keys.add('Space');
        d.frames(1);
        const { attempt, goals } = d.screen as unknown as Shooting;
        if (i % 20 === 0)
          seen.push([told(attempt.match), goals.map(g => [...g])]);
      }
      return seen;
    };
    const desk = play(600, DESK);
    expect(play(TALL, UPRIGHT)).toEqual(desk);
    const last = desk[desk.length - 1] as [unknown, boolean[][]];
    expect(last[1][0].length + last[1][1].length).toBeGreaterThan(2);
  });

  it('keeps the run when the phone turns, both ways', () => {
    const d = fresh(600, 11);
    const m = inPlay(d);
    d.frames(120);
    const clock = m.clock;
    const score = d.game.getScore().score;
    for (const height of [TALL, 600, 960]) {
      const left = m.clock;
      d.game.resize?.(800, height);
      d.frames(1);
      d.game.render(reading().ctx);
      expect(d.match).toBe(m);
      expect(left - m.clock).toBeLessThan(0.05);
      expect(viewOf(d).turned).toBe(height > 600);
    }
    expect(m.clock).toBeLessThan(clock);
    expect(d.game.getScore().score).toBeGreaterThanOrEqual(score);
    expect(d.game.isGameOver()).toBe(false);
  });

  it('holds both goal mouths in view on a phone 390 wide', () => {
    const d = fresh(TALL);
    const m = inPlay(d);
    for (const x of [60, 200, 370, 540, 680]) {
      Object.assign(m.puck, { owner: -1, keeper: -1, x, y: 212, vx: 0, vy: 0 });
      m.phase = 'play';
      m.clock = 40;
      d.frames(40);
      for (const goal of [GOAL_LINE, RINK_W - GOAL_LINE]) {
        const at = toScreen(viewOf(d), goal, CY);
        expect(at.y).toBeGreaterThan(TOP_BAND);
        expect(at.y).toBeLessThan(TALL - BOTTOM_BAND);
      }
    }
  });

  it('keeps the puck in view wherever it goes on a short phone', () => {
    const d = fresh(960);
    const m = inPlay(d);
    for (let i = 0; i < 500; i++) {
      const x = 40 + (RINK_W - 80) * Math.abs(((i / 40) % 2) - 1);
      const y = 40 + (RINK_H - 80) * Math.abs(((i / 27) % 2) - 1);
      Object.assign(m.puck, { owner: -1, keeper: -1, x, y, vx: 0, vy: 0 });
      m.phase = 'play';
      m.clock = 40;
      d.frames(1);
      const at = toScreen(viewOf(d), m.puck.x, m.puck.y);
      expect(at.x).toBeGreaterThan(0);
      expect(at.x).toBeLessThan(800);
      // Under the score and over the foot of the picture.
      expect(at.y).toBeGreaterThan(100);
      expect(at.y).toBeLessThan(960 - 80);
    }
  });
});
