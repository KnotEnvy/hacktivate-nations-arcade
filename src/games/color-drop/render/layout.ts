import type { Pos } from '../logic/board';

export const CELL = 64;
export const TRAY = { x: 32, y: 52, size: CELL * 8 };
export const SIDE = { x: 574, w: 206 };
/** The lamp on the level card. */
export const HINT_BUTTON = { x: 718, y: 50, w: 52, h: 52 };
/** The whole card asks for a hint, so a thumb can find it. */
export const HINT_AREA = { x: SIDE.x, y: 40, w: SIDE.w, h: 80 };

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
