// Where each square of the sheet is drawn. A desktop and a sideways phone show
// the sheet as the rules have it. An upright phone turns it a quarter, doors at
// the top and the toy box at the foot, which makes every square a quarter again
// as large. Only the drawing turns: blocks, shadows and words stay upright.

import { colOf, rowOf } from '../sim/board';
import { COLS, ROWS } from '../sim/types';
import { BOARD, CELL } from './kit';

export interface Grid {
  readonly turned: boolean;
  /** Squares across and down, as seen. */
  readonly cols: number;
  readonly rows: number;
  /** The ruled area, in sheet pixels. */
  readonly board: { x: number; y: number; w: number; h: number };
  /** Sheet pixels of a point given in squares of the rules' field. */
  x(fx: number, fy: number): number;
  y(fx: number, fy: number): number;
  /** Top-left corner of a square, as seen. */
  left(cell: number): number;
  top(cell: number): number;
  /** A direction or offset in the field, as it looks. */
  dir(dx: number, dy: number): [number, number];
  /** The field direction that looks like this one. */
  fieldDir(sx: number, sy: number): [number, number];
  /** The square (column, row) under a point of the sheet, or null. */
  at(x: number, y: number): [number, number] | null;
}

function make(turned: boolean): Grid {
  const cols = turned ? ROWS : COLS;
  const rows = turned ? COLS : ROWS;
  const board = { x: BOARD.x, y: BOARD.y, w: cols * CELL, h: rows * CELL };
  const dir = (dx: number, dy: number): [number, number] =>
    turned ? [-dy, dx] : [dx, dy];
  const x = turned
    ? (_fx: number, fy: number) => board.x + (ROWS - fy) * CELL
    : (fx: number) => board.x + fx * CELL;
  const y = turned
    ? (fx: number) => board.y + fx * CELL
    : (_fx: number, fy: number) => board.y + fy * CELL;
  return {
    turned,
    cols,
    rows,
    board,
    x,
    y,
    left: cell => x(colOf(cell), rowOf(cell) + (turned ? 1 : 0)),
    top: cell => y(colOf(cell), rowOf(cell)),
    dir,
    fieldDir: (sx, sy) => (turned ? [sy, -sx] : [sx, sy]),
    at(px, py) {
      const c = Math.floor((px - board.x) / CELL);
      const r = Math.floor((py - board.y) / CELL);
      if (c < 0 || c >= cols || r < 0 || r >= rows) return null;
      return turned ? [r, ROWS - 1 - c] : [c, r];
    },
  };
}

export const FLAT: Grid = make(false);
export const TURNED: Grid = make(true);
