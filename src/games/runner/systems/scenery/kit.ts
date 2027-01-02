// Shared tools for painting a stage's scenery strips.
//
// A strip is painted once and then scrolled, and its two ends meet. So every
// height is built from whole-number harmonics of the strip's width, every
// choice comes from a fixed hash, and anything that reaches over an end is
// painted at both ends.

import type { ThemePalette } from '../EnvironmentSystem';

export type Ctx = CanvasRenderingContext2D;
export type Harmonics = readonly (readonly [number, number, number])[];

/** One stage's backdrop, far to near. Each is painted standing on y = h. */
export interface Scenery {
  far(ctx: Ctx, p: ThemePalette, w: number, h: number): void;
  mid(ctx: Ctx, p: ThemePalette, w: number, h: number): void;
  near(ctx: Ctx, p: ThemePalette, w: number, h: number): void;
  /** What passes in front of the runner's feet. */
  front(ctx: Ctx, p: ThemePalette, w: number, h: number): void;
  /**
   * The road and the earth under it. The ground line is at y = 24: the lit top
   * of the road runs from y = 13 to its lip at y = 38, and the cut face falls
   * from there.
   */
  earth(ctx: Ctx, p: ThemePalette, w: number, h: number): void;
  /**
   * What stands still at the horizon, painted every frame over the sky: a sea,
   * a ceiling of leaves. `w` is the picture's width, `ground` the ground line
   * and `time` a clock that holds still with Reduce motion on.
   */
  horizon?(ctx: Ctx, p: ThemePalette, w: number, ground: number, time: number): void;
  /** What flies or hangs in the sky, painted over the clouds. */
  air?(ctx: Ctx, p: ThemePalette, w: number, h: number): void;
  /** The colour under the earth strip, where a deep canvas shows it. */
  bedrock?(p: ThemePalette): string;
}

/** Stable hash to [0, 1). */
export const hash = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** A height that is the same at both ends of the strip. */
export const ridge = (t: number, harmonics: Harmonics): number => {
  let total = 0;
  for (const [freq, amp, phase] of harmonics) {
    total += Math.sin(t * Math.PI * 2 * freq + phase) * amp;
  }
  return total;
};

/** Fills from a rolling line down to the strip's foot. */
export function fillRidge(
  ctx: Ctx,
  w: number,
  h: number,
  base: number,
  harmonics: Harmonics,
  color: string | CanvasGradient,
  step = 6
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w + step; x += step) {
    ctx.lineTo(x, h - base - ridge(x / w, harmonics));
  }
  ctx.lineTo(w + step, h);
  ctx.closePath();
  ctx.fill();
}

/** The same line as a path, for clipping what lies on the hill. */
export function ridgePath(
  ctx: Ctx,
  w: number,
  h: number,
  base: number,
  harmonics: Harmonics,
  step = 6
): void {
  ctx.beginPath();
  ctx.moveTo(0, h);
  for (let x = 0; x <= w + step; x += step) {
    ctx.lineTo(x, h - base - ridge(x / w, harmonics));
  }
  ctx.lineTo(w + step, h);
  ctx.closePath();
}

/** A jagged line: straight runs between hashed points, for rock. */
export function fillCrags(
  ctx: Ctx,
  w: number,
  h: number,
  base: number,
  harmonics: Harmonics,
  color: string | CanvasGradient,
  seed: number,
  step = 26,
  rough = 0.38
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, h);
  const count = Math.round(w / step);
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const jitter = (hash((i % count) + seed) - 0.5) * base * rough;
    ctx.lineTo(t * w, h - base - ridge(t, harmonics) - jitter);
  }
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
}

/**
 * Paints something at x, and again at the other end of the strip when it
 * reaches over an edge, so the strip's ends meet.
 */
export function placed(
  ctx: Ctx,
  w: number,
  x: number,
  reach: number,
  paint: (x: number) => void
): void {
  paint(x);
  if (x + reach > w) paint(x - w);
  if (x - reach < 0) paint(x + w);
}

const channels = (hex: string): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};

/** Toward white (amount > 0) or black (amount < 0). */
export function shade(hex: string, amount: number): string {
  const [r, g, b] = channels(hex);
  const to = amount > 0 ? 255 : 0;
  const t = Math.abs(amount);
  const m = (c: number) => Math.round(c + (to - c) * t);
  return `rgb(${m(r)}, ${m(g)}, ${m(b)})`;
}

/** A blend of two hex colours. */
export function mix(a: string, b: string, t: number): string {
  const [r1, g1, b1] = channels(a);
  const [r2, g2, b2] = channels(b);
  const m = (x: number, y: number) => Math.round(x + (y - x) * t);
  return `rgb(${m(r1, r2)}, ${m(g1, g2)}, ${m(b1, b2)})`;
}

export function alpha(color: string, a: number): string {
  if (color.startsWith('rgba')) return color.replace(/[\d.]+\)$/, `${a})`);
  if (color.startsWith('rgb(')) return `rgba(${color.slice(4, -1)}, ${a})`;
  if (!color.startsWith('#')) return color;
  const [r, g, b] = channels(color);
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

export function disc(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

export function oval(
  ctx: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  turn = 0
): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, turn, 0, Math.PI * 2);
  ctx.fill();
}

/** A filled polygon from a flat list of x, y. */
export function poly(ctx: Ctx, points: readonly number[]): void {
  ctx.beginPath();
  ctx.moveTo(points[0], points[1]);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
  ctx.closePath();
  ctx.fill();
}

export function rounded(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const k = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + k, y);
  ctx.lineTo(x + w - k, y);
  ctx.arcTo(x + w, y, x + w, y + k, k);
  ctx.lineTo(x + w, y + h - k);
  ctx.arcTo(x + w, y + h, x + w - k, y + h, k);
  ctx.lineTo(x + k, y + h);
  ctx.arcTo(x, y + h, x, y + h - k, k);
  ctx.lineTo(x, y + k);
  ctx.arcTo(x, y, x + k, y, k);
  ctx.closePath();
  ctx.fill();
}

/** A soft round light. */
export function glow(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  color: string,
  strength = 0.5
): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, alpha(color, strength));
  g.addColorStop(1, alpha(color, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** Haze laid over a strip's foot, so what stands in front of it reads. */
export function mist(
  ctx: Ctx,
  w: number,
  h: number,
  from: number,
  color: string,
  strength: number
): void {
  const g = ctx.createLinearGradient(0, h - from, 0, h);
  g.addColorStop(0, alpha(color, 0));
  g.addColorStop(1, alpha(color, strength));
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = g;
  ctx.fillRect(0, h - from, w, from);
  ctx.restore();
}
