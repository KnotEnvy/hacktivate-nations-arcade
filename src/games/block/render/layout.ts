// Two shapes of cabinet. The 4:3 one serves desktops and sideways phones. A
// phone held upright gets a tall one: the shell makes the canvas taller, and
// this stacks the panels above the glass, which is more than twice as large
// under the finger.

import type { Rect } from './screens';
import { CELL, WELL } from './theme';

export const WIDTH = 800;
export const HEIGHT = 600;
/** Sprite detail for the tall cabinet, whose glass is drawn over 2x larger. */
export const TALL_SPRITES = 3;

const STRIP = 228;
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
  hold: Rect;
  info: Rect;
  next: Rect;
  hintY: number;
}

export function tallLayout(height: number): Tall {
  const cell = Math.min(
    MAX_CELL,
    Math.floor((height - STRIP - HINT - CASE) / 20)
  );
  const spare = height - STRIP - HINT - cell * 20;
  const well = {
    x: (WIDTH - cell * 10) / 2,
    y: STRIP + Math.round(spare / 2),
    w: cell * 10,
    h: cell * 20,
  };
  const scale = cell / CELL;
  return {
    height,
    cell,
    well,
    scale,
    dx: well.x - WELL.x * scale,
    dy: well.y - WELL.y * scale,
    hold: { x: 14, y: 14, w: 176, h: 200 },
    info: { x: 202, y: 14, w: 396, h: 200 },
    next: { x: 610, y: 14, w: 176, h: 200 },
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
