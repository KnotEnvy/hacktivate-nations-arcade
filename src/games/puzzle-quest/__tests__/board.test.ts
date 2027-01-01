import {
  BASE_WEIGHTS,
  CELLS,
  createBoard,
  findMatches,
  isLegalSwap,
  legalMoves,
  reshuffle,
  resolve,
  swap,
  type Board,
  type GemType,
} from '../logic/board';
import { makeRng } from '../logic/rng';

const LETTERS: Record<string, GemType> = {
  e: 'ember',
  t: 'tide',
  l: 'leaf',
  d: 'dusk',
  s: 'skull',
  f: 'florin',
  x: 'blot',
};

/** A still board (no lines) with the given rows laid over its top. */
function paint(...rows: string[]): Board {
  const filler = 'etetetet ldldldld tetetete dldldldl'.split(' ');
  const cells = Array.from({ length: CELLS }, (_, i) => {
    const r = Math.floor(i / 8);
    const letter = rows[r]?.[i % 8] ?? filler[r % 4][i % 8];
    return { id: i + 1, type: LETTERS[letter === '.' ? filler[r % 4][i % 8] : letter], special: 'none' as const };
  });
  return { cells, nextId: CELLS + 1 };
}

const settle = (board: Board, preferred: number[] = []) =>
  resolve(board, { rng: makeRng(5), weights: BASE_WEIGHTS, preferred });

describe('the window', () => {
  it('opens with no standing line and at least one move, the same for a seed', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const board = createBoard(makeRng(seed), BASE_WEIGHTS);
      expect(findMatches(board.cells)).toHaveLength(0);
      expect(legalMoves(board).length).toBeGreaterThan(0);
      expect(createBoard(makeRng(seed), BASE_WEIGHTS)).toEqual(board);
    }
  });

  it('allows only neighbouring swaps that make a line, never with ink', () => {
    const board = paint('sstsllll'.slice(0, 8), 'eese....');
    const ready = paint('sfds....', '..s.....');
    expect(isLegalSwap(ready, 2, 10)).toBe(true);
    expect(isLegalSwap(ready, 0, 1)).toBe(false);
    expect(isLegalSwap(ready, 0, 10)).toBe(false);
    const blotted = paint('ssxs....', '..s.....');
    expect(isLegalSwap(blotted, 2, 10)).toBe(false);
    expect(board.cells).toHaveLength(CELLS);
  });

  it('turns four into a line pane, five into a rose and a corner into a burst', () => {
    const made = (board: Board) => settle(board)[0].created.map(c => c.gem.special);
    expect(made(paint('ssss....'))).toEqual(['row']);
    expect(made(paint('sssss...'))).toEqual(['rose']);
    expect(made(paint('sss.....', 's.......', 's.......'))).toEqual(['burst']);
    expect(made(paint('sss.....'))).toEqual([]);
  });

  it('washes off ink beside a match and settles every cascade', () => {
    const board = paint('sssx....');
    const steps = settle(board);
    expect(steps[0].cleared.map(c => c.index)).toEqual(expect.arrayContaining([0, 1, 2, 3]));
    expect(findMatches(board.cells)).toHaveLength(0);
    expect(board.cells.every(Boolean)).toBe(true);
  });

  it('fires a special pane caught in a match', () => {
    const board = paint('sss.....');
    board.cells[1] = { ...board.cells[1], special: 'column' };
    const [step] = settle(board);
    expect(step.triggered).toEqual([{ index: 1, special: 'column' }]);
    expect(step.cleared.filter(c => c.index % 8 === 1)).toHaveLength(8);
  });

  it('rearranges a window with no moves left', () => {
    const board = paint();
    // Two colours in a checkerboard of pairs can never line up.
    board.cells = board.cells.map((gem, i) => ({
      ...gem,
      type: (['ember', 'tide', 'leaf', 'dusk'] as const)[((i % 8) + 2 * Math.floor(i / 8)) % 4],
    }));
    expect(legalMoves(board)).toHaveLength(0);
    reshuffle(board, makeRng(3), BASE_WEIGHTS);
    expect(legalMoves(board).length).toBeGreaterThan(0);
    expect(findMatches(board.cells)).toHaveLength(0);
    const [a, b] = legalMoves(board)[0];
    swap(board, a, b);
    expect(findMatches(board.cells).length).toBeGreaterThan(0);
  });
});
