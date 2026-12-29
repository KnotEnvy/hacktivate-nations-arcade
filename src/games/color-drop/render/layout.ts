import type { Pos } from '../logic/board';

export const CELL = 64;
export const TRAY = { x: 32, y: 52, size: CELL * 8 };
export const SIDE = { x: 574, w: 206 };
/** The lamp on the level card. */
export const HINT_BUTTON = { x: 718, y: 50, w: 52, h: 52 };
/** The whole card asks for a hint, so a thumb can find it. */
export const HINT_AREA = { x: SIDE.x, y: 40, w: SIDE.w, h: 80 };

// Two shapes of cabinet. The 4:3 one serves desktops and sideways phones. A
// phone held upright gets a taller canvas from the shell: the counters stack
// above the tray, the tray fills the width, and the lamp sits under the thumb.

export const HEIGHT = 600;
const TALL_CELL = 96;
/** The tray's copper edge is thinner on a phone, to give the drops the width. */
export const TALL_RIM = 10;
const TOP = 190;
const BOTTOM = 140;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Tall {
  height: number;
  /** The drops, in canvas units. */
  tray: Rect;
  /** Draws the 4:3 tray's coordinates onto the tall one. */
  scale: number;
  dx: number;
  dy: number;
  level: Rect;
  goal: Rect;
  moves: Rect;
  /** Baseline of the one-line message above the tray. */
  lineY: number;
  score: Rect;
  chain: Rect;
  hint: Rect;
}

export function tallLayout(height: number): Tall {
  const spare = height - 1200;
  const size = TALL_CELL * 8;
  const tray = {
    x: (800 - size) / 2,
    y: 254 + Math.round(spare * 0.45),
    w: size,
    h: size,
  };
  const scale = TALL_CELL / CELL;
  const top = { y: 12, h: TOP + Math.min(60, Math.round(spare * 0.2)) };
  const bottom = {
    y: Math.min(
      height - BOTTOM - 12,
      tray.y + tray.h + 28 + Math.round(spare * 0.3)
    ),
    h: BOTTOM,
  };
  return {
    height,
    tray,
    scale,
    dx: tray.x - TRAY.x * scale,
    dy: tray.y - TRAY.y * scale,
    level: { x: 12, w: 170, ...top },
    goal: { x: 192, w: 416, ...top },
    moves: { x: 618, w: 170, ...top },
    lineY: tray.y - 26,
    score: { x: 12, w: 300, ...bottom },
    chain: { x: 322, w: 304, ...bottom },
    hint: { x: 636, w: 152, ...bottom },
  };
}

/** A canvas point as the 4:3 tray's coordinates. */
export const toTray = (
  tall: Tall | null,
  p: { x: number; y: number }
): { x: number; y: number } =>
  tall
    ? { x: (p.x - tall.dx) / tall.scale, y: (p.y - tall.dy) / tall.scale }
    : p;

export const centre = (p: Pos): { x: number; y: number } => ({
  x: TRAY.x + p.c * CELL + CELL / 2,
  y: TRAY.y + p.r * CELL + CELL / 2,
});

export function cellAt(x: number, y: number): Pos | null {
  const c = Math.floor((x - TRAY.x) / CELL);
  const r = Math.floor((y - TRAY.y) / CELL);
  return r >= 0 && r < 8 && c >= 0 && c < 8 ? { r, c } : null;
}

export interface Flavour {
  name: string;
  deep: string;
  base: string;
  light: string;
}

/** Six lacquers, each poured into its own shape. */
export const FLAVOURS: Flavour[] = [
  { name: 'beads', deep: '#8c0a2b', base: '#f0295a', light: '#ffa0b4' },
  { name: 'drips', deep: '#9a4100', base: '#ff8a1f', light: '#ffd0a0' },
  { name: 'stars', deep: '#9a7200', base: '#ffd21a', light: '#fff5ae' },
  { name: 'squares', deep: '#09602d', base: '#27c464', light: '#b4f7ca' },
  { name: 'diamonds', deep: '#0c318f', base: '#2e79ff', light: '#aecdff' },
  { name: 'triangles', deep: '#47128a', base: '#a44df5', light: '#e2bdff' },
];

export const INK = '#3b1431';
export const CREAM = '#fff4e4';
export const PLUM = '#21091d';
