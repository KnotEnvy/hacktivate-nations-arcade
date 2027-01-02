// World to screen. The floor is seen from high up: depth is foreshortened and
// height goes straight up the screen.

export const CX = 400;

/** How the floor is projected, and the band of screen the HUD leaves clear. */
export interface View {
  /** The painted picture's height, which is also the canvas's. */
  height: number;
  /** Where the middle of the sand falls. */
  cy: number;
  /** Depth foreshortening: 1 would be straight down. */
  squash: number;
  top: number;
  bottom: number;
}

export const WIDE: View = {
  height: 600,
  cy: 338,
  squash: 0.66,
  top: 96,
  bottom: 556,
};

/**
 * On an upright phone the sand is seen from higher up, so it fills the tall
 * picture, and the readouts take bigger bands above and below. Only what is
 * drawn changes: the rules know nothing of it.
 */
export function viewFor(height: number): View {
  if (height <= 600) return WIDE;
  const short = height < 1100;
  const top = short ? 214 : 270;
  const bottom = height - (short ? 100 : 148);
  const squash = Math.max(0.72, Math.min(0.92, ((bottom - top) * 0.94) / 660));
  return {
    height,
    cy: Math.round((top + bottom) / 2 + 18),
    squash,
    top,
    bottom,
  };
}

// Live bindings, set from the canvas before each update and picture.
export let view: View = WIDE;
export let CY = WIDE.cy;
export let SQUASH = WIDE.squash;

export function setView(height: number): void {
  if (view.height === height) return;
  view = viewFor(height);
  CY = view.cy;
  SQUASH = view.squash;
}

export const upright = (): boolean => view.height > 600;

/** Fighters are drawn a little larger than their collision circle suggests. */
export const BODY = 1.32;
export const INK = '#2a1a30';
export const CREAM = '#fff4d8';

export const sx = (x: number): number => CX + x;
export const sy = (y: number): number => CY + y * SQUASH;
