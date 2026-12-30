// Two shapes of the duel. The 4:3 one serves desktops and sideways phones. A
// phone held upright gets a tall one: the fighters and the beast's next move
// above, the window across the full width, and the spell cards between it and
// the thumb. The window keeps its 4:3 coordinates and is scaled onto the tall
// page, so the panes, the taps and the art stay one thing.

import { BOARD_PX, BOARD_X, BOARD_Y, CELL } from './boardView';

/** A pane on the tall page, in canvas units: as wide as 800 allows. */
export const TALL_CELL = 96;
/** The gilt round the tall window, in window units. */
export const TALL_GILT = 6;
const GAP = 6;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface TallDuel {
  height: number;
  /** A window point sits on the canvas at (dx, dy) + point * scale. */
  scale: number;
  dx: number;
  dy: number;
  hero: Rect;
  enemy: Rect;
  /** The beast's next move, and whatever the duel has to say. */
  strip: Rect;
  cards: Rect[];
}

export function tallDuel(height: number): TallDuel {
  const scale = TALL_CELL / CELL;
  const window = Math.round((BOARD_PX + TALL_GILT * 2) * scale);
  // A card is 44 css px on the shortest phone of each width, and grows after.
  const card = Math.min(150, Math.round(height < 1240 ? Math.min(110, 92 + (height - 1200) * 0.45) : 110 + (height - 1240) * 0.12));
  const strip = height < 1360 ? 66 : 104;
  const fighters = height - window - strip - card * 2 - GAP * 6;
  const top = GAP * 3 + fighters + strip;
  const below = top + window + GAP;
  return {
    height,
    scale,
    dx: (800 - window) / 2 - (BOARD_X - TALL_GILT) * scale,
    dy: top - (BOARD_Y - TALL_GILT) * scale,
    hero: { x: 3, y: GAP, w: 394, h: fighters },
    enemy: { x: 403, y: GAP, w: 394, h: fighters },
    strip: { x: 3, y: GAP * 2 + fighters, w: 794, h: strip },
    cards: [0, 1, 2, 3].map(i => ({ x: 3 + (i % 2) * 400, y: below + Math.floor(i / 2) * (card + GAP), w: 394, h: card })),
  };
}

/** A canvas point in the window's own coordinates. */
export const toWindow = (tall: TallDuel | null, p: Point): Point =>
  tall ? { x: (p.x - tall.dx) / tall.scale, y: (p.y - tall.dy) / tall.scale } : p;

/** A window point on the canvas. */
export const toCanvas = (tall: TallDuel | null, p: Point): Point =>
  tall ? { x: tall.dx + p.x * tall.scale, y: tall.dy + p.y * tall.scale } : p;

export const inside = (r: Rect, p: Point): boolean => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
