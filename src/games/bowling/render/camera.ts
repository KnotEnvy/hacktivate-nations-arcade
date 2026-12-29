// A long lens behind the bowler: lane inches to canvas pixels.

const CZ = -667;
const F = 5625;
const CY = 62.8;
const H0 = 15.3;

export interface Point {
  x: number;
  y: number;
  /** Pixels per inch at this depth. */
  s: number;
}

export function project(x: number, y: number, z: number): Point {
  const s = F / (z - CZ);
  return { x: 400 + x * s, y: H0 + (CY - y) * s, s };
}

/** The spot on the lane surface under a screen point. */
export function unproject(sx: number, sy: number): { x: number; z: number } {
  const depth = (F * CY) / Math.max(1, sy - H0);
  return { x: ((sx - 400) * depth) / F, z: depth + CZ };
}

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
