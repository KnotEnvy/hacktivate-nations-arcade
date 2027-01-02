// Where the crossing is drawn. The pond is always worked out on the 800x600
// field. On a taller canvas (an upright phone) its rows are spread down the
// whole screen. Only the painters and the mouse's aim read this: every speed,
// reach and timing stays in field units.

import { HEIGHT, HUD_H } from '../content/layout';
import type { Ctx } from './draw';

export interface View {
  /** The canvas's height. */
  height: number;
  tall: boolean;
  /** Canvas units per field unit, down the screen. Across, always 1. */
  k: number;
  /** Size of the frog, pickups and other small things that keep their shape. */
  s: number;
  /** How much broader rafts and traffic are drawn. Their length is the rule's. */
  girth: number;
  /** Canvas y of a field y, and back. */
  y(fieldY: number): number;
  fieldY(canvasY: number): number;
}

/** The two-row sign across the top of an upright phone. */
export const TALL_HUD = 168;
/** Least left under the field, for the coves' tally and a thumb. */
export const DECK_MIN = 104;
/** Rows further apart than this leave the frog lost in empty road. */
export const MAX_ROW_STRETCH = 2.05;

export const WIDE_VIEW: View = {
  height: HEIGHT,
  tall: false,
  k: 1,
  s: 1,
  girth: 1,
  y: v => v,
  fieldY: v => v,
};

const cache = new Map<number, View>();

export function viewFor(height: number): View {
  if (height <= HEIGHT) return WIDE_VIEW;
  let view = cache.get(height);
  if (view) return view;
  const room = (height - TALL_HUD - DECK_MIN) / (HEIGHT - HUD_H);
  const k = Math.max(1, Math.min(MAX_ROW_STRETCH, room));
  view = {
    height,
    tall: true,
    k,
    s: 1 + (k - 1) * 0.3,
    girth: 1 + (k - 1) * 0.58,
    y: f => TALL_HUD + (f - HUD_H) * k,
    fieldY: c => HUD_H + (c - TALL_HUD) / k,
  };
  cache.set(height, view);
  return view;
}

/**
 * Runs `draw`, written in field units, with (x, y) moved to its place on the
 * screen and drawn sx by sy about it. The 4:3 picture is drawn untouched.
 */
export function placed(
  g: Ctx,
  view: View,
  x: number,
  y: number,
  sx: number,
  sy: number,
  draw: () => void
): void {
  if (!view.tall) return draw();
  g.save();
  g.translate(x, view.y(y));
  g.scale(sx, sy);
  g.translate(-x, -y);
  draw();
  g.restore();
}
