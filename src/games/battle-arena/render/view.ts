// World to screen. The floor is seen from high up: depth is foreshortened and
// height goes straight up the screen.

export const CX = 400;
export const CY = 338;
export const SQUASH = 0.66;
/** Fighters are drawn a little larger than their collision circle suggests. */
export const BODY = 1.32;
export const INK = '#2a1a30';
export const CREAM = '#fff4d8';

export const sx = (x: number): number => CX + x;
export const sy = (y: number): number => CY + y * SQUASH;
