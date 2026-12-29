// The upright works: the same tank, shots and timers, on a taller picture.

import { createRng } from '@/games/shared/fx/juice';
import { initGame, step, type Harness } from '@/games/shared/gameTestHarness';
import { BubblePopGame } from '../BubblePopGame';
import { D, LAUNCH_X, LAUNCH_Y, LINE_Y } from '../core/geometry';
import { BubbleRun, IDLE_LIMIT } from '../core/run';
import { definition } from '../definition';
import { MAP_NODES, mapNodeAt } from '../render/hud';
import { MAP_SCALE, mapOffset, tallLayout, toTank } from '../render/tall';
import { bestMove, SKILLS } from '../testing/bot';
import { peek, result, settle } from '../testing/hand';

const random = Math.random;
beforeEach(() => localStorage.clear());
afterEach(() => {
  Math.random = random;
});

type Point = { x: number; y: number };

const boot = (height: number, seed = 8) => {
  Math.random = createRng(seed);
  const h = initGame(new BubblePopGame());
  h.game.resize?.(800, height);
  const mouse = { x: 0, y: 0, down: false, key: '' };
  const input = jest.mocked(h.services.input);
  input.getMousePosition.mockImplementation(() => ({ x: mouse.x, y: mouse.y }));
  input.isMousePressed.mockImplementation(
    (button = 0) => button === 0 && mouse.down
  );
  input.isKeyPressed.mockImplementation(code => code === mouse.key);
  step(h, 2);
  const layout = () =>
    (h.game as unknown as { tall: ReturnType<typeof tallLayout> | null }).tall;
  /** A tank point where it is drawn on whichever layout is up. */
  const onScreen = (p: Point): Point => {
    const tall = layout();
    return tall
      ? { x: p.x * tall.scale + tall.dx, y: p.y * tall.scale + tall.dy }
      : p;
  };
  const press = (p: Point) => {
    Object.assign(mouse, p);
    step(h, 1);
    mouse.down = true;
    step(h, 1);
    mouse.down = false;
    step(h, 1);
  };
  const shoot = (angle: number) =>
    press(
      onScreen({
        x: LAUNCH_X + Math.cos(angle) * 190,
        y: LAUNCH_Y + Math.sin(angle) * 190,
      })
    );
  const swapAtDish = () => {
    const dish = layout()?.dish ?? { x: 318, y: 556 };
    press(onScreen(dish));
  };
  return { h, layout, onScreen, press, shoot, swapAtDish };
};

/** A bot's whole game through the pointer. */
const playShots = (b: ReturnType<typeof boot>, shots: number) => {
  for (let i = 0; i < shots && !b.h.game.isGameOver?.(); i++) {
    settle(b.h);
    const move = bestMove(peek(b.h).run, SKILLS.average);
    if (move.swap) b.swapAtDish();
    b.shoot(move.angle + (i % 3 ? 0.008 : -0.008));
    settle(b.h);
  }
};

const snapshot = (h: Harness) => {
  const run = peek(h).run;
  return {
    tank: run.levelIndex,
    shots: run.stats.shots,
    score: run.score,
    pressure: run.pressure,
    drop: run.drop,
    colours: [run.current, run.next],
    bubbles: run.board
      .all()
      .map(b => `${b.r},${b.c},${b.kind}`)
      .join(' '),
  };
};

describe('the upright works', () => {
  it('is asked for', () => {
    expect(definition.upright).toBe(true);
  });

  it('keeps signs, tank, dish and meters apart at every height', () => {
    for (let height = 1200; height <= 1650; height += 10) {
      const t = tallLayout(height);
      const y = (tank: number) => tank * t.scale + t.dy;
      const x = (tank: number) => tank * t.scale + t.dx;
      for (const sign of [t.name, t.score, t.free, t.combo, t.press]) {
        // The glass frame starts a few tank units below zero.
        expect(sign.y + sign.h).toBeLessThanOrEqual(y(0));
      }
      // The whole tank is across the screen, and the line well above the foot.
      expect(x(158)).toBeGreaterThanOrEqual(0);
      expect(x(642)).toBeLessThanOrEqual(800);
      expect(y(LINE_Y)).toBeLessThan(height - 200);
      // A bubble is over 27 css px across on a 320 px phone.
      expect(D * t.scale * 0.4).toBeGreaterThan(27);
      // The dish: a thumb target, clear of the wand, off the firing area.
      expect(t.dish.r * 2 * t.scale).toBeGreaterThanOrEqual(110);
      expect(t.dish.y - t.dish.r).toBeGreaterThan(LINE_Y);
      expect(t.dish.x + t.dish.r).toBeLessThan(LAUNCH_X - 100);
      expect(y(t.dish.y + t.dish.r)).toBeLessThanOrEqual(height);
      expect(x(t.dish.x - t.dish.r)).toBeGreaterThanOrEqual(0);
      expect(t.power.y + t.power.h).toBeLessThanOrEqual(height);
      expect(t.power.x).toBeGreaterThan(x(LAUNCH_X + 60));
    }
  });

  it('plays the same game on both layouts', () => {
    const games = [600, 1580].map(height => {
      localStorage.clear();
      const b = boot(height);
      expect(b.layout()?.height ?? 600).toBe(height);
      playShots(b, 40);
      return { ...snapshot(b.h), result: result(b.h) };
    });
    expect(games[0].shots).toBeGreaterThan(10);
    expect(games[0].score).toBeGreaterThan(0);
    expect(games[1]).toEqual(games[0]);
  });

  it('keeps the run and the aim when the phone is turned', () => {
    const b = boot(1580);
    playShots(b, 3);
    const kept = snapshot(b.h);
    b.h.game.resize?.(800, 600);
    step(b.h, 3);
    expect(b.layout()).toBeNull();
    expect(snapshot(b.h)).toEqual(kept);
    playShots(b, 1);
    expect(peek(b.h).run.stats.shots).toBe(kept.shots + 1);
    b.h.game.resize?.(800, 1300);
    step(b.h, 3);
    playShots(b, 1);
    expect(peek(b.h).run.stats.shots).toBe(kept.shots + 2);
  });

  it('swaps at the corner dish and fires nothing', () => {
    const b = boot(1580);
    const run = peek(b.h).run;
    // Two different colours in hand, so the swap shows.
    run.current = 'red';
    run.next = 'blue';
    b.swapAtDish();
    expect([run.current, run.next]).toEqual(['blue', 'red']);
    expect(run.stats.shots + Number(!!run.flight)).toBe(0);
    expect(run.pressure).toBe(0);
  });

  it('calls a shot off below the wand, however far below', () => {
    const b = boot(1580);
    b.press({ x: 420, y: 1540 });
    const run = peek(b.h).run;
    expect(run.stats.shots + Number(!!run.flight)).toBe(0);
  });

  it('maps a touch back into the tank', () => {
    const t = tallLayout(1580);
    const p = toTank(t, {
      x: LAUNCH_X * t.scale + t.dx,
      y: LAUNCH_Y * t.scale + t.dy,
    });
    expect(p.x).toBeCloseTo(LAUNCH_X);
    expect(p.y).toBeCloseTo(LAUNCH_Y);
  });

  it('opens a tank from the enlarged map', () => {
    const t = tallLayout(1580);
    const at = mapOffset(t);
    for (const node of MAP_NODES) {
      const x = node.x * MAP_SCALE + at.x;
      // Every target is on the screen and at least 44 css px at 320 wide.
      expect(x - node.r * MAP_SCALE).toBeGreaterThanOrEqual(0);
      expect(x + node.r * MAP_SCALE).toBeLessThanOrEqual(800);
    }
    const pill = MAP_NODES[MAP_NODES.length - 1];
    expect(mapNodeAt(pill.x, pill.y + 37, 38)).toBe(MAP_NODES.length - 1);
    expect(38 * 2 * MAP_SCALE).toBeGreaterThanOrEqual(110);

    localStorage.clear();
    const b = boot(1580);
    const game = b.h.game as unknown as {
      screen: string;
      save: { unlocked: number };
    };
    game.screen = 'map';
    game.save.unlocked = 3;
    const third = MAP_NODES[2];
    b.press({
      x: third.x * MAP_SCALE + at.x,
      y: third.y * MAP_SCALE + at.y,
    });
    expect(game.screen).toBe('play');
    expect(peek(b.h).run.levelIndex).toBe(2);
  });
});

describe('the wait before the press creeps', () => {
  it('counts down while the player aims, and starts again with a shot', () => {
    const run = new BubbleRun(3, 0);
    expect(run.idleLeft).toBe(IDLE_LIMIT);
    for (let i = 0; i < 100; i++) run.update(0.1);
    expect(run.idleLeft).toBeCloseTo(IDLE_LIMIT - 10, 5);
    expect(run.pressure).toBe(0);
    run.fire(-Math.PI / 2);
    expect(run.idleLeft).toBe(IDLE_LIMIT);
  });

  it('costs one miss when it runs out', () => {
    const run = new BubbleRun(3, 0);
    for (let i = 0; i < 151; i++) run.update(0.1);
    expect(run.pressure).toBe(1);
    expect(run.idleLeft).toBeGreaterThan(IDLE_LIMIT - 1);
  });
});
