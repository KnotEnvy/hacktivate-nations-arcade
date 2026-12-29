// Where things stand on the battle screen.

import { COLS, ROWS } from '../battle/path';

export const BOARD = { x: 220, y: 292, cell: 60 } as const;

export interface Spot {
  x: number;
  y: number;
}

export const cellCentre = (cell: number): Spot => ({
  x: BOARD.x + ((cell % COLS) + 0.5) * BOARD.cell,
  y: BOARD.y + (Math.floor(cell / COLS) + 0.5) * BOARD.cell,
});

/**
 * The cell the brush is on. Its catch is round and smaller than the square,
 * so a diagonal pull does not snag the runes on either side.
 */
export function cellAtPoint(x: number, y: number, reach = 0.43): number | null {
  const cx = Math.floor((x - BOARD.x) / BOARD.cell);
  const cy = Math.floor((y - BOARD.y) / BOARD.cell);
  if (cx < 0 || cy < 0 || cx >= COLS || cy >= ROWS) return null;
  const cell = cy * COLS + cx;
  const c = cellCentre(cell);
  return Math.hypot(x - c.x, y - c.y) <= BOARD.cell * reach ? cell : null;
}

export const onBoard = (x: number, y: number, margin = 18): boolean =>
  x >= BOARD.x - margin &&
  y >= BOARD.y - margin &&
  x <= BOARD.x + COLS * BOARD.cell + margin &&
  y <= BOARD.y + ROWS * BOARD.cell + margin;

/** Party members stand leader-first, nearest the foes. */
export const heroSpot = (i: number): Spot => ({ x: 284 - i * 74, y: 236 - (i % 2) * 8 });

const FOE_X = [[590], [505, 685], [458, 590, 718], [430, 535, 645, 742]];

export const foeSpot = (i: number, count: number): Spot => ({
  x: FOE_X[Math.min(4, count) - 1][Math.min(i, 3)],
  y: 234 - (count > 2 && i % 2 ? 14 : 0),
});

/** The side card of party slot `i`: two left of the board, two right. */
export const slotBox = (i: number): Spot => ({
  x: i < 2 ? 8 : 592,
  y: 282 + (i % 2) * 132,
});
