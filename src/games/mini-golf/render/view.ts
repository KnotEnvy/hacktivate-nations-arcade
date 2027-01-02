// Where a hole is drawn. Holes are built, rolled and solved in their own
// 800x600 units. On a taller canvas (an upright phone) each one is turned a
// quarter turn, so a wide course stands up with the tee nearer the thumb, and
// drawn as large as the space allows. The picture turns; the course does not.

import { RAIL_R } from '../logic/physics';
import type { Hole, Vec } from '../logic/types';

export const VIEW_W = 800;
export const VIEW_H = 600;
/** The two rows of signs across the top of an upright phone. */
export const TALL_HUD = 172;
/** Past this the ball and rails look like furniture. */
export const MAX_SCALE = 1.85;
/** Felt and rail shadow kept inside the picture round a turned hole. */
const EDGE = RAIL_R + 14;

export interface GolfView {
  /** The canvas's height. */
  height: number;
  tall: boolean;
  /** Canvas units per course unit. */
  s: number;
  /** Canvas position of a course point. */
  at(x: number, y: number): Vec;
  /** Course position of a canvas point. */
  from(x: number, y: number): Vec;
  /** A course heading or velocity, as it runs on the screen. */
  dir(x: number, y: number): Vec;
  /** Puts a context into course units. Wrap it in save and restore. */
  enter(ctx: CanvasRenderingContext2D): void;
  /** Foot of the room the course may use: the thumb's deck starts here. */
  deck: number;
}

export const WIDE_VIEW: GolfView = {
  height: VIEW_H,
  tall: false,
  s: 1,
  at: (x, y) => ({ x, y }),
  from: (x, y) => ({ x, y }),
  dir: (x, y) => ({ x, y }),
  enter: () => {},
  deck: VIEW_H,
};

/**
 * The course offset that shows as (dx, dy) on the screen, whichever way the
 * hole is turned: shadows and highlights keep falling the same way.
 */
export const lean = (turned: boolean, dx: number, dy: number): [number, number] =>
  turned ? [-dy, dx] : [dx, dy];

/** Draws something that stands up (a flag, a gnome, a label) upright at (x, y). */
export function stand(
  ctx: CanvasRenderingContext2D,
  turned: boolean,
  x: number,
  y: number,
  draw: () => void
): void {
  if (!turned) return draw();
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(Math.PI / 2);
  ctx.translate(-x, -y);
  draw();
  ctx.restore();
}

export const deckHeight = (height: number): number =>
  Math.round(Math.max(150, Math.min(230, height * 0.135)));

const cache = new Map<string, GolfView>();

export function viewFor(hole: Hole, height: number): GolfView {
  if (height <= VIEW_H) return WIDE_VIEW;
  const key = `${hole.name}:${height}`;
  let view = cache.get(key);
  if (view) return view;

  const xs = hole.greens.flat().map(v => v.x);
  const ys = hole.greens.flat().map(v => v.y);
  const x0 = Math.min(...xs) - EDGE;
  const x1 = Math.max(...xs) + EDGE;
  const y0 = Math.min(...ys) - EDGE;
  const y1 = Math.max(...ys) + EDGE;

  const deck = height - deckHeight(height);
  const room = deck - TALL_HUD;
  // Turned, the course's depth runs across the screen and its width down it.
  const s = Math.min(VIEW_W / (y1 - y0), room / (x1 - x0), MAX_SCALE);
  const ox = (VIEW_W - (y1 - y0) * s) / 2;
  const oy = TALL_HUD + (room - (x1 - x0) * s) / 2;

  view = {
    height,
    tall: true,
    s,
    deck,
    at: (x, y) => ({ x: ox + (y - y0) * s, y: oy + (x1 - x) * s }),
    from: (x, y) => ({ x: x1 - (y - oy) / s, y: y0 + (x - ox) / s }),
    dir: (x, y) => ({ x: y * s, y: -x * s }),
    enter: ctx => {
      ctx.translate(ox, oy);
      ctx.scale(s, s);
      ctx.rotate(-Math.PI / 2);
      ctx.translate(-x1, -y0);
    },
  };
  // A window being dragged about asks for many heights; do not keep them all.
  if (cache.size > 60) cache.clear();
  cache.set(key, view);
  return view;
}
