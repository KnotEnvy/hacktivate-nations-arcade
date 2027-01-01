// Brushes the five places share: skies, stars, lamplight, brick and board.

import { createRng } from '@/games/shared/fx/juice';
import { makeLayer, type Ctx, type Layer } from '../kit';

export interface Place {
  /** Everything that never moves, painted once into a cached layer. */
  paint(ctx: Ctx): void;
  /** What moves. `t` holds still when the player has asked for less motion. */
  live(ctx: Ctx, t: number): void;
  /** A painted flat that runs along a far rail, in front of its trolleys. */
  flat(ctx: Ctx, y: number, depth: number, t: number): void;
  crowd: CrowdLook;
}

/** The coats of the people standing in front of a place, and their rim light. */
export interface CrowdLook {
  back: string;
  front: string;
  rim: string;
}

export function fill(
  ctx: Ctx,
  color: string | CanvasGradient,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

export function poly(
  ctx: Ctx,
  color: string | CanvasGradient,
  points: ReadonlyArray<readonly [number, number]>
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
  ctx.fill();
}

export function dot(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  color: string | CanvasGradient
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

export function line(
  ctx: Ctx,
  color: string,
  width: number,
  points: ReadonlyArray<readonly [number, number]>
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.stroke();
}

export function ramp(
  ctx: Ctx,
  y0: number,
  y1: number,
  stops: readonly string[]
): CanvasGradient {
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  stops.forEach((c, i) => g.addColorStop(i / Math.max(1, stops.length - 1), c));
  return g;
}

export function stars(
  ctx: Ctx,
  seed: number,
  count: number,
  x0: number,
  x1: number,
  y0: number,
  y1: number,
  alpha: number
): void {
  const rng = createRng(seed);
  for (let i = 0; i < count; i++) {
    const x = x0 + rng() * (x1 - x0);
    const y = y0 + rng() * (y1 - y0);
    const size = 0.7 + rng() * 1.5;
    fill(
      ctx,
      `rgba(255, 246, 225, ${alpha * (0.4 + rng() * 0.6)})`,
      x,
      y,
      size,
      size
    );
  }
}

const glows = new Map<string, Layer>();

/** A soft pool of light, cached per colour. `rgb` is "r, g, b". */
export function glow(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  rgb: string,
  alpha = 1
): void {
  let layer = glows.get(rgb);
  if (!layer) {
    layer = makeLayer(64, 64, c => {
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, `rgba(${rgb}, 0.85)`);
      g.addColorStop(0.4, `rgba(${rgb}, 0.25)`);
      g.addColorStop(1, `rgba(${rgb}, 0)`);
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
    });
    glows.set(rgb, layer);
  }
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.drawImage(layer.canvas, x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = 1;
}

/** Courses of brick or stone with a little variety in each block. */
export function masonry(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  bw: number,
  bh: number,
  colors: readonly string[],
  mortar: string,
  seed: number
): void {
  const rng = createRng(seed);
  fill(ctx, mortar, x, y, w, h);
  let row = 0;
  for (let by = y; by < y + h; by += bh, row++) {
    for (let bx = x - (row % 2 ? bw / 2 : 0); bx < x + w; bx += bw) {
      const left = Math.max(x, bx + 1);
      const right = Math.min(x + w, bx + bw - 1);
      if (right <= left) continue;
      fill(
        ctx,
        colors[Math.floor(rng() * colors.length)],
        left,
        by + 1,
        right - left,
        Math.min(bh - 2, y + h - by - 1)
      );
      fill(ctx, 'rgba(255, 230, 200, 0.05)', left, by + 1, right - left, 2);
    }
  }
}

/** Upright boards with dark joints and the odd knot. */
export function boards(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  each: number,
  colors: readonly string[],
  seed: number
): void {
  const rng = createRng(seed);
  for (let bx = x; bx < x + w; bx += each) {
    const width = Math.min(each, x + w - bx);
    fill(ctx, colors[Math.floor(rng() * colors.length)], bx, y, width, h);
    fill(ctx, 'rgba(10, 4, 8, 0.45)', bx, y, 2, h);
    fill(ctx, 'rgba(255, 230, 190, 0.07)', bx + 2, y, 1.5, h);
    if (rng() < 0.6) {
      ctx.fillStyle = 'rgba(14, 6, 8, 0.4)';
      ctx.beginPath();
      ctx.ellipse(bx + width / 2, y + rng() * h, 3, 6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** A sagging wire of small lamps. Returns where the lamps hang. */
export function lampString(
  ctx: Ctx,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  sag: number,
  count: number
): Array<[number, number]> {
  ctx.strokeStyle = 'rgba(16, 6, 18, 0.85)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + sag * 2, x1, y1);
  ctx.stroke();
  const at: Array<[number, number]> = [];
  for (let i = 1; i < count; i++) {
    const k = i / count;
    at.push([x0 + (x1 - x0) * k, y0 + (y1 - y0) * k + 4 * sag * k * (1 - k)]);
  }
  return at;
}

export function lamps(
  ctx: Ctx,
  at: ReadonlyArray<readonly [number, number]>,
  t: number,
  rgb = '255, 200, 120'
): void {
  at.forEach(([x, y], i) => {
    const flicker = 0.75 + Math.sin(t * 3 + i * 1.7) * 0.25;
    glow(ctx, x, y + 4, 11, rgb, flicker);
    fill(ctx, '#ffe2a0', x - 2, y + 2, 4, 5);
    fill(ctx, '#2a1420', x - 2, y, 4, 2);
  });
}
