// Where things stand on the 800x600 picture.

import { FIELD_COLS } from '../content/farm';
import { ownedRect } from '../sim/rules';

export const HUD_H = 64;
export const BAR_Y = 502;
export const BAR_H = 600 - BAR_Y;

export const TILE_W = 66;
export const TILE_H = 62;
export const FIELD_X = (800 - FIELD_COLS * TILE_W) / 2;
export const FIELD_Y = 184;

/** A bed's corner in field coordinates, before the field is drawn closer. */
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

/** A small plot is drawn closer in, by parcel. */
const FIELD_ZOOM = [1.36, 1.25, 1.2, 1, 1] as const;

export const zoomOf = (land: number): number => FIELD_ZOOM[land] ?? 1;

export const onScreenX = (x: number, land: number): number =>
  400 + (x - 400) * zoomOf(land);
export const onScreenY = (y: number, land: number): number =>
  FIELD_Y + (y - FIELD_Y) * zoomOf(land);

/** Draw in field coordinates from here; undo with `restore`. */
export function zoomField(
  ctx: CanvasRenderingContext2D,
  land: number
): void {
  const zoom = zoomOf(land);
  if (zoom === 1) return;
  ctx.translate(400, FIELD_Y);
  ctx.scale(zoom, zoom);
  ctx.translate(-400, -FIELD_Y);
}

/** A bed as it stands on the screen. */
export function tileRect(i: number, land: number): Rect {
  const zoom = zoomOf(land);
  return {
    x: onScreenX(tileX(i), land),
    y: onScreenY(tileY(i), land),
    w: TILE_W * zoom,
    h: TILE_H * zoom,
  };
}

/** All the owned beds as they stand on the screen. */
export function fieldRect(land: number): Rect {
  const own = ownedRect(land);
  const zoom = zoomOf(land);
  return {
    x: onScreenX(FIELD_X + own.col * TILE_W, land),
    y: onScreenY(FIELD_Y + own.row * TILE_H, land),
    w: own.cols * TILE_W * zoom,
    h: own.rows * TILE_H * zoom,
  };
}

/** The tool shelf along the bottom. */
const shelf = (x: number, w: number): Rect => ({ x, y: 505, w, h: 94 });
export const SHELF = {
  hand: shelf(3, 76),
  seed: shelf(80, 76),
  water: shelf(157, 76),
  soil: shelf(234, 76),
  lens: shelf(311, 60),
  market: shelf(372, 76),
  town: shelf(449, 76),
  estate: shelf(526, 76),
  sleep: shelf(603, 108),
  fast: shelf(712, 85),
} as const;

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
