// Where the monitor's picture goes on the canvas. Nothing here is a rule: the
// field is 800x600 and everything in it moves as it always did. The readouts
// have rows of their own over and under it, so no rock ever flies behind one.
// A 4:3 canvas draws the field a little smaller to make that room. An upright
// phone's canvas is taller than it is wide, so there the same field is stood on
// end (a quarter turn, drawn up to 4/3 larger). A canvas too short for that to
// gain anything keeps it level.
//
// Turning changes nothing for the controls: the ship is turned and thrust
// relative to its own nose.

import { VIEW } from '../data/constants';
import type { Rect } from '../ui/layout';

/** Canvas units the readouts must have, over and under a stood field. */
export const TALL_READOUTS = 190;
/** A stood field has to be this much larger than the level one to be worth it. */
const WORTH_TURNING = 1.1;
/** The readouts over the field take this share of the spare height, */
const TOP_SHARE = 0.6;
/** as long as this much is left under it for the gauge and three timers. */
const FOOT = 96;

export interface Layout {
  /** The canvas. */
  w: number;
  h: number;
  /** A canvas taller than the 4:3 picture. */
  tall: boolean;
  /** The field is drawn a quarter turn clockwise: its left edge is at the top. */
  turned: boolean;
  /** Canvas units per field unit. */
  scale: number;
  /** The field's rectangle on the canvas. */
  field: Rect;
  /** The rows for readouts above and below the field. */
  top: Rect;
  bottom: Rect;
}

/** The readout rows of the 4:3 picture. */
const BAND = { top: 40, bottom: 32 };
const inset = (VIEW.h - BAND.top - BAND.bottom) / VIEW.h;

const level: Layout = {
  w: VIEW.w,
  h: VIEW.h,
  tall: false,
  turned: false,
  scale: inset,
  field: {
    x: (VIEW.w - VIEW.w * inset) / 2,
    y: BAND.top,
    w: VIEW.w * inset,
    h: VIEW.h * inset,
  },
  top: { x: 0, y: 0, w: VIEW.w, h: BAND.top },
  bottom: { x: 0, y: VIEW.h - BAND.bottom, w: VIEW.w, h: BAND.bottom },
};

const cache = new Map<number, Layout>();

export function layoutFor(height: number): Layout {
  if (height <= VIEW.h) return level;
  let layout = cache.get(height);
  if (layout) return layout;
  const stood = Math.min(VIEW.w / VIEW.h, (height - TALL_READOUTS) / VIEW.w);
  const turned = stood >= WORTH_TURNING;
  const scale = turned ? stood : 1;
  const w = Math.round((turned ? VIEW.h : VIEW.w) * scale);
  const h = Math.round((turned ? VIEW.w : VIEW.h) * scale);
  const spare = height - h;
  const above = Math.min(Math.round(spare * TOP_SHARE), spare - FOOT);
  layout = {
    w: VIEW.w,
    h: height,
    tall: true,
    turned,
    scale,
    field: { x: Math.round((VIEW.w - w) / 2), y: above, w, h },
    top: { x: 0, y: 0, w: VIEW.w, h: above },
    bottom: { x: 0, y: above + h, w: VIEW.w, h: spare - above },
  };
  cache.set(height, layout);
  return layout;
}

/** The canvas position of a field point. */
export function toScreen(
  layout: Layout,
  x: number,
  y: number
): { x: number; y: number } {
  const { field, scale, turned } = layout;
  return turned
    ? { x: field.x + (VIEW.h - y) * scale, y: field.y + x * scale }
    : { x: field.x + x * scale, y: field.y + y * scale };
}

/** Puts the context in field units. */
export function enterField(
  ctx: CanvasRenderingContext2D,
  layout: Layout
): void {
  const { field, scale, turned } = layout;
  if (turned) {
    ctx.translate(field.x + VIEW.h * scale, field.y);
    ctx.rotate(Math.PI / 2);
  } else {
    ctx.translate(field.x, field.y);
  }
  ctx.scale(scale, scale);
}

/** What something with a right way up is turned by, inside a turned field. */
export const uprightAngle = (layout: Layout): number =>
  layout.turned ? -Math.PI / 2 : 0;

/** The field direction that points up the screen. */
export const screenUp = (layout: Layout): { x: number; y: number } =>
  layout.turned ? { x: -1, y: 0 } : { x: 0, y: -1 };
