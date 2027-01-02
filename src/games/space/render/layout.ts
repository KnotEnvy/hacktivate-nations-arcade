// The upright cabinet. Nothing here is a rule: the battle is fought on the same
// 800x600 field everywhere, and this only says where it is drawn on a taller
// canvas. Across, the field is the canvas, as it always was. Down, positions
// are spread over a taller sky between two panels, so a craft or a bullet
// crosses it in exactly the same time. Sprites keep their own shape.

import { VIEW } from '../data/constants';

/** Most the field is spread: past this, a hit would show a visible gap. */
export const MAX_STRETCH = 1.5;
/** The readouts over the sky. */
const TOP_MIN = 104;
const TOP_MAX = 200;
/** Hull, bombs and guns under it, and room for a thumb. */
export const DECK_MIN = 92;

export interface Layout {
  /** The canvas's height. */
  h: number;
  tall: boolean;
  /** Canvas y of the field's top edge. */
  top: number;
  /** How tall the field is drawn. */
  fieldH: number;
  /** Drawn units per field unit, down the screen. */
  k: number;
}

export const WIDE: Layout = {
  h: VIEW.h,
  tall: false,
  top: 0,
  fieldH: VIEW.h,
  k: 1,
};

const cache = new Map<number, Layout>();

export function layoutFor(height: number): Layout {
  if (height <= VIEW.h) return WIDE;
  let layout = cache.get(height);
  if (layout) return layout;
  const fieldH = Math.max(
    VIEW.h,
    Math.min(VIEW.h * MAX_STRETCH, height - TOP_MIN - DECK_MIN)
  );
  const spare = height - fieldH;
  const top = Math.round(
    Math.max(TOP_MIN, Math.min(TOP_MAX, spare * 0.42, spare - DECK_MIN))
  );
  layout = { h: height, tall: true, top, fieldH, k: fieldH / VIEW.h };
  cache.set(height, layout);
  return layout;
}

/** The field point under a canvas point. */
export const toField = (
  layout: Layout,
  x: number,
  y: number
): { x: number; y: number } => ({ x, y: (y - layout.top) / layout.k });

/** The direction on screen of a heading given in the field. */
export const onScreen = (angle: number, k: number): number =>
  k === 1 ? angle : Math.atan2(Math.sin(angle) * k, Math.cos(angle));
