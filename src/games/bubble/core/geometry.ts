// The hex tank. Rows never change parity: the ceiling moves instead of the
// bubbles, so a level keeps its designed shape all the way down.

export const D = 44;
export const R = D / 2;
export const ROW_H = D * 0.866;
export const COLS = 11;
export const WALL_L = 158;
export const WALL_R = WALL_L + COLS * D;
export const CEILING_Y = 38;
/** A bubble whose underside crosses this line ends the run. */
export const LINE_Y = 486;
export const LAUNCH_X = 400;
export const LAUNCH_Y = 546;

export interface Cell {
  r: number;
  c: number;
}

export const colsIn = (r: number): number => (r % 2 === 0 ? COLS : COLS - 1);

export const cellX = (r: number, c: number): number =>
  WALL_L + R + c * D + (r % 2 === 1 ? R : 0);

export const cellY = (r: number, drop: number): number =>
  CEILING_Y + R + (r + drop) * ROW_H;

export const valid = ({ r, c }: Cell): boolean =>
  r >= 0 && c >= 0 && c < colsIn(r);

export const key = (r: number, c: number): number => r * 32 + c;

/** Deepest row that still clears the line with `drop` ceiling rows. */
export const lastSafeRow = (drop: number): number =>
  Math.floor((LINE_Y - CEILING_Y - D) / ROW_H) - drop;

export function neighbors(r: number, c: number): Cell[] {
  const shift = r % 2 === 1 ? 0 : -1;
  return [
    { r, c: c - 1 },
    { r, c: c + 1 },
    { r: r - 1, c: c + shift },
    { r: r - 1, c: c + shift + 1 },
    { r: r + 1, c: c + shift },
    { r: r + 1, c: c + shift + 1 },
  ].filter(valid);
}

/** Cube coordinates, for true hex distance and straight hex rays. */
export function toCube({ r, c }: Cell): [number, number, number] {
  const q = c - (r - (r & 1)) / 2;
  return [q, r, -q - r];
}

export function hexDistance(a: Cell, b: Cell): number {
  const [ax, ay, az] = toCube(a);
  const [bx, by, bz] = toCube(b);
  return Math.max(Math.abs(ax - bx), Math.abs(ay - by), Math.abs(az - bz));
}
