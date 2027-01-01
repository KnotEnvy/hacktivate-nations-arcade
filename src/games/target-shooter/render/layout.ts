// Where the booth sits on the canvas. On a desktop it is the canvas itself; on an
// upright phone the booth is drawn a little larger, part-way down a tall canvas,
// with sky above it for the plaques and counter below it for the thumbs. Aim,
// targets and shots stay in the booth's own 800 x 600 either way: only this
// view changes, and touches are read back through the same numbers.

import type { Vec } from '../core/types';

export interface Stage {
  /** Canvas height in units; the width is always 800. */
  height: number;
  tall: boolean;
  /** Booth units to canvas units: canvas = booth * s + (ox, oy). */
  s: number;
  ox: number;
  oy: number;
}

/**
 * The drapes and prizes at the sides give way for a larger booth; the rails run
 * from 56 to 744 and stay wholly in view.
 */
const TALL_SCALE = 1.12;
/** Where the booth's roof sits on the shortest tall canvas. */
const TOP = 266;
const SHORTEST = 1200;

const WIDE: Stage = { height: 600, tall: false, s: 1, ox: 0, oy: 0 };

export function stageFor(height: number): Stage {
  if (height <= 600) return WIDE;
  const spare = Math.max(0, height - SHORTEST);
  return {
    height,
    tall: true,
    s: TALL_SCALE,
    ox: 400 - 400 * TALL_SCALE,
    // Spare height is shared: a little over half above, the rest for thumbs.
    oy: TOP + Math.round(spare * 0.56),
  };
}

/** A canvas position, as the booth sees it. */
export const toBooth = (stage: Stage, x: number, y: number): Vec => ({
  x: (x - stage.ox) / stage.s,
  y: (y - stage.oy) / stage.s,
});

/** Where the booth's own counter rail lands on the canvas. */
export const counterY = (stage: Stage): number => stage.oy + 486 * stage.s;

/** The two thumb buttons: in the booth's corners, or big in the canvas's. */
export interface Button {
  x: number;
  y: number;
  r: number;
}

export const RELOAD_BUTTON: Button = { x: 72, y: 542, r: 46 };
export const BREATH_BUTTON: Button = { x: 728, y: 542, r: 46 };

export function thumbButtons(stage: Stage): { load: Button; hold: Button } {
  if (!stage.tall) return { load: RELOAD_BUTTON, hold: BREATH_BUTTON };
  const y = stage.height - 118;
  return { load: { x: 116, y, r: 84 }, hold: { x: 684, y, r: 84 } };
}
