// Two shapes of cabinet. The 4:3 one serves desktops and sideways phones. A
// phone held upright gets a tall one: the shell makes the canvas taller, and
// this stacks the panels above the glass, which is more than twice as large
// under the finger. On a short phone that stack would squeeze the glass and
// leave a dead band down each side of it, so there the panels stand in those
// bands instead, under one row of numbers, and the glass keeps the height.

import type { Rect } from './screens';
import { CELL, WELL } from './theme';

export const WIDTH = 800;
export const HEIGHT = 600;
/** Sprite detail for the tall cabinet, whose glass is drawn over 2x larger. */
export const TALL_SPRITES = 3;

const STRIP = 228;
/** The one row of numbers above the glass when the panels flank it. */
const BAR = 106;
/** The widest the flanked glass goes: the panels need the bands beside it. */
const FLANK_CELL = 53;
const HINT = 56;
/** Room for the case around the glass. */
const CASE = 60;
const MAX_CELL = 68;

export interface Tall {
  height: number;
  cell: number;
  /** The glass, in canvas units. */
  well: Rect;
  /** Draws the 4:3 well's coordinates onto the tall glass. */
  scale: number;
  dx: number;
  dy: number;
  /** Hold and next stand beside the glass, not above it (a short phone). */
  flank: boolean;
  hold: Rect;
  info: Rect;
  next: Rect;
  /** Flanked only: the lamps to the next level, under the hold. */
  lamps: Rect;
  hintY: number;
}

export function tallLayout(height: number): Tall {
  const room = (top: number): number =>
    Math.floor((height - top - HINT - CASE) / 20);
  const stacked = Math.min(MAX_CELL, room(STRIP));
  const flanked = Math.min(FLANK_CELL, room(BAR));
  // Beside the glass only where that buys a visibly larger glass.
  const flank = flanked >= stacked + 2;
  const cell = flank ? flanked : stacked;
  const top = flank ? BAR : STRIP;
  const spare = height - top - HINT - cell * 20;
  const well = {
    x: (WIDTH - cell * 10) / 2,
    y: top + Math.round(spare / 2),
    w: cell * 10,
    h: cell * 20,
  };
  const scale = cell / CELL;
  // The case and its lamps stand this far out from the glass.
  const band = Math.floor(well.x - 19 * scale) - 12;
  const right = WIDTH - 6 - band;
  return {
    height,
    cell,
    well,
    scale,
    dx: well.x - WELL.x * scale,
    dy: well.y - WELL.y * scale,
    flank,
    hold: flank
      ? { x: 6, y: well.y, w: band, h: 168 }
      : { x: 14, y: 14, w: 176, h: 200 },
    info: flank
      ? { x: 6, y: 8, w: WIDTH - 12, h: BAR - 16 }
      : { x: 202, y: 14, w: 396, h: 200 },
    next: flank
      ? { x: right, y: well.y, w: band, h: 522 }
      : { x: 610, y: 14, w: 176, h: 200 },
    lamps: { x: 6, y: well.y + 182, w: band, h: 340 },
    hintY: Math.min(height - 16, well.y + well.h + 62),
  };
}

/** A canvas point as the 4:3 well's coordinates. */
export const toWell = (
  tall: Tall | null,
  p: { x: number; y: number }
): { x: number; y: number } =>
  tall
    ? { x: (p.x - tall.dx) / tall.scale, y: (p.y - tall.dy) / tall.scale }
    : p;
