import { createRng } from '@/games/shared/fx/juice';
import { initGame, step, type Harness } from '@/games/shared/gameTestHarness';
import { ColorDropGame } from '../ColorDropGame';
import { definition } from '../definition';
import {
  Dispenser,
  findMoves,
  type Grid,
  type Pos,
  type Special,
} from '../logic/board';
import type { ColorRun } from '../logic/run';
import { noCrust, playSwap, previewSwap, type Board } from '../logic/turn';
import { CELL, TRAY, centre, tallLayout, toTray } from '../render/layout';

interface Inside {
  gameState: string;
  run: ColorRun;
  stage: { busy: boolean };
  tall: { height: number; scale: number; dx: number; dy: number } | null;
  selected: unknown;
}

const random = Math.random;
afterEach(() => {
  Math.random = random;
});

const boot = (height: number, seed = 7) => {
  Math.random = createRng(seed);
  const game = new ColorDropGame();
  const h = initGame(game);
  const mouse = { down: false, x: 0, y: 0 };
  (h.services.input.isMousePressed as jest.Mock).mockImplementation(
    (button = 0) => button === 0 && mouse.down
  );
  (h.services.input.getMousePosition as jest.Mock).mockImplementation(() => ({
    x: mouse.x,
    y: mouse.y,
  }));
  const inside = () => game as unknown as Inside;
  game.resize(800, height);
  step(h, 120);
  /** Where a cell is drawn on whichever cabinet is up. */
  const at = (cell: Pos) => {
    const p = centre(cell);
    const tall = inside().tall;
    return tall
      ? { x: p.x * tall.scale + tall.dx, y: p.y * tall.scale + tall.dy }
      : p;
  };
  const tap = (p: { x: number; y: number }) => {
    Object.assign(mouse, p, { down: true });
    step(h, 1);
    mouse.down = false;
    step(h, 1);
  };
  const click = (cell: Pos) => tap(at(cell));
  return { game, h, mouse, inside, at, tap, click };
};

const settle = (h: Harness, inside: () => Inside) => {
  for (let i = 0; i < 2000 && inside().stage.busy; i++) step(h, 1);
};

const playTurn = (b: ReturnType<typeof boot>) => {
  settle(b.h, b.inside);
  if (b.inside().gameState !== 'playing') {
    step(b.h, 200);
    return;
  }
  const [from, to] = findMoves(b.inside().run.grid)[0];
  b.click(from);
  b.click(to);
  step(b.h, 2);
};

const playOut = (b: ReturnType<typeof boot>) => {
  for (let i = 0; i < 2000 && b.inside().gameState !== 'over'; i++) playTurn(b);
};

const colours = (grid: Grid) =>
  grid.map(row => row.map(d => `${d!.color}${d!.special}`).join()).join('/');

describe('the upright cabinet', () => {
  it('is asked for', () => {
    expect(definition.upright).toBe(true);
  });

  it('stacks counters above a full-width tray, at every height', () => {
    for (let height = 1200; height <= 1650; height += 10) {
      const t = tallLayout(height);
      expect(t.tray.w).toBe(768);
      expect(t.tray.x).toBeGreaterThanOrEqual(0);
      // The copper edge stays on the canvas.
      expect(t.tray.x).toBeGreaterThanOrEqual(10 * t.scale);
      for (const card of [t.level, t.goal, t.moves]) {
        expect(card.y + card.h).toBeLessThan(t.lineY - 20);
      }
      expect(t.lineY).toBeLessThan(t.tray.y - 10 * t.scale);
      const below = [t.score, t.chain, t.hint].filter(c => c !== null);
      for (const card of below) {
        expect(card.y).toBeGreaterThan(t.tray.y + t.tray.h + 10 * t.scale);
        expect(card.y + card.h).toBeLessThanOrEqual(height);
      }
      // The score is always on screen: in the marquee or on its card.
      expect(Boolean(t.marquee) !== Boolean(t.score)).toBe(true);
      if (t.marquee) {
        expect(t.marquee.y).toBeGreaterThan(t.goal.y + t.goal.h);
        // The message line has its own band under the figures.
        expect(t.marquee.y + t.marquee.h).toBeLessThanOrEqual(t.lineY - 40);
      }
      if (t.pot) {
        expect(t.pot.y).toBeGreaterThan(t.tray.y + t.tray.h + 10 * t.scale);
        expect(t.pot.y + t.pot.h).toBeLessThanOrEqual(t.chain.y);
        expect(t.pot.h).toBeGreaterThanOrEqual(140);
      }
      // 44 css px on a 320 px phone is 110 canvas units.
      expect(Math.min(t.hint.w, t.hint.h)).toBeGreaterThanOrEqual(110);
    }
  });

  it('maps a touch on the tall tray back to the same drop', () => {
    const tall = tallLayout(1580);
    const p = toTray(tall, {
      x: tall.tray.x + tall.tray.w / 8 / 2,
      y: tall.tray.y + tall.tray.h / 8 / 2,
    });
    expect(p.x).toBeCloseTo(TRAY.x + CELL / 2);
    expect(p.y).toBeCloseTo(TRAY.y + CELL / 2);
  });

  it('plays the same run on both cabinets', () => {
    const runs = [600, 1580].map(height => {
      localStorage.clear();
      const b = boot(height);
      expect(b.inside().tall?.height ?? 600).toBe(height);
      playOut(b);
      expect(b.game.isGameOver()).toBe(true);
      return { score: b.game.getScore(), grid: colours(b.inside().run.grid) };
    });
    expect(runs[0].score?.score).toBeGreaterThan(0);
    expect(runs[1]).toEqual(runs[0]);
  });

  it('keeps the run when the phone is turned and turned back', () => {
    const b = boot(1580);
    playTurn(b);
    settle(b.h, b.inside);
    const before = () => ({
      moves: b.inside().run.moves,
      score: b.inside().run.score,
      grid: colours(b.inside().run.grid),
      state: b.inside().gameState,
    });
    const kept = before();
    b.game.resize(800, 600);
    step(b.h, 2);
    expect(b.inside().tall).toBeNull();
    expect(before()).toEqual(kept);
    // Touches now land on the 4:3 tray.
    playTurn(b);
    expect(b.inside().run.moves).toBe(kept.moves - 1);
    settle(b.h, b.inside);
    b.game.resize(800, 1440);
    step(b.h, 2);
    playTurn(b);
    expect(b.inside().run.moves).toBe(kept.moves - 2);
  });

  it('takes a hint from the lamp under the tray', () => {
    const b = boot(1580);
    const lamp = tallLayout(1580).hint;
    b.tap({ x: lamp.x + lamp.w / 2, y: lamp.y + lamp.h / 2 });
    expect((b.game as unknown as { hint: unknown }).hint).not.toBeNull();
  });
});

describe('what a special swap will add', () => {
  /** A tray with no lines in it, and specials where the test puts them. */
  const tray = (specials: [Pos, Special][] = []): Board => {
    const dispenser = new Dispenser(createRng(1));
    let id = 1000;
    const grid: Grid = Array.from({ length: 8 }, (_, r) =>
      Array.from({ length: 8 }, (_, c) =>
        dispenser.drop(((r % 2) * 2 + Math.floor(c / 2) + (c % 2) * 3) % 6)
      )
    );
    for (const [p, special] of specials) {
      grid[p.r][p.c] = {
        id: id++,
        color: special === 'prism' ? -1 : grid[p.r][p.c]!.color,
        special,
      };
    }
    return { grid, crust: noCrust() };
  };

  const a = { r: 4, c: 3 };
  const b = { r: 4, c: 4 };

  it.each<[Special, Special]>([
    ['row', 'col'],
    ['bomb', 'row'],
    ['bomb', 'bomb'],
    ['prism', 'bomb'],
    ['prism', 'prism'],
    ['prism', 'none'],
  ])('matches the first blast of %s with %s', (one, two) => {
    const board = tray([
      [a, one],
      [b, two],
    ]);
    board.crust[4][0] = 1;
    const before = JSON.stringify(board);
    const preview = previewSwap(board, a, b)!;
    expect(JSON.stringify(board)).toBe(before);
    const [first] = playSwap(board, new Dispenser(createRng(5)), a, b);
    expect(preview.open).toBe(false);
    expect(preview.points).toBe(first.points);
    expect(preview.crust).toBe(first.crust.length);
    expect(preview.colors.sort()).toEqual(
      first.cleared.map(c => c.drop.color).sort()
    );
  });

  it('promises only what the coin flips cannot take back', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const board = tray([
        [a, 'prism'],
        [b, 'row'],
      ]);
      const preview = previewSwap(board, a, b)!;
      const [first] = playSwap(board, new Dispenser(createRng(seed)), a, b);
      expect(preview.open).toBe(true);
      expect(preview.points).toBeLessThanOrEqual(first.points);
      for (let color = 0; color < 6; color++) {
        expect(
          preview.colors.filter(c => c === color).length
        ).toBeLessThanOrEqual(
          first.cleared.filter(c => c.drop.color === color).length
        );
      }
    }
  });

  it('says nothing about a swap that sets no special off', () => {
    const board = tray();
    for (const [from, to] of findMoves(board.grid)) {
      expect(previewSwap(board, from, to)).toBeNull();
    }
  });
});
