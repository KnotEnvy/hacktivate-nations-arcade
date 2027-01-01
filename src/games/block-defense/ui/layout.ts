// Where things sit on the 800x600 canvas. An upright phone shows it about
// half size, so touch gets its own arrangement: the sheet drawn a little
// smaller, a tall drawer and a wide bench with finger-sized buttons.

import { BOARD, FOOT, SIDE } from '../render/kit';

export interface Layout {
  touch: boolean;
  /** How the sheet, drawn about BOARD, is placed on screen. */
  scale: number;
  dx: number;
  dy: number;
  side: { x: number; y: number; w: number; h: number };
  /** Top of the drawer. */
  footY: number;
}

export const DESK: Layout = {
  touch: false,
  scale: 1,
  dx: 0,
  dy: 0,
  side: SIDE,
  footY: FOOT.y,
};

const SMALL = 42 / 44;

export const PHONE: Layout = {
  touch: true,
  scale: SMALL,
  dx: 6 - BOARD.x * SMALL,
  dy: 40 - BOARD.y * SMALL,
  side: { x: 600, y: 0, w: 200, h: 600 },
  footY: 504,
};

export const screenX = (l: Layout, x: number): number => l.dx + x * l.scale;
export const screenY = (l: Layout, y: number): number => l.dy + y * l.scale;
export const sheetX = (l: Layout, x: number): number => (x - l.dx) / l.scale;
export const sheetY = (l: Layout, y: number): number => (y - l.dy) / l.scale;
