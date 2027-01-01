// Where the battle screen puts things. A desktop keeps a slim bench on the
// right. A sideways phone is shown at about half size, so there the sheet gives
// up a little room for a wider bench and drawer with finger-sized buttons. An
// upright phone gets a tall canvas: what is coming above, the sheet turned a
// quarter in the middle, and the drawer below it under the thumbs.

import { FLAT, TURNED, type Grid } from '../render/grid';
import { BOARD, CELL, FOOT, SIDE } from '../render/kit';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The upright screen's rows, top to bottom. */
export interface Tall {
  height: number;
  bar: Rect;
  strip: Rect;
  /** The ruled area of the sheet, on screen. */
  map: Rect;
  /** The buttons that change with what is in hand. */
  row: Rect;
  drawer: Rect;
}

export interface Layout {
  touch: boolean;
  /** How the sheet, drawn about BOARD, is placed on screen. */
  scale: number;
  dx: number;
  dy: number;
  side: Rect;
  /** Top of the drawer; a block carried above it is over the sheet. */
  footY: number;
  grid: Grid;
  tall: Tall | null;
}

export const DESK: Layout = {
  touch: false,
  scale: 1,
  dx: 0,
  dy: 0,
  side: SIDE,
  footY: FOOT.y,
  grid: FLAT,
  tall: null,
};

const SMALL = 42 / 44;

export const PHONE: Layout = {
  touch: true,
  scale: SMALL,
  dx: 6 - BOARD.x * SMALL,
  dy: 40 - BOARD.y * SMALL,
  side: { x: 600, y: 0, w: 200, h: 600 },
  footY: 504,
  grid: FLAT,
  tall: null,
};

const EDGE = 8;

let cached: Layout | null = null;

/** The upright screen for a canvas this tall. */
export function tallLayout(height: number): Layout {
  if (cached?.tall?.height === height) return cached;
  const bar = { x: 0, y: 0, w: 800, h: 58 };
  const strip = { x: 0, y: 58, w: 800, h: 116 };
  const top = strip.y + strip.h + 6;
  let rowH = 112;
  let drawerH = 118;
  const room = height - top - rowH - drawerH - EDGE * 3;
  // Whichever way round gives the bigger squares.
  const fit = (g: Grid) => Math.min((800 - EDGE) / g.cols, room / g.rows);
  const grid = fit(TURNED) >= fit(FLAT) ? TURNED : FLAT;
  const cell = Math.floor(fit(grid));
  // What the sheet leaves over goes to the buttons first.
  let spare = room - cell * grid.rows;
  const more = Math.min(28, Math.floor(spare * 0.3));
  rowH += more;
  spare -= more;
  const deeper = Math.min(44, Math.floor(spare * 0.5));
  drawerH += deeper;
  spare -= deeper;
  const map = {
    x: (800 - cell * grid.cols) / 2,
    y: top + Math.floor(spare / 2),
    w: cell * grid.cols,
    h: cell * grid.rows,
  };
  const drawer = {
    x: EDGE,
    y: height - EDGE - drawerH,
    w: 800 - EDGE * 2,
    h: drawerH,
  };
  const row = { x: EDGE, y: drawer.y - EDGE - rowH, w: drawer.w, h: rowH };
  const scale = cell / CELL;
  cached = {
    touch: true,
    scale,
    dx: map.x - grid.board.x * scale,
    dy: map.y - grid.board.y * scale,
    side: { x: 800, y: 0, w: 0, h: height },
    footY: drawer.y,
    grid,
    tall: { height, bar, strip, map, row, drawer },
  };
  return cached;
}

export const screenX = (l: Layout, x: number): number => l.dx + x * l.scale;
export const screenY = (l: Layout, y: number): number => l.dy + y * l.scale;
export const sheetX = (l: Layout, x: number): number => (x - l.dx) / l.scale;
export const sheetY = (l: Layout, y: number): number => (y - l.dy) / l.scale;

/** The middle of a square, on screen. */
export const cellCentre = (l: Layout, cell: number): [number, number] => [
  screenX(l, l.grid.left(cell) + CELL / 2),
  screenY(l, l.grid.top(cell) + CELL / 2),
];
