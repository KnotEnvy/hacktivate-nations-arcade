// No forced guesses, a hint that can be trusted, and nothing paid for the
// blind first press.

import { MinesweeperGame } from '../MinesweeperGame';
import { Board, DIFFICULTIES, DIFFICULTY_ORDER } from '../systems/Board';
import { findHint, solvable, type Hint } from '../systems/Solver';
import { initGame, step } from '@/games/shared/gameTestHarness';

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const minesOf = (b: Board): number[] =>
  b.cells.flatMap((row, r) =>
    row.flatMap((cell, c) => (cell.mine ? [r * b.cols + c] : []))
  );

const openSquares = (b: Board) =>
  b.cells.flatMap((row, r) =>
    row.flatMap((cell, c) =>
      cell.revealed ? [{ cell: r * b.cols + c, number: cell.neighbors }] : []
    )
  );

describe('no forced guess', () => {
  it('is the promise on every size, from a corner, an edge or the middle', () => {
    for (const d of DIFFICULTY_ORDER) {
      const { rows, cols, mines } = DIFFICULTIES[d];
      const starts = [
        [0, 0],
        [0, Math.floor(cols / 2)],
        [Math.floor(rows / 2), Math.floor(cols / 2)],
        [rows - 1, cols - 1],
      ];
      starts.forEach(([row, col], i) => {
        for (let seed = 1; seed <= 4; seed++) {
          const b = Board.for(d);
          b.placeMines(row, col, seeded(seed * 97 + i));
          expect(minesOf(b)).toHaveLength(mines);
          expect(solvable(b, minesOf(b), row * cols + col)).toBe(true);
        }
      });
    }
  });

  it('turns down a field whose last two squares are a coin toss', () => {
    // The top row hides one mine in either of two squares nothing tells apart.
    const field = { cols: 2, rows: 3, mines: 1 };
    expect(solvable(field, [0], 4)).toBe(false);
  });
});

describe('a hint', () => {
  it('only ever points at a safe square, and can finish any field', () => {
    for (const d of DIFFICULTY_ORDER) {
      const b = Board.for(d);
      b.placeMines(0, 0, seeded(7));
      b.reveal(0, 0);
      const mines = new Set(minesOf(b));
      while (!b.isCleared()) {
        const hint = findHint(b, openSquares(b)) as Hint;
        expect(hint).not.toBeNull();
        expect(mines.has(hint.safe)).toBe(false);
        for (const m of hint.mines) expect(mines.has(m)).toBe(true);
        if (hint.rule !== 'count') expect(hint.clues.length).toBeGreaterThan(0);
        b.reveal(Math.floor(hint.safe / b.cols), hint.safe % b.cols);
      }
    }
  });
});

describe('in the game', () => {
  function rig() {
    const h = initGame(new MinesweeperGame());
    const keys = new Set<string>();
    (h.services.input.isKeyPressed as jest.Mock).mockImplementation(
      (code: string) => keys.has(code)
    );
    const g = h.game as unknown as {
      score: number;
      board: Board;
      hint: Hint | null;
      newBest: boolean;
      gameState: string;
      primaryAt(row: number, col: number): void;
      proofText(): string | null;
    };
    const press = (code: string) => {
      keys.add(code);
      step(h, 1);
      keys.delete(code);
      step(h, 1);
    };
    step(h, 2);
    return { h, g, press };
  }

  it('pays nothing for the first press until the field is cleared', () => {
    const { h, g } = rig();
    g.primaryAt(4, 4);
    step(h, 2);
    expect(g.board.safeOpened).toBeGreaterThanOrEqual(9);
    expect(g.score).toBe(0);
  });

  it('shows a proof on H, spends it on the next reveal, and books no best', () => {
    const { h, g, press } = rig();
    g.primaryAt(4, 4);
    step(h, 2);
    // Clear the field on the hint alone.
    for (let i = 0; i < 100 && g.gameState === 'playing'; i++) {
      press('KeyH');
      expect(g.proofText()).toMatch(/safe/);
      const at = g.hint!.safe;
      g.primaryAt(Math.floor(at / g.board.cols), at % g.board.cols);
      expect(g.hint).toBeNull();
      step(h, 1);
    }
    expect(g.board.isCleared()).toBe(true);
    // The first opening is paid with the win.
    expect(g.score).toBeGreaterThanOrEqual(
      g.board.safeTotal * 10 + DIFFICULTIES.easy.clearBonus
    );
    expect(g.newBest).toBe(false);
  });
});
