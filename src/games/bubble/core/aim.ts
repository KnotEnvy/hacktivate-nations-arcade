// The flight of a shot. The preview and the real bubble both follow the path
// this returns, so what the dots show is what happens.

import type { Board, Placed } from './board';
import {
  CEILING_Y,
  cellX,
  cellY,
  colsIn,
  D,
  LAUNCH_X,
  LAUNCH_Y,
  R,
  ROW_H,
  WALL_L,
  WALL_R,
  type Cell,
} from './geometry';

export const MIN_ANGLE = -Math.PI + 0.16;
export const MAX_ANGLE = -0.16;

const STEP = 4;
/** Centres this close touch; a little forgiving so gaps can be threaded. */
const HIT = D * 0.84;

export interface Trace {
  /** Launch point, each wall bounce, then where flight stops. */
  path: Array<{ x: number; y: number }>;
  length: number;
  cell: Cell;
  struck: Placed | null;
}

export const clampAngle = (angle: number): number =>
  Math.max(MIN_ANGLE, Math.min(MAX_ANGLE, angle));

/** Angle from the launcher towards a point; points below clamp to the side. */
export function angleTo(x: number, y: number): number {
  const a = Math.atan2(y - LAUNCH_Y, x - LAUNCH_X);
  if (a > 0) return x < LAUNCH_X ? MIN_ANGLE : MAX_ANGLE;
  return clampAngle(a);
}

export function trace(board: Board, angle: number, drop: number): Trace {
  let x = LAUNCH_X;
  let y = LAUNCH_Y;
  let dx = Math.cos(angle) * STEP;
  const dy = Math.sin(angle) * STEP;
  const path = [{ x, y }];
  const top = CEILING_Y + R + drop * ROW_H;
  let length = 0;

  for (let i = 0; i < 2000; i++) {
    x += dx;
    y += dy;
    length += STEP;
    if (x < WALL_L + R || x > WALL_R - R) {
      x = x < WALL_L + R ? 2 * (WALL_L + R) - x : 2 * (WALL_R - R) - x;
      dx = -dx;
      path.push({ x, y });
    }
    if (y <= top) {
      y = top;
      path.push({ x, y });
      return { path, length, cell: snap(board, x, y, drop), struck: null };
    }
    const struck = touching(board, x, y, drop);
    if (struck) {
      path.push({ x, y });
      return { path, length, cell: snap(board, x, y, drop), struck };
    }
  }
  path.push({ x, y });
  return { path, length, cell: snap(board, x, y, drop), struck: null };
}

/** Row nearest a screen height. */
const rowAt = (y: number, drop: number): number =>
  Math.round((y - CEILING_Y - R) / ROW_H) - drop;

function touching(
  board: Board,
  x: number,
  y: number,
  drop: number
): Placed | null {
  const near = rowAt(y, drop);
  let best: Placed | null = null;
  let bestDist = HIT * HIT;
  for (let r = Math.max(0, near - 1); r <= near + 1; r++) {
    for (let c = 0; c < colsIn(r); c++) {
      const b = board.get(r, c);
      if (!b) continue;
      const d = (cellX(r, c) - x) ** 2 + (cellY(r, drop) - y) ** 2;
      if (d < bestDist) {
        bestDist = d;
        best = b;
      }
    }
  }
  return best;
}

/** The nearest free cell that would hold a bubble. */
function snap(board: Board, x: number, y: number, drop: number): Cell {
  const near = rowAt(y, drop);
  let best: Cell = { r: 0, c: 0 };
  let bestDist = Infinity;
  for (let r = Math.max(0, near - 2); r <= Math.max(0, near) + 2; r++) {
    for (let c = 0; c < colsIn(r); c++) {
      if (!board.attaches({ r, c })) continue;
      const d = (cellX(r, c) - x) ** 2 + (cellY(r, drop) - y) ** 2;
      if (d < bestDist) {
        bestDist = d;
        best = { r, c };
      }
    }
  }
  return best;
}

/** The point `distance` along a path. */
export function pointAt(
  path: Trace['path'],
  distance: number
): { x: number; y: number } {
  let left = distance;
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    if (left <= seg) {
      const k = seg ? left / seg : 0;
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k };
    }
    left -= seg;
  }
  return path[path.length - 1];
}
