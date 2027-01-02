// A long lens behind the bowler: lane inches to canvas pixels. An upright phone
// moves the lens (larger, higher, horizon lower), never the lane.

const CZ = -667;
const F = 5625;

export interface Lens {
  /** Pixels per inch, over the wide lens. */
  zoom: number;
  /** Height of the camera over the boards: higher draws a longer lane. */
  rise: number;
  /** Screen y of the horizon. */
  horizon: number;
}

export const WIDE_LENS: Lens = { zoom: 1, rise: 62.8, horizon: 15.3 };

let lens: Lens = WIDE_LENS;

/** Set before every frame of update or drawing: projection reads it. */
export const setLens = (next: Lens): void => {
  lens = next;
};

export interface Point {
  x: number;
  y: number;
  /** Pixels per inch at this depth. */
  s: number;
}

export function project(x: number, y: number, z: number, through: Lens = lens): Point {
  const s = (F * through.zoom) / (z - CZ);
  return { x: 400 + x * s, y: through.horizon + (through.rise - y) * s, s };
}

/** The spot on the lane surface under a screen point. */
export function unproject(sx: number, sy: number): { x: number; z: number } {
  const s = Math.max(1 / lens.rise, (sy - lens.horizon) / lens.rise);
  return { x: (sx - 400) / s, z: (F * lens.zoom) / s + CZ };
}

/** The horizon that puts the boards at depth `z` on screen row `y`. */
export const horizonFor = (zoom: number, rise: number, z: number, y: number): number =>
  y - (rise * F * zoom) / (z - CZ);

export type Ctx = CanvasRenderingContext2D;

/** A flat shape on the lane: corners as [x, z] pairs, at height `y`. */
export function lanePath(ctx: Ctx, corners: ReadonlyArray<readonly [number, number]>, y = 0): void {
  ctx.beginPath();
  corners.forEach(([x, z], i) => {
    const p = project(x, y, z);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  });
  ctx.closePath();
}

export const strip = (ctx: Ctx, x0: number, x1: number, z0: number, z1: number, y = 0): void =>
  lanePath(ctx, [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], y);

export function makeLayer(width: number, height: number, scale = 2): { canvas: HTMLCanvasElement; ctx: Ctx } | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.setTransform?.(scale, 0, 0, scale, 0, 0);
  return { canvas, ctx };
}
