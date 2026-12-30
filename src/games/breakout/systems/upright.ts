// The upright phone. The court is the same 800x600 world as everywhere else
// (same wall, same ball, same flight time to the paddle); on a taller canvas
// it is only drawn lower, with large readouts above it and room for a thumb
// under the paddle (TallHud.ts). Nothing in the rules knows the height.

import { HUD_BAND, VIEW_H } from '../constants';

/** The court as drawn: from under the readouts to the line a ball is lost at. */
export const COURT_H = VIEW_H - HUD_BAND;
/** The readouts' block, and all the room they get on the shortest phone. */
export const TALL_HUD_H = 300;

export interface TallCourt {
  height: number;
  /** Canvas y where the court begins. */
  courtY: number;
  /** Add to a court y to get its place on the canvas. */
  dy: number;
  /** Canvas y where the thumb room begins. */
  thumbY: number;
  /** Canvas y of the top of the readouts' block. */
  hudY: number;
}

export const isTall = (height: number): boolean => height > VIEW_H;

export function tallCourt(height: number): TallCourt {
  // A third of any extra height goes above the court, the rest to the thumb.
  const spare = Math.max(0, height - 1200);
  const courtY = TALL_HUD_H + 10 + Math.floor(spare / 3);
  return {
    height,
    courtY,
    dy: courtY - HUD_BAND,
    thumbY: courtY + COURT_H,
    hudY: Math.floor((courtY - TALL_HUD_H) / 2),
  };
}
