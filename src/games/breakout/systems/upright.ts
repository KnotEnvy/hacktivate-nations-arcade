// The upright phone. The court is the same 800x600 world as everywhere else
// (same wall, same ball, same flight time to the paddle); on a taller canvas
// it is only DRAWN taller, so the wall and the ball fill the screen, with a
// compact scorebug above it and room for a thumb under the paddle
// (TallHud.ts). Nothing in the rules knows the height or the stretch.

import { HUD_BAND, PADDLE_Y, VIEW_H } from '../constants';

/** The court in its own units: from under the band to the line a ball is lost at. */
export const COURT_H = VIEW_H - HUD_BAND;
/** The readouts' block: two rows. */
export const TALL_HUD_H = 176;
/** The tallest the court is ever drawn, as a multiple of its own height. */
export const MAX_STRETCH = 2.1;
/** Canvas units kept free under the paddle: 120 css px on a 320px phone. */
export const THUMB_ROOM = 300;

const GAP = 8;

export interface TallCourt {
  height: number;
  /** Canvas y where the court begins. */
  courtY: number;
  /** Canvas units drawn for one court unit, top to bottom. 1 or more. */
  stretch: number;
  /** Canvas y of a court y: `y * stretch + shift`. */
  shift: number;
  /** Canvas y where the thumb room begins (the line a ball is lost at). */
  thumbY: number;
  /** Canvas y of the top of the readouts' block. */
  hudY: number;
}

export const isTall = (height: number): boolean => height > VIEW_H;

let last: TallCourt | null = null;

export function tallCourt(height: number): TallCourt {
  if (last && last.height === height) return last;
  const courtY = TALL_HUD_H + GAP;
  // The thumb gets a fifth of a long screen, and never less than its floor.
  const room = Math.max(THUMB_ROOM, Math.round(height * 0.2));
  const fit = (height - courtY - room) / (PADDLE_Y - HUD_BAND);
  const stretch = Math.max(
    1,
    Math.min(MAX_STRETCH, Math.floor(fit * 1000) / 1000)
  );
  last = {
    height,
    courtY,
    stretch,
    shift: courtY - HUD_BAND * stretch,
    thumbY: courtY + Math.round(COURT_H * stretch),
    hudY: 0,
  };
  return last;
}

/** Where a court y is drawn on the tall canvas. */
export const courtToCanvas = (t: TallCourt, y: number): number =>
  y * t.stretch + t.shift;
