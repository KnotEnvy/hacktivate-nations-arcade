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

const spins = new WeakMap<Layer, Map<number, Layer | null>>();

/**
 * A layer turned to `angle`, painted once for each of `steps` headings and then
 * drawn like any other: one call in place of save, turn and restore.
 */
export function turned(
  layer: Layer | null,
  angle: number,
  steps = 120
): Layer | null {
  if (!layer) return null;
  const turn = Math.PI * 2;
  const step = ((Math.round((angle / turn) * steps) % steps) + steps) % steps;
  let made = spins.get(layer);
  if (!made) spins.set(layer, (made = new Map()));
  let frame = made.get(step);
  if (frame === undefined) {
    const at = (step / steps) * turn;
    const cos = Math.abs(Math.cos(at));
    const sin = Math.abs(Math.sin(at));
    const w = Math.ceil(layer.w * cos + layer.h * sin);
    const h = Math.ceil(layer.w * sin + layer.h * cos);
    frame = makeLayer(w, h, ctx => {
      ctx.translate(w / 2, h / 2);
      ctx.rotate(at);
      stamp(ctx, layer, 0, 0);
    });
    made.set(step, frame);
  }
  return frame;
}

/** Draws a layer centred on (x, y), `size` times its own. */
export function grown(
  ctx: CanvasRenderingContext2D,
  layer: Layer | null,
  x: number,
  y: number,
  size: number
): void {
  if (layer) stamp(ctx, layer, x, y, layer.w * size, layer.h * size);
}

/** Device pixels per canvas unit, so a cache lands on the screen 1:1. */
export function deviceScale(ctx: CanvasRenderingContext2D): number {
  const proto =
    typeof CanvasRenderingContext2D === 'undefined'
      ? null
      : CanvasRenderingContext2D.prototype;
  const m = proto?.getTransform?.call(ctx);
  if (!m) return 1;
  const scale = Math.hypot(m.a, m.b);
  return Math.min(2, Math.max(1, Math.round(scale * 4) / 4)) || 1;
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
