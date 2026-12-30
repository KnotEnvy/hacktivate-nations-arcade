// The upright cabinet. The world is the same 800x600 window, set further down
// a taller sheet: more sky above it, more street below, and the job, next and
// hold cards across the foot. Nothing in the rules knows about it.

import * as C from '../core/constants';
import type { Rect } from './hud';

export interface Tall {
  /** Canvas height. */
  height: number;
  /** The world is drawn this far down. */
  dy: number;
  hold: Rect;
  job: Rect;
  next: Rect;
}

const CARD_H = 224;

export function tallLayout(height: number): Tall {
  const y = height - CARD_H - 12;
  return {
    height,
    dy: Math.round((height - C.HEIGHT) * 0.48),
    hold: { x: 10, y, w: 240, h: CARD_H },
    job: { x: 262, y, w: 276, h: CARD_H },
    next: { x: 550, y, w: 240, h: CARD_H },
  };
}

/** The part of the world the canvas shows, in world y. */
export interface View {
  top: number;
  bottom: number;
}

export const viewOf = (tall: Tall | null): View =>
  tall
    ? { top: -tall.dy, bottom: tall.height - tall.dy }
    : { top: 0, bottom: C.HEIGHT };
