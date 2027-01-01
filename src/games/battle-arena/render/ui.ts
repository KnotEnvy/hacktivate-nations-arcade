// The cabinet's own print style: ink slabs with offset shadows, cream type,
// teal for focus. Icons are drawn as paths.

import { blink, idleTime } from '@/games/shared/fx/comfort';
import { roundRectPath, sansFont } from '@/games/shared/hud/canvasUi';
import type { School } from '../content/boons';
import { TAU } from '../sim/math';
import { CREAM, INK } from './view';

export const TEAL = '#2fb5a6';
export const ROSE = '#e2649f';
export const RED = '#f4535f';
export const SHADE = '#4a2f52';
export const MUTED = '#d9c4d6';
/** A signature meter that is full. */
export const READY_TEAL = '#6ff0dc';

export function slab(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string = INK,
  focus = false,
  radius = 9
): void {
  if (focus) {
    roundRectPath(ctx, x - 4, y - 4, w + 8, h + 8, radius + 4);
    ctx.fillStyle = TEAL;
    ctx.fill();
  }
  roundRectPath(ctx, x + 4, y + 5, w, h, radius);
  ctx.fillStyle = 'rgba(30, 12, 36, 0.38)';
  ctx.fill();
  roundRectPath(ctx, x, y, w, h, radius);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();
}

export function text(
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  size: number,
  color: string = CREAM,
  align: CanvasTextAlign = 'center',
  weight = 700
): void {
  ctx.font = sansFont(size, weight);
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

/** Poster lettering: heavy, outlined, with a printed offset shadow. */
export function headline(
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  size: number,
  color: string = CREAM,
  shadow: string = TEAL
): void {
  ctx.font = sansFont(size, 900);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  const off = Math.max(2, size * 0.09);
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(4, size * 0.16);
  ctx.strokeText(value, x + off, y + off);
  ctx.fillStyle = shadow;
  ctx.fillText(value, x + off, y + off);
  ctx.strokeText(value, x, y);
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

/** Splits prose to fit a width; returns the lines drawn. */
export function paragraph(
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  width: number,
  size: number,
  color: string = CREAM,
  align: CanvasTextAlign = 'center'
): number {
  ctx.font = sansFont(size, 600);
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  const lines: string[] = [];
  let line = '';
  for (const word of value.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    // jsdom measures nothing, so fall back to an estimate.
    const wide = ctx.measureText(next).width || next.length * size * 0.52;
    if (wide > width && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * (size + 5)));
  return lines.length;
}

/**
 * Lettering shrunk only as far as it must be to fit, never under the 28 units
 * a small upright phone can still show. A wide cabinet can pass a lower floor.
 */
export const fit = (
  value: string,
  room: number,
  size: number,
  floor = 28
): number =>
  Math.max(floor, Math.min(size, Math.floor(room / (value.length * 0.57))));

/**
 * The halo round a meter that is ready. It breathes, and holds steady with
 * flashes or motion turned down. Draw it before the meter.
 */
export function readyGlow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  time: number
): void {
  const breath = 0.55 + 0.25 * Math.sin(idleTime(time) * 6);
  ctx.save();
  ctx.strokeStyle = TEAL;
  ctx.lineWidth = 4;
  for (const [reach, alpha] of [
    [6, 0.4],
    [3, 1],
  ] as const) {
    ctx.globalAlpha = alpha * blink(breath, 0.75);
    roundRectPath(
      ctx,
      x - reach,
      y - reach,
      w + reach * 2,
      h + reach * 2,
      h / 2 + reach
    );
    ctx.stroke();
  }
  ctx.restore();
}

export function meter(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  value: number,
  fill: string,
  back: string = SHADE
): void {
  roundRectPath(ctx, x - 2, y - 2, w + 4, h + 4, h / 2 + 2);
  ctx.fillStyle = INK;
  ctx.fill();
  roundRectPath(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = back;
  ctx.fill();
  const k = Math.max(0, Math.min(1, value));
  if (k <= 0) return;
  roundRectPath(ctx, x, y, Math.max(h, w * k), h, h / 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

export function schoolIcon(
  ctx: CanvasRenderingContext2D,
  school: School,
  x: number,
  y: number,
  r: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1.5, r * 0.16);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  if (school === 'ember') {
    ctx.moveTo(x, y - r);
    ctx.quadraticCurveTo(x + r * 1.1, y - r * 0.1, x + r * 0.55, y + r * 0.7);
    ctx.quadraticCurveTo(x, y + r * 1.15, x - r * 0.6, y + r * 0.7);
    ctx.quadraticCurveTo(x - r, y, x - r * 0.35, y - r * 0.25);
    ctx.quadraticCurveTo(x - r * 0.1, y, x, y - r);
  } else if (school === 'stone') {
    ctx.moveTo(x - r, y + r * 0.8);
    ctx.lineTo(x - r * 0.35, y - r * 0.5);
    ctx.lineTo(x, y);
    ctx.lineTo(x + r * 0.35, y - r * 0.85);
    ctx.lineTo(x + r, y + r * 0.8);
    ctx.closePath();
  } else if (school === 'wind') {
    for (let i = 0; i <= 26; i++) {
      const a = (i / 26) * TAU * 1.55;
      const d = r * (1 - i / 34);
      ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = r * 0.34;
    ctx.stroke();
    return;
  } else if (school === 'mirror') {
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r * 0.8, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r * 0.8, y);
    ctx.closePath();
  } else {
    ctx.ellipse(x, y - r * 0.3, r * 0.85, r * 0.45, 0, Math.PI, TAU);
    ctx.lineTo(x + r * 0.85, y + r * 0.45);
    ctx.ellipse(x, y + r * 0.45, r * 0.85, r * 0.45, 0, 0, Math.PI);
    ctx.closePath();
  }
  ctx.fill();
  ctx.stroke();
}

export function lockIcon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number
): void {
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.arc(x, y - 4, 7, Math.PI, 0);
  ctx.lineTo(x + 7, y + 2);
  ctx.moveTo(x - 7, y + 2);
  ctx.lineTo(x - 7, y - 4);
  ctx.stroke();
  ctx.fillStyle = CREAM;
  ctx.fillRect(x - 11, y, 22, 15);
  ctx.fillStyle = INK;
  ctx.fillRect(x - 1.8, y + 4, 3.6, 7);
}
