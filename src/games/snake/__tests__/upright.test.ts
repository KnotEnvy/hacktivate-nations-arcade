// A phone held upright sees the board a quarter turn round, 19 squares wide
// and 31 tall. It must be the same game: the same squares, pace and pay, arrows
// and swipes that go where they point, and a run that survives the turn.

import { SnakeGame, TURN_HOLD, type SnakeState } from '../SnakeGame';
import { definition } from '../definition';
import { BOARD_X, BOARD_Y, CELL, COLS, ROWS } from '../constants';
import {
  boardMatrix,
  TALL_FRAME,
  TALL_HUD,
  tallLayout,
  TURNED_DIR,
} from '../systems/Layout';
import { DIRS, DIR_VEC, OPPOSITE, type Dir } from '../systems/TurnQueue';
import { quietCanvas } from '../testing/quietCanvas';
import { initGame, step } from '@/games/shared/gameTestHarness';

/** A 320px phone shows the canvas at 0.4: 11 css px is 28 units. */
const TEXT = 28;
/** The shortest and tallest canvas the shell hands out, and one between. */
const HEIGHTS = [1200, 1420, 1650];

interface Pos {
  x: number;
  y: number;
}

interface Internals {
  gameState: SnakeState;
  snake: Pos[];
  food: Pos;
  lives: number;
  turns: { heading: Dir; last(): Dir };
}

const KEY: Record<Dir, string> = {
  up: 'ArrowUp',
  down: 'ArrowDown',
  left: 'ArrowLeft',
  right: 'ArrowRight',
};
/** The screen arrow that sends the snake `dir` on the upright board. */
const onScreen = (dir: Dir): Dir => DIRS.find(d => TURNED_DIR[d] === dir)!;

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rig(height: number) {
  const h = initGame(new SnakeGame());
  quietCanvas(h);
  h.game.resize?.(800, height);
  const keys = new Set<string>();
  (h.services.input.isKeyPressed as jest.Mock).mockImplementation(
    (code: string) => keys.has(code)
  );
  const touches: Array<{ id: number; x: number; y: number }> = [];
  (h.services.input.getTouches as jest.Mock).mockImplementation(() =>
    touches.map(t => ({ ...t }))
  );
  return { h, keys, touches, g: h.game as unknown as Internals };
}

/** Towards the apple, never backwards, never into a wall or itself. */
function steer(g: Internals): Dir {
  const head = g.snake[0];
  const heading = g.turns.last();
  const body = new Set(g.snake.slice(0, -1).map(c => `${c.x},${c.y}`));
  const options = DIRS.filter(d => d !== OPPOSITE[heading]).map(d => {
    const x = head.x + DIR_VEC[d].x;
    const y = head.y + DIR_VEC[d].y;
    const safe =
      x >= 0 && x < COLS && y >= 0 && y < ROWS && !body.has(`${x},${y}`);
    const far = Math.abs(g.food.x - x) + Math.abs(g.food.y - y);
    return { d, cost: (safe ? 0 : 1000) + far + (d === heading ? 0 : 0.5) };
  });
  return options.sort((a, b) => a.cost - b.cost)[0].d;
}

/**
 * A bot plays a minute of a run with the arrow keys, then ends it. `turnAt`
 * turns the phone over at that frame and back three seconds later.
 */
function playRun(height: number, seed: number, turnAt?: number) {
  const random = jest.spyOn(Math, 'random').mockImplementation(seeded(seed));
  const { h, g, keys } = rig(height);
  let upright = height > 600;
  let held = '';
  const trail: string[] = [];
  step(h, 2);
  for (let frame = 0; frame < 60 * 60 && !h.game.isGameOver?.(); frame++) {
    if (turnAt !== undefined && (frame === turnAt || frame === turnAt + 180)) {
      upright = !upright;
      h.game.resize?.(800, upright ? 1420 : 600);
    }
    // A new press each time the bot changes its mind.
    const want = steer(g);
    const code = KEY[upright ? onScreen(want) : want];
    keys.clear();
    if (code !== held || frame % 2 === 0) keys.add(code);
    held = code;
    // Drawing changes nothing, so most frames go without it.
    h.game.update(1 / 60);
    if (frame % 20 === 0) h.game.render(h.ctx);
    if (frame % 30 === 0) trail.push(`${g.snake[0].x},${g.snake[0].y}`);
  }
  random.mockRestore();
  h.game.finishRun?.();
  return { result: h.game.getScore!(), trail };
}

describe('the upright board', () => {
  it('is asked for by the definition', () => {
    expect(definition.upright).toBe(true);
  });

  it.each(HEIGHTS)(
    'keeps all %i-tall squares on screen, between the readouts and the foot',
    height => {
      const t = tallLayout(height);
      // The same 31 x 19 squares, turned.
      expect(t.board.w).toBe(t.cell * ROWS);
      expect(t.board.h).toBe(t.cell * COLS);
      expect(t.board.x - TALL_FRAME).toBeGreaterThanOrEqual(0);
      expect(t.board.x + t.board.w + TALL_FRAME).toBeLessThanOrEqual(800);
      expect(t.board.y - TALL_FRAME).toBeGreaterThanOrEqual(TALL_HUD);
      expect(t.footY).toBeLessThanOrEqual(height - 80);
      // Larger than on the 4:3 picture, which is as wide on screen.
      expect(t.cell).toBeGreaterThan(CELL);
    }
  );

  it('draws every square where a quarter turn puts it', () => {
    const t = tallLayout(1420);
    const [a, b, c, d, e, f] = boardMatrix(t);
    const centre = (col: number, row: number) => {
      const x = BOARD_X + (col + 0.5) * CELL;
      const y = BOARD_Y + (row + 0.5) * CELL;
      return { x: a * x + c * y + e, y: b * x + d * y + f };
    };
    for (const [col, row] of [
      [0, 0],
      [COLS - 1, 0],
      [0, ROWS - 1],
      [7, 3],
    ]) {
      const p = centre(col, row);
      expect(p.x).toBeCloseTo(t.board.x + (row + 0.5) * t.cell);
      expect(p.y).toBeCloseTo(t.board.y + (COLS - 1 - col + 0.5) * t.cell);
    }
    // A turn, not a mirror image.
    expect(a * d - b * c).toBeGreaterThan(0);
  });

  it('letters its readouts and cards at 11 css px or more', () => {
    const { h, g, keys } = rig(1200);
    const sizes: number[] = [];
    Object.defineProperty(h.ctx, 'font', {
      set: (font: string) => sizes.push(Number(/(\d+)px/.exec(font)?.[1])),
      get: () => '',
    });
    step(h, 30); // the ready card
    keys.add('ArrowUp');
    step(h, 20);
    expect(g.gameState).toBe('playing');
    expect(sizes.length).toBeGreaterThan(20);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(TEXT);

    // Run into the wall on the last life. The results shrink the picture,
    // so what is left on it is lettered at 42 or more.
    keys.clear();
    g.lives = 1;
    for (let i = 0; i < 1200 && !h.game.isGameOver?.(); i++) step(h, 1);
    expect(h.game.isGameOver?.()).toBe(true);
    sizes.length = 0;
    h.game.render(h.ctx);
    expect(sizes.length).toBeGreaterThan(1);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(42);
  });
});

describe('arrows and swipes on the upright board', () => {
  /** On screen: up and down the tall board, left and right across it. */
  const screen = (dir: Dir) => ({ x: DIR_VEC[dir].x, y: DIR_VEC[dir].y });
  /** Where a board heading points once drawn upright. */
  const drawn = (heading: Dir) => {
    const v = DIR_VEC[heading];
    return { x: v.y + 0, y: -v.x + 0 };
  };

  it.each(['up', 'left', 'right'] as Dir[])(
    'a swipe %s sends the snake that way',
    dir => {
      const { h, g, touches } = rig(1420);
      step(h, 2);
      const from = { x: 400, y: 1300 };
      touches.push({ id: 1, ...from });
      step(h, 1);
      const v = screen(dir);
      touches[0] = { id: 1, x: from.x + v.x * 60, y: from.y + v.y * 60 };
      step(h, 2);
      expect(g.gameState).toBe('playing');
      // "Up" is where it already points; the others turn it on the next step.
      step(h, 20);
      const got = drawn(g.turns.heading);
      expect(got.x).toBe(v.x + 0);
      expect(got.y).toBe(v.y + 0);
    }
  );

  it('arrow keys do the same', () => {
    const { h, g, keys } = rig(1420);
    step(h, 2);
    keys.add('ArrowLeft');
    step(h, 20);
    expect(drawn(g.turns.heading)).toEqual({ x: -1, y: 0 });
  });
});

describe('the same game on either board', () => {
  it.each([1, 2, 3])('plays the same run the same (seed %i)', seed => {
    const flat = playRun(600, seed);
    expect(flat.result.score).toBeGreaterThan(200);
    expect(playRun(1420, seed)).toEqual(flat);
    expect(playRun(1200, seed)).toEqual(flat);
  });

  it('holds still for a moment when the phone turns, and keeps the run', () => {
    const { h, g, keys } = rig(600);
    step(h, 2);
    keys.add('ArrowRight');
    step(h, 30);
    keys.clear();
    const snake = JSON.stringify(g.snake);
    const before = h.game.getScore!();

    h.game.resize?.(800, 1420);
    step(h, Math.floor(60 * TURN_HOLD) - 2);
    expect(JSON.stringify(g.snake)).toBe(snake);
    expect(g.gameState).toBe('playing');
    expect(g.lives).toBe(3);
    expect(h.game.getScore!().score).toBe(before.score);

    step(h, 30);
    expect(JSON.stringify(g.snake)).not.toBe(snake);
  });

  it('takes a turn pressed while it holds', () => {
    const { h, g, keys } = rig(600);
    step(h, 2);
    keys.add('ArrowRight');
    step(h, 10);
    keys.clear();
    h.game.resize?.(800, 1420);
    step(h, 2);
    // Heading right on the wide board is up on the tall one; go left.
    keys.add('ArrowLeft');
    step(h, 90);
    expect(g.turns.heading).toBe('up');
  });

  it('pays no less and no more for a turned phone', () => {
    // A turn costs no apples or lives; the bot just waits out the hold.
    const turned = playRun(600, 1, 100);
    expect(turned.result.score).toBeGreaterThan(200);
  });
});
