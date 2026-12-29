// Offscreen caches. Painting happens once, at twice the logical size.

export interface Layer {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
}

/** Null where there is no 2d context to paint with. */
export function makeLayer(
  w: number,
  h: number,
  paint: (ctx: CanvasRenderingContext2D) => void,
  scale = 2
): Layer | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.save();
  ctx.scale(scale, scale);
  paint(ctx);
  ctx.restore();
  return { canvas, w, h };
}

/** Draws a layer centred on (x, y). */
export function stamp(
  ctx: CanvasRenderingContext2D,
  layer: Layer | null,
  x: number,
  y: number,
  w = layer?.w ?? 0,
  h = layer?.h ?? 0
): void {
  if (layer) ctx.drawImage(layer.canvas, x - w / 2, y - h / 2, w, h);
}

export type Point = [number, number];

export function poly(ctx: CanvasRenderingContext2D, points: Point[]): void {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

/** Mirrors the right-hand outline of a symmetrical hull. */
export function hull(half: Point[]): Point[] {
  const left = [...half].reverse().map(([x, y]): Point => [-x, y]);
  return [...half, ...left];
}

export function disc(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  fill: string | CanvasGradient
): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** A soft round dab of paint: the brush used for skies, smoke and glows. */
export function dab(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  rgb: string,
  alpha: number
): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb}, ${alpha})`);
  g.addColorStop(0.55, `rgba(${rgb}, ${alpha * 0.55})`);
  g.addColorStop(1, `rgba(${rgb}, 0)`);
  disc(ctx, x, y, r, g);
}
