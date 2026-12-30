// The upright cabinet. Nothing here is a rule: the road, the rows and the
// ship are still worked out on the 800x600 highway, and this only says where
// each of them is drawn on a taller canvas.
//
// Things level with the ship, or behind it, are drawn SCALE times larger. The
// road ahead is stretched further still, so the lanes run the whole height
// while a row appears, closes and arrives after exactly the same time. A
// hazard is placed by the road left between its front edge and the ship, so
// it touches the ship on screen in the frame it touches it in the rules.

import { SHIP_HITBOX } from '../entities/Player';
import { DECK_Y, SHIP_Y, SPAWN_Y, VIEW_H, VIEW_W } from './layout';

export const SCALE = 1.25;
/** The two-row sign across the top, where rows emerge from under. */
export const TALL_GANTRY = 150;
/** Power-ups and hull, across the foot. */
export const TALL_DECK = 84;
/** The ship's centre sits this far up, leaving the thumb room below it. */
export const THUMB = 330;

const SHIP_TOP = SHIP_Y - SHIP_HITBOX / 2;

export interface Upright {
  height: number;
  /** Near the ship: screen = road x SCALE, plus this. */
  dx: number;
  dy: number;
  /** Extra road-px drawn for each road-px still ahead of the ship. */
  stretch: number;
  /** Screen px per road px ahead: how fast the scenery must run. */
  scroll: number;
}

export function uprightFor(height: number): Upright | null {
  if (height <= VIEW_H) return null;
  const dy = height - THUMB - SHIP_Y * SCALE;
  const shipTop = SHIP_TOP * SCALE + dy;
  const scroll = (shipTop - TALL_GANTRY) / (SHIP_TOP - SPAWN_Y);
  return {
    height,
    dx: (VIEW_W / 2) * (1 - SCALE),
    dy,
    stretch: scroll / SCALE - 1,
    scroll,
  };
}

/**
 * How far up (in road px) to draw something whose front edge is at `front`,
 * over where the plain scale would put it.
 */
export const lift = (up: Upright, front: number): number =>
  -Math.max(0, SHIP_TOP - front) * up.stretch;

/** Screen position of a road point. */
export const toScreen = (up: Upright, x: number, y: number) => ({
  x: x * SCALE + up.dx,
  y: (y + lift(up, y)) * SCALE + up.dy,
});

/** The road x under a screen x. */
export const toRoadX = (up: Upright, x: number): number => (x - up.dx) / SCALE;

/**
 * The rules drop things just past the deck of the 4:3 frame. A taller canvas
 * can still see that far down, so they fade out behind the ship instead.
 */
export const fade = (y: number): number =>
  Math.max(0, Math.min(1, (DECK_Y + 40 - y) / 60));
