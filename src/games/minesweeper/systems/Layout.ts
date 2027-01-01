// ===== src/games/minesweeper/systems/Layout.ts =====
//
// Where everything sits, for a given field size. Three bands, top to
// bottom: the instrument (a readout strip and the field in one slate
// housing), then the desk strip (difficulty keys, the flag-mode switch, the
// best time, the hint line). The instrument is centred in the space above
// the desk, so a small field floats as one object instead of leaving its
// readouts stranded at the top of the screen. Nothing here draws; the
// renderers and the input path both read the same rects, so what is drawn
// is exactly what is clickable.
//
// A desk has a second arrangement (see sideLayout): a field that is about as
// tall as it is wide takes the whole height of the canvas, and the readouts
// and controls stand in a console down its left side. Only the widest field
// keeps the bands.
//
// An upright phone gives a taller canvas (see tallLayout): the field fills
// the width and the controls stack under it. A field too wide for squares of
// TALL_CELL shows through a window that the player drags.

import type { Difficulty } from './Board';

export const CANVAS_W = 800;
export const CANVAS_H = 600;
/** The readout strip at the top of the housing. */
export const HEADER_H = 46;
/** The desk strip along the bottom of the canvas. */
export const FOOTER_H = 58;
/** Clear space between the tiles and any other band. */
export const BOARD_MARGIN = 12;
/**
 * Clear space above the housing and between it and the desk strip, so the
 * instrument never sits flush with the canvas edge (its screws and soft
 * shadow need the room).
 */
export const HOUSING_GAP = 12;
export const MIN_CELL = 20;
export const MAX_CELL = 36;
/**
 * The same bands on a phone, where the canvas shows at about half size:
 * taller readouts and desk keys, thinner gaps so the tiles stay as large.
 */
const COMPACT = {
  header: 52,
  footer: 70,
  margin: 7,
  gap: 5,
  maxCell: 50,
};
/**
 * The desk's side arrangement: the console's width, the gaps round it, and
 * the tiles' margin (wide enough to letter the survey grid in).
 */
export const SIDE = {
  gap: 8,
  pad: 6,
  margin: 16,
  console: 180,
  maxCell: 60,
  /** Fields wider than this against their height keep the bands. */
  widest: 1.2,
};
/** The housing never gets narrower than its readouts need. */
const MIN_HOUSING_W = 452;
/** Keeps the housing's edge off the canvas edge on the widest field. */
const SIDE_GUTTER = 8;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The square of the field in the middle of the window, in tiles. */
export interface ViewAt {
  col: number;
  row: number;
}

export interface FieldLayout {
  /** The desk's side arrangement: the console stands left of the field. */
  side: boolean;
  /** Side only: where the guidance is written, wrapped, in the console. */
  note: Rect | null;
  /** Upright, with felt to spare above: the nameplate along the header. */
  plate: Rect | null;
  /** The phone arrangement: large type and keys, no hint line. */
  compact: boolean;
  /** The upright-phone stack. */
  tall: boolean;
  /** Upright, the run over: the field alone, without the dead controls. */
  done: boolean;
  /** The field is wider or taller than the window and can be dragged. */
  scroll: boolean;
  /** The part of the canvas the tiles show through: `board` unless scrolling. */
  window: Rect;
  /** Scrolling only: what to press to jump, and the little field drawn there. */
  map: { hit: Rect; board: Rect } | null;
  /** Upright only: the first baseline of the guidance, when there is room. */
  noteY: number | null;
  cols: number;
  rows: number;
  cell: number;
  /** The tiles themselves. */
  board: Rect;
  /** The tiles plus their margin: the recessed well inside the housing. */
  well: Rect;
  /** The readout strip. */
  header: Rect;
  /** Header and well together: the instrument. */
  housing: Rect;
  /** The desk strip. */
  footer: Rect;
  face: { x: number; y: number; r: number };
  minesReadout: Rect;
  timeReadout: Rect;
  keys: Record<Difficulty, Rect>;
  flagSwitch: Rect;
  hintKey: Rect;
  best: Rect;
  hintY: number;
}

export type HudTarget =
  | { kind: 'cell'; row: number; col: number }
  | { kind: 'face' }
  | { kind: 'key'; id: Difficulty }
  | { kind: 'flagSwitch' }
  | { kind: 'hint' }
  | { kind: 'map' };

const KEY_W: Record<Difficulty, number> = { easy: 100, medium: 134, hard: 120 };
const COMPACT_KEY_W: Record<Difficulty, number> = {
  easy: 96,
  medium: 124,
  hard: 96,
};
const KEY_GAP = 6;
const SWITCH_W = 154;
const HINT_W = 76;
const BEST_W = 128;
const GROUP_GAP = 22;
const HINT_GAP = 8;
const ROW_H = 31;

/**
 * Upright: a scrolling field's squares, in canvas units. 32 css px on the
 * narrowest phone (320 css px for 800 units).
 */
export const TALL_CELL = 80;
const TALL = {
  gap: 8,
  header: 124,
  margin: 6,
  /** The flag switch, HINT and BEST. */
  row: 128,
  /** The size keys; a scrolling field puts its map there once under way. */
  keys: 112,
  mapKeys: 150,
  maxCell: 88,
  note: 80,
  /** The most the header grows up into the felt above the instrument. */
  lift: 170,
  /** Of that, the strip along the top that carries the nameplate. */
  plate: 58,
};

export const isTall = (height: number): boolean => height > CANVAS_H;

function tallLayout(
  cols: number,
  rows: number,
  width: number,
  height: number,
  view: ViewAt | undefined,
  done: boolean
): FieldLayout {
  const { gap, margin } = TALL;
  const headerH = TALL.header;
  const spare = Math.max(0, height - 1200);
  const rowH = TALL.row + Math.min(32, Math.floor(spare * 0.1));
  const inner = width - SIDE_GUTTER * 2;
  const fitW = Math.floor((inner - margin * 2) / cols);
  const scroll = fitW < TALL_CELL;
  const keysH =
    (scroll ? TALL.mapKeys : TALL.keys) +
    Math.min(50, Math.floor(spare * 0.15));
  const footerH = done ? gap : rowH + keysH + gap * 3;
  const footer: Rect = { x: 0, y: height - footerH, w: width, h: footerH };

  const room = footer.y - gap - headerH - margin * 2;
  const cell = scroll
    ? TALL_CELL
    : Math.max(MIN_CELL, Math.min(TALL.maxCell, fitW, Math.floor(room / rows)));
  const boardW = cols * cell;
  const boardH = rows * cell;
  const winW = Math.min(boardW, inner - margin * 2);
  const winH = Math.min(boardH, room);
  const housingH = headerH + winH + margin * 2;
  const slack = footer.y - housingH;
  const noted = !done && slack >= TALL.note + gap * 2;
  // In play, sat toward the thumb rather than in the middle of what is left.
  const top = Math.max(
    gap,
    Math.floor((slack - (noted ? TALL.note : 0)) * (done ? 0.5 : 0.6))
  );

  const window: Rect = {
    x: Math.round((width - winW) / 2),
    y: top + headerH + margin,
    w: winW,
    h: winH,
  };
  const at = view ?? { col: cols / 2, row: rows / 2 };
  const offset = (centre: number, size: number, whole: number): number =>
    Math.round(Math.max(0, Math.min(whole - size, centre * cell - size / 2)));
  const board: Rect = {
    x: window.x - offset(at.col, winW, boardW),
    y: window.y - offset(at.row, winH, boardH),
    w: boardW,
    h: boardH,
  };
  const well: Rect = {
    x: window.x - margin,
    y: window.y - margin,
    w: winW + margin * 2,
    h: winH + margin * 2,
  };
  // The field stays toward the thumb; where that leaves felt above the
  // instrument, its header grows up into it: a nameplate along the top, and
  // taller readouts with a larger face between them.
  const lift = done ? 0 : Math.min(TALL.lift, Math.max(0, top - gap));
  const plateH = lift >= TALL.plate ? TALL.plate : 0;
  const housing: Rect = {
    x: SIDE_GUTTER,
    y: top - lift,
    w: inner,
    h: housingH + lift,
  };
  const header: Rect = {
    x: SIDE_GUTTER,
    y: top - lift,
    w: inner,
    h: headerH + lift,
  };
  const plate: Rect | null = plateH
    ? { x: header.x, y: header.y, w: header.w, h: plateH }
    : null;
  const readoutW = 268;
  const readoutY = header.y + plateH + (plateH ? 6 : 18);
  const readoutH = header.y + header.h - 14 - readoutY;
  const minesReadout: Rect = {
    x: header.x + 16,
    y: readoutY,
    w: readoutW,
    h: readoutH,
  };
  const timeReadout: Rect = {
    x: header.x + header.w - 16 - readoutW,
    y: readoutY,
    w: readoutW,
    h: readoutH,
  };

  const rowY = footer.y + gap;
  const flagSwitch: Rect = { x: SIDE_GUTTER, y: rowY, w: 420, h: rowH };
  const hintKey: Rect = { x: 436, y: rowY, w: 196, h: rowH };
  const best: Rect = { x: 640, y: rowY, w: 152, h: rowH };
  const keysY = rowY + rowH + gap;
  const keyW = Math.floor((inner - gap * 2) / 3);
  const keys = {} as Record<Difficulty, Rect>;
  (['easy', 'medium', 'hard'] as const).forEach((id, i) => {
    keys[id] = {
      x: SIDE_GUTTER + i * (keyW + gap),
      y: keysY,
      w: keyW,
      h: keysH,
    };
  });

  let map: FieldLayout['map'] = null;
  if (scroll) {
    const s = Math.max(4, Math.floor((keysH - 12) / rows));
    const mapBoard: Rect = {
      x: SIDE_GUTTER + 16,
      y: keysY + Math.floor((keysH - rows * s) / 2),
      w: cols * s,
      h: rows * s,
    };
    map = {
      hit: { x: SIDE_GUTTER, y: keysY, w: mapBoard.w + 32, h: keysH },
      board: mapBoard,
    };
  }

  return {
    side: false,
    note: null,
    plate,
    compact: true,
    tall: true,
    done,
    scroll,
    window,
    map,
    noteY: noted ? well.y + well.h + gap + 30 : null,
    cols,
    rows,
    cell,
    board,
    well,
    header,
    housing,
    footer,
    face: {
      x: width / 2,
      y: readoutY + readoutH / 2 + 2,
      r: 52 + Math.min(30, Math.round((readoutH - 92) * 0.4)),
    },
    minesReadout,
    timeReadout,
    keys,
    flagSwitch,
    hintKey,
    best,
    hintY: 0,
  };
}

/** The view a layout actually shows, after it has been held to the edges. */
export function viewOf(L: FieldLayout): ViewAt {
  return {
    col: (L.window.x + L.window.w / 2 - L.board.x) / L.cell,
    row: (L.window.y + L.window.h / 2 - L.board.y) / L.cell,
  };
}

/** The view that brings a tile into the window, or null if it is there. */
export function viewToShow(
  L: FieldLayout,
  row: number,
  col: number
): ViewAt | null {
  const x = L.board.x + col * L.cell;
  const y = L.board.y + row * L.cell;
  const w = L.window;
  if (
    x >= w.x &&
    y >= w.y &&
    x + L.cell <= w.x + w.w &&
    y + L.cell <= w.y + w.h
  ) {
    return null;
  }
  return { col: col + 0.5, row: row + 0.5 };
}

/** The view a press on the map asks for. */
export function viewFromMap(L: FieldLayout, x: number, y: number): ViewAt {
  const m = L.map!.board;
  const clamp = (v: number): number => Math.max(0, Math.min(1, v));
  return {
    col: clamp((x - m.x) / m.w) * L.cols,
    row: clamp((y - m.y) / m.h) * L.rows,
  };
}

export function computeLayout(
  cols: number,
  rows: number,
  width = CANVAS_W,
  height = CANVAS_H,
  compact = false,
  view?: ViewAt,
  /** Upright only: the run is over, so the controls go. */
  done = false
): FieldLayout {
  if (isTall(height)) {
    return tallLayout(cols, rows, width, height, view, done);
  }
  if (!compact && cols / rows <= SIDE.widest) {
    return sideLayout(cols, rows, width, height);
  }
  const footerH = compact ? COMPACT.footer : FOOTER_H;
  const headerH = compact ? COMPACT.header : HEADER_H;
  const margin = compact ? COMPACT.margin : BOARD_MARGIN;
  const gap = compact ? COMPACT.gap : HOUSING_GAP;
  const footer: Rect = { x: 0, y: height - footerH, w: width, h: footerH };

  const fitW = Math.floor((width - margin * 2 - SIDE_GUTTER * 2) / cols);
  const fitH = Math.floor((footer.y - gap * 2 - headerH - margin * 2) / rows);
  const maxCell = compact ? COMPACT.maxCell : MAX_CELL;
  const cell = Math.max(MIN_CELL, Math.min(maxCell, fitW, fitH));

  const boardW = cols * cell;
  const boardH = rows * cell;
  const wellW = boardW + margin * 2;
  const wellH = boardH + margin * 2;
  const housingW = Math.max(wellW, compact ? 520 : MIN_HOUSING_W);
  const housingH = headerH + wellH;
  const top = Math.max(gap, Math.floor((footer.y - housingH) / 2));
  const housingX = Math.round((width - housingW) / 2);

  const housing: Rect = { x: housingX, y: top, w: housingW, h: housingH };
  const header: Rect = { x: housingX, y: top, w: housingW, h: headerH };
  const board: Rect = {
    x: Math.round((width - boardW) / 2),
    y: top + headerH + margin,
    w: boardW,
    h: boardH,
  };
  const well: Rect = {
    x: board.x - margin,
    y: board.y - margin,
    w: wellW,
    h: wellH,
  };

  const readoutW = compact ? 180 : 112;
  const readoutH = compact ? 40 : 30;
  const readoutY = header.y + (compact ? 7 : 9);
  const minesReadout: Rect = {
    x: header.x + 12,
    y: readoutY,
    w: readoutW,
    h: readoutH,
  };
  const timeReadout: Rect = {
    x: header.x + header.w - 12 - readoutW,
    y: readoutY,
    w: readoutW,
    h: readoutH,
  };
  const face = {
    x: width / 2,
    y: header.y + headerH / 2 + 1,
    r: compact ? 21 : 15,
  };

  // Desk strip: keys, a gap, the switch and HINT, a gap, the best time.
  const keyW = compact ? COMPACT_KEY_W : KEY_W;
  const switchW = compact ? 168 : SWITCH_W;
  const hintW = compact ? 92 : HINT_W;
  const bestW = compact ? 132 : BEST_W;
  const groupGap = compact ? 12 : GROUP_GAP;
  const rowH = compact ? 58 : ROW_H;
  const keysW = keyW.easy + keyW.medium + keyW.hard + KEY_GAP * 2;
  const rowW = keysW + groupGap + switchW + HINT_GAP + hintW + groupGap + bestW;
  const rowY = footer.y + 5;
  let x = Math.round((width - rowW) / 2);
  const keys = {} as Record<Difficulty, Rect>;
  for (const id of ['easy', 'medium', 'hard'] as const) {
    keys[id] = { x, y: rowY, w: keyW[id], h: rowH };
    x += keyW[id] + KEY_GAP;
  }
  x += groupGap - KEY_GAP;
  const flagSwitch: Rect = { x, y: rowY, w: switchW, h: rowH };
  x += switchW + HINT_GAP;
  const hintKey: Rect = { x, y: rowY, w: hintW, h: rowH };
  x += hintW + groupGap;
  const best: Rect = { x, y: rowY, w: bestW, h: rowH };

  return {
    side: false,
    note: null,
    plate: null,
    compact,
    tall: false,
    done: false,
    scroll: false,
    window: board,
    map: null,
    noteY: null,
    cols,
    rows,
    cell,
    board,
    well,
    header,
    housing,
    footer,
    face,
    minesReadout,
    timeReadout,
    keys,
    flagSwitch,
    hintKey,
    best,
    hintY: footer.y + (compact ? 47 : 52),
  };
}

/**
 * The desk, for a field about as tall as it is wide: the tiles take the
 * height of the canvas and everything else stands in a console on the left,
 * face and readouts at the top, then the size keys, the flag switch, HINT and
 * the best time, and the guidance written out underneath.
 */
function sideLayout(
  cols: number,
  rows: number,
  width: number,
  height: number
): FieldLayout {
  const { gap, pad, margin } = SIDE;
  const between = 10;
  const roomH = height - gap * 2 - pad * 2 - margin * 2;
  const roomW =
    width - gap * 2 - pad * 2 - 2 - SIDE.console - between - margin * 2;
  const cell = Math.max(
    MIN_CELL,
    Math.min(SIDE.maxCell, Math.floor(roomH / rows), Math.floor(roomW / cols))
  );
  const boardW = cols * cell;
  const boardH = rows * cell;
  const wellW = boardW + margin * 2;
  const wellH = boardH + margin * 2;
  const housingW = pad + 2 + SIDE.console + between + wellW + pad;
  const housingH = wellH + pad * 2;
  const housing: Rect = {
    x: Math.round((width - housingW) / 2),
    y: Math.round((height - housingH) / 2),
    w: housingW,
    h: housingH,
  };
  const cx = housing.x + pad + 2;
  const cy = housing.y + pad + 4;
  const cw = SIDE.console;
  const consoleH = housing.h - pad * 2 - 8;
  const well: Rect = {
    x: cx + cw + between,
    y: housing.y + pad,
    w: wellW,
    h: wellH,
  };
  const board: Rect = {
    x: well.x + margin,
    y: well.y + margin,
    w: boardW,
    h: boardH,
  };

  const header: Rect = { x: cx, y: cy, w: cw, h: 198 };
  const face = { x: cx + cw / 2, y: cy + 52, r: 26 };
  const minesReadout: Rect = { x: cx, y: cy + 92, w: cw, h: 50 };
  const timeReadout: Rect = { x: cx, y: cy + 148, w: cw, h: 50 };

  const keys = {} as Record<Difficulty, Rect>;
  (['easy', 'medium', 'hard'] as const).forEach((id, i) => {
    keys[id] = { x: cx, y: cy + 212 + i * 40, w: cw, h: 34 };
  });
  const flagSwitch: Rect = { x: cx, y: cy + 340, w: cw, h: 40 };
  const hintKey: Rect = { x: cx, y: cy + 388, w: 84, h: 36 };
  const best: Rect = { x: cx + 90, y: cy + 388, w: cw - 90, h: 36 };
  const footer: Rect = { x: cx, y: cy + 212, w: cw, h: 212 };
  const note: Rect = { x: cx, y: cy + 436, w: cw, h: consoleH - 436 };

  return {
    side: true,
    note,
    plate: null,
    compact: false,
    tall: false,
    done: false,
    scroll: false,
    window: board,
    map: null,
    noteY: null,
    cols,
    rows,
    cell,
    board,
    well,
    header,
    housing,
    footer,
    face,
    minesReadout,
    timeReadout,
    keys,
    flagSwitch,
    hintKey,
    best,
    hintY: note.y,
  };
}

export function contains(r: Rect, x: number, y: number): boolean {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

export function intersects(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
  );
}

/** The tile under a canvas point, or null. */
export function cellAt(
  layout: FieldLayout,
  x: number,
  y: number
): { row: number; col: number } | null {
  if (!contains(layout.board, x, y)) return null;
  if (!contains(layout.window, x, y)) return null;
  const col = Math.floor((x - layout.board.x) / layout.cell);
  const row = Math.floor((y - layout.board.y) / layout.cell);
  if (row < 0 || row >= layout.rows || col < 0 || col >= layout.cols) {
    return null;
  }
  return { row, col };
}

/** Centre of a tile in canvas pixels. */
export function cellCentre(
  layout: FieldLayout,
  row: number,
  col: number
): { x: number; y: number } {
  return {
    x: layout.board.x + (col + 0.5) * layout.cell,
    y: layout.board.y + (row + 0.5) * layout.cell,
  };
}

/**
 * Everything the pointer can press, in one place. `mapShown`: the map has
 * taken the size keys' row (a scrolling field, once under way).
 */
export function hitTest(
  layout: FieldLayout,
  x: number,
  y: number,
  mapShown = false
): HudTarget | null {
  const cell = cellAt(layout, x, y);
  if (cell) return { kind: 'cell', ...cell };
  const dx = x - layout.face.x;
  const dy = y - layout.face.y;
  const reach = layout.face.r + 5;
  if (dx * dx + dy * dy <= reach * reach) return { kind: 'face' };
  if (mapShown && layout.map) {
    if (contains(layout.map.hit, x, y)) return { kind: 'map' };
  } else {
    for (const id of ['easy', 'medium', 'hard'] as const) {
      if (contains(layout.keys[id], x, y)) return { kind: 'key', id };
    }
  }
  if (contains(layout.flagSwitch, x, y)) return { kind: 'flagSwitch' };
  if (contains(layout.hintKey, x, y)) return { kind: 'hint' };
  return null;
}
