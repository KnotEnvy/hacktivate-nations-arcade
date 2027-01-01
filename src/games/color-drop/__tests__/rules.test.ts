import { createRng } from '@/games/shared/fx/juice';
import {
  Dispenser,
  NO_COLOR,
  findMatches,
  findMoves,
  swapWorks,
  type Grid,
  type Special,
} from '../logic/board';
import { levelSpec } from '../logic/levels';
import { ColorRun } from '../logic/run';
import { boilOver, noCrust, playSwap, type Board } from '../logic/turn';

/** A tray with no lines and no accidental moves, to paint shapes onto. */
const quiet = (): Grid => {
  let id = 1000;
  return Array.from({ length: 8 }, (_, r) =>
    Array.from({ length: 8 }, (_, c) => ({
      id: id++,
      color: ((c + 2 * r) % 3) + 3,
      special: 'none' as Special,
    }))
  );
};

const paint = (grid: Grid, cells: [number, number][], color: number) => {
  for (const [r, c] of cells) grid[r][c]!.color = color;
};

const boardOf = (grid: Grid): Board => ({ grid, crust: noCrust() });
const dispenser = () => new Dispenser(createRng(5));

/** Three in the bottom row once (6,3) drops into place. */
const lineOf = (
  length: number
): [Grid, { r: number; c: number }, { r: number; c: number }] => {
  const grid = quiet();
  const cells: [number, number][] = [];
  for (let c = 0; c < length; c++) if (c !== 2) cells.push([7, c]);
  paint(grid, [...cells, [6, 2]], 0);
  return [grid, { r: 6, c: 2 }, { r: 7, c: 2 }];
};

describe('matching', () => {
  it('starts with no ready-made lines and at least one move', () => {
    for (let seed = 1; seed < 40; seed++) {
      const grid = new Dispenser(createRng(seed)).tray();
      expect(findMatches(grid)).toHaveLength(0);
      expect(findMoves(grid).length).toBeGreaterThan(0);
    }
  });

  it('refuses a swap that makes nothing and leaves the tray alone', () => {
    const grid = quiet();
    const before = JSON.stringify(grid);
    expect(swapWorks(grid, { r: 0, c: 0 }, { r: 0, c: 1 })).toBe(false);
    expect(
      playSwap(boardOf(grid), dispenser(), { r: 0, c: 0 }, { r: 0, c: 1 })
    ).toEqual([]);
    expect(JSON.stringify(grid)).toBe(before);
  });

  it.each([
    [4, 'row'],
    [5, 'bomb'],
    [6, 'prism'],
  ] as const)('keeps the special a line of %i earns', (length, special) => {
    const [grid, from, to] = lineOf(length);
    const waves = playSwap(boardOf(grid), dispenser(), from, to);
    expect(waves[0].born).toHaveLength(1);
    const made = waves[0].born[0];
    expect(made.drop.special).toBe(special);
    // The new special survives the wave that made it.
    expect(waves[0].cleared.map(c => c.drop.id)).not.toContain(made.drop.id);
  });

  it('makes a bomb from an L shape', () => {
    const grid = quiet();
    paint(
      grid,
      [
        [7, 0],
        [7, 1],
        [5, 2],
        [6, 2],
        [7, 3],
      ],
      0
    );
    const waves = playSwap(
      boardOf(grid),
      dispenser(),
      { r: 7, c: 3 },
      { r: 7, c: 2 }
    );
    expect(waves[0].born[0].drop.special).toBe('bomb');
    expect(waves[0].cleared).toHaveLength(5);
  });

  it('fires a line clearer caught in a match, and whatever that catches', () => {
    const [grid, from, to] = lineOf(3);
    grid[7][0]!.special = 'row';
    grid[7][6]!.special = 'col';
    const wave = playSwap(boardOf(grid), dispenser(), from, to)[0];
    expect(wave.effects.map(e => e.kind).sort()).toEqual(['col', 'row']);
    expect(wave.cleared.length).toBe(8 + 7);
  });
});

describe('pairing specials', () => {
  const pair = (a: Special, b: Special) => {
    const grid = quiet();
    grid[4][3]!.special = a;
    grid[4][4]!.special = b;
    if (a === 'prism') grid[4][3]!.color = NO_COLOR;
    if (b === 'prism') grid[4][4]!.color = NO_COLOR;
    return {
      grid,
      wave: () =>
        playSwap(boardOf(grid), dispenser(), { r: 4, c: 3 }, { r: 4, c: 4 })[0],
    };
  };

  it('clears a whole colour with a prism and an ordinary drop', () => {
    const { grid, wave } = pair('prism', 'none');
    const colour = grid[4][4]!.color;
    const amount = grid.flat().filter(d => d!.color === colour).length;
    expect(wave().cleared).toHaveLength(amount + 1);
  });

  it('clears everything with two prisms', () => {
    expect(pair('prism', 'prism').wave().cleared).toHaveLength(64);
  });

  it('sets off a cross with two line clearers', () => {
    expect(pair('row', 'col').wave().cleared).toHaveLength(15);
  });

  it('widens the cross when a bomb joins in', () => {
    expect(pair('bomb', 'row').wave().cleared.length).toBeGreaterThanOrEqual(
      39
    );
  });

  it('turns a colour into specials when a prism meets one', () => {
    const { wave } = pair('prism', 'bomb');
    expect(wave().primed.length).toBeGreaterThan(5);
  });
});

/** Hands out these colours in turn, then ones that make nothing. */
const feeding = (...colors: number[]) => {
  let spare = 0;
  return new Dispenser(
    () => ((colors.shift() ?? [1, 2][spare++ % 2]) + 0.5) / 6
  );
};

describe('the chain', () => {
  it('adds a link for a match of drops that could be seen coming', () => {
    const grid = quiet();
    paint(
      grid,
      [
        [7, 0],
        [7, 1],
        [7, 3],
      ],
      0
    );
    // These two will fall beside the drop the swap moves to the right.
    paint(
      grid,
      [
        [6, 1],
        [6, 2],
      ],
      4
    );
    const waves = playSwap(
      boardOf(grid),
      feeding(1, 2, 1),
      { r: 7, c: 3 },
      { r: 7, c: 2 }
    );
    expect(waves[0].combo).toBe(1);
    expect(waves[1].combo).toBe(2);
    expect(waves[1].points).toBe(45);
  });

  it('adds nothing for a line made only of fresh drops, but still pays', () => {
    const [grid, from, to] = lineOf(3);
    const waves = playSwap(boardOf(grid), feeding(1, 1, 1), from, to);
    expect(waves).toHaveLength(2);
    expect(waves[1].combo).toBe(1);
    expect(waves[1].points).toBe(30);
  });

  it('adds a link for each special already on the tray that goes off', () => {
    const [grid, from, to] = lineOf(3);
    grid[7][0]!.special = 'row';
    grid[7][6]!.special = 'col';
    const [first] = playSwap(boardOf(grid), feeding(), from, to);
    expect(first.combo).toBe(3);
  });

  it('starts again with every swap, however quickly it comes', () => {
    const run = new ColorRun(11);
    run.spec = { ...run.spec, goal: { kind: 'score', need: 1_000_000 } };
    for (let turn = 0; turn < 15; turn++) {
      const tray = run.grid.flat();
      const specials = new Set(
        tray.filter(d => d!.special !== 'none').map(d => d!.id)
      );
      const [from, to] = findMoves(run.grid)[0];
      const [first] = run.swap(from, to);
      const fired = first.cleared.filter(c => specials.has(c.drop.id)).length;
      expect(first.combo).toBe(1 + fired);
    }
  });

  it('is not built by the boil over, which only pays', () => {
    const d = dispenser();
    const waves = boilOver(boardOf(d.tray()), d, 8);
    expect(waves.every(w => w.combo === 0)).toBe(true);
  });
});

describe('levels', () => {
  it('takes turns between score, collect and crust, and asks for more', () => {
    expect([1, 2, 3, 4].map(l => levelSpec(l).goal.kind)).toEqual([
      'score',
      'collect',
      'crust',
      'score',
    ]);
    expect(levelSpec(4).goal.need).toBeGreaterThan(levelSpec(1).goal.need);
    expect(levelSpec(1).colors).toBe(5);
    expect(levelSpec(4).colors).toBe(6);
    const crust = levelSpec(3);
    expect(crust.goal.need).toBe(crust.crust.length);
  });

  it('spends a move only on a swap that works, and ends when they are gone', () => {
    const run = new ColorRun(3);
    const moves = run.moves;
    for (let c = 0; c < 7; c++) {
      if (!swapWorks(run.grid, { r: 0, c }, { r: 0, c: c + 1 })) {
        expect(run.swap({ r: 0, c }, { r: 0, c: c + 1 })).toEqual([]);
        break;
      }
    }
    expect(run.moves).toBe(moves);

    run.moves = 1;
    run.spec = { ...run.spec, goal: { kind: 'score', need: 1_000_000 } };
    const [from, to] = findMoves(run.grid)[0];
    expect(run.swap(from, to).length).toBeGreaterThan(0);
    expect(run.outOfMoves).toBe(true);
    const next = findMoves(run.grid)[0];
    expect(run.swap(next[0], next[1])).toEqual([]);
  });

  it('boils over spare moves without leaving lines or holes', () => {
    const d = dispenser();
    const board = boardOf(d.tray());
    const waves = boilOver(board, d, 5);
    expect(waves[0].primed).toHaveLength(5);
    expect(board.grid.flat().every(Boolean)).toBe(true);
    expect(findMatches(board.grid)).toHaveLength(0);
  });
});
