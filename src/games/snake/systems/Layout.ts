// ===== src/games/snake/systems/Layout.ts =====
//
// The board's two ways up. Desktops and sideways phones see it across a 4:3
// screen, 31 squares wide. A phone held upright sees the same board turned a
// quarter turn, 19 squares wide and 31 tall, so every square is larger. Only
// the picture turns: the rules never know, so the number of squares, the pace
// and the distance to a wall are the same.

import {
  BOARD_W,
  BOARD_X,
  BOARD_Y,
  CANVAS_W,
  CELL,
  COLS,
  ROWS,
} from '../constants';
import type { Dir } from './TurnQueue';

/** The readouts above the upright board. */
export const TALL_HUD = 184;
/** The least room under it, for the power-ups and a thumb. */
const TALL_FOOT = 84;
export const TALL_FRAME = 10;
const MAX_CELL = 40;

export interface Tall {
  height: number;
  cell: number;
  /** Canvas units for each unit of the 4:3 board. */
  k: number;
  /** The bed on screen. */
  board: { x: number; y: number; w: number; h: number };
  /** Top of the strip under the board. */
  footY: number;
}

export function tallLayout(height: number): Tall {
  const room = height - TALL_HUD - TALL_FOOT - TALL_FRAME * 2;
  const cell = Math.min(MAX_CELL, Math.floor(room / COLS));
  const w = cell * ROWS;
  const h = cell * COLS;
  // Nearly all the spare height goes underneath, where the thumb is.
  const y = TALL_HUD + TALL_FRAME + Math.min(20, Math.round((room - h) / 4));
  return {
    height,
    cell,
    k: cell / CELL,
    board: { x: (CANVAS_W - w) / 2, y, w, h },
    footY: y + h + TALL_FRAME,
  };
}

/**
 * The canvas transform that draws the 4:3 board's coordinates onto the upright
 * one: a quarter turn, so that the snake's opening heading points up.
 */
export function boardMatrix(
  t: Tall
): [number, number, number, number, number, number] {
  return [
    0,
    -t.k,
    t.k,
    0,
    t.board.x - t.k * BOARD_Y,
    t.board.y + t.k * (BOARD_W + BOARD_X),
  ];
}

/** The board direction an arrow or a swipe on the upright screen means. */
export const TURNED_DIR: Record<Dir, Dir> = {
  up: 'right',
  down: 'left',
  left: 'up',
  right: 'down',
};

/**
 * Turns the context back upright about a point, for what has a top and a
 * bottom: apples, coins, icons and words. Call inside save/restore.
 */
export function standUp(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number
): void {
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 2);
  ctx.translate(-x, -y);
}
