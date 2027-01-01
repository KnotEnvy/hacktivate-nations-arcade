// Where everything is drawn. A wide canvas is the 800x600 picture it always
// was. An upright phone's canvas is taller: the console on top, the alley under
// it drawn larger and longer, and the controls in a deck at the foot. Only the
// camera changes, so no rule reads any of this.

import { HEAD_Z } from '../logic/oil';
import { horizonFor, project, WIDE_LENS, type Lens } from './camera';

/** Controls, or the rival's card, under the lane of an upright canvas. */
export const DECK = 384;
/** Lane showing under the foul line, above the deck. */
const APPROACH = 24;
/** The wall is not enlarged as much as the lane, so the lounges stay in view. */
const WALL = 1.2;
/** The far end of the lane. */
export const END = 767;
export const MASK_TOP = 104;
export const MASK_BOTTOM = 192;
/** Screen y of the far end in the wide picture. */
export const WIDE_END = project(0, 0, END, WIDE_LENS).y;

export interface View {
  tall: boolean;
  /** The canvas's height. */
  h: number;
  lens: Lens;
  /** Foot of the console. */
  board: number;
  /** Top of the control deck. */
  deck: number;
  /** The back wall's own scale, and the wide row that lands on `wallAt`. */
  wall: number;
  wallAt: number;
}

export const WIDE: View = {
  tall: false,
  h: 600,
  lens: WIDE_LENS,
  board: 108,
  deck: 600,
  wall: 1,
  wallAt: MASK_BOTTOM,
};

const cache = new Map<string, View>();

/** `rows` is the number of score cards on the console: two in the league. */
export function viewFor(height: number, rows: 1 | 2 = 1): View {
  if (height <= 600) return WIDE;
  const key = `${height}:${rows}`;
  let view = cache.get(key);
  if (view) return view;
  const board = rows === 2 ? 198 : 166;
  const deck = height - DECK;
  const room = deck - board - APPROACH - (MASK_BOTTOM - MASK_TOP) * WALL;
  // Pit height and lane length in the wide picture.
  const pit = WIDE_END - MASK_BOTTOM;
  const lane = project(0, 0, 0, WIDE_LENS).y - WIDE_END;
  const zoom = Math.max(1.15, Math.min(1.75, room / (pit + lane)));
  const stretch = Math.max(1, Math.min(1.6, (room - pit * zoom) / (lane * zoom)));
  const rise = WIDE_LENS.rise * stretch;
  const foul = deck - APPROACH;
  const lens = { zoom, rise, horizon: horizonFor(zoom, rise, 0, foul) };
  const end = project(0, 0, END, lens).y;
  view = { tall: true, h: height, lens, board, deck, wall: WALL, wallAt: end - pit * zoom };
  cache.set(key, view);
  return view;
}

/** Puts the context in wide-picture units for the wall behind the lane. */
export function enterWall(ctx: CanvasRenderingContext2D, view: View): void {
  if (!view.tall) return;
  ctx.translate(400, view.wallAt);
  ctx.scale(view.wall, view.wall);
  ctx.translate(-400, -MASK_BOTTOM);
}

/** The screen row of the head pin's spot, under the lens now set. */
export const deckRow = (): number => project(0, 0, HEAD_Z).y;
