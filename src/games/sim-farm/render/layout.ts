// Where things stand on the 800x600 picture.

import { FIELD_COLS } from '../content/farm';

export const HUD_H = 64;
export const BAR_Y = 502;
export const BAR_H = 600 - BAR_Y;

export const TILE_W = 66;
export const TILE_H = 62;
export const FIELD_X = (800 - FIELD_COLS * TILE_W) / 2;
export const FIELD_Y = 184;

export const tileX = (i: number): number =>
  FIELD_X + (i % FIELD_COLS) * TILE_W;
export const tileY = (i: number): number =>
  FIELD_Y + Math.floor(i / FIELD_COLS) * TILE_H;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const inRect = (r: Rect, x: number, y: number): boolean =>
  x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

/** Things in the yard that can be tapped. */
export const SPOTS = {
  house: { x: 8, y: 92, w: 122, h: 112 },
  well: { x: 18, y: 214, w: 76, h: 76 },
  hives: { x: 6, y: 292, w: 122, h: 56 },
  pond: { x: 6, y: 420, w: 124, h: 72 },
  barn: { x: 668, y: 86, w: 128, h: 118 },
  coop: { x: 672, y: 214, w: 122, h: 90 },
  pasture: { x: 670, y: 312, w: 126, h: 182 },
} as const satisfies Record<string, Rect>;

export type SpotId = keyof typeof SPOTS;

/** Workshops along the hedge behind the field, left to right. */
export const WORKSHOP_X = {
  mill: 184,
  kitchen: 292,
  dairy: 400,
  press: 508,
  loom: 612,
} as const;
export const WORKSHOP_Y = 172;
