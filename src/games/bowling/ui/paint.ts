// The 70s sign-writer's kit: chunky plates, racing stripes and stars.

import { displayFont, sansFont } from '@/games/shared/hud/canvasUi';
import type { Ctx } from '../render/camera';
import type { Button } from './buttons';

export const INK = '#fdf1d4';
export const INK_DIM = '#d5bb92';
export const WALNUT = '#2a140c';

export function text(
  ctx: Ctx,
  value: string,
  x: number,
  y: number,
  size: number,
  color = INK,
  align: CanvasTextAlign = 'center',
  maxWidth?: number
): void {
  ctx.font = sansFont(size, 700);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y, maxWidth);
  ctx.textBaseline = 'alphabetic';
}

export function heading(
  ctx: Ctx,
  value: string,
  x: number,
  y: number,
  size: number,
  color = INK,
  align: CanvasTextAlign = 'center',
  maxWidth?: number
): void {
  ctx.font = displayFont(size, 900);
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1a0a05';
  ctx.fillText(value, x + Math.max(2, size * 0.07), y + Math.max(2, size * 0.09), maxWidth);
  ctx.fillStyle = color;
  ctx.fillText(value, x, y, maxWidth);
  ctx.textBaseline = 'alphabetic';
}

export function plate(ctx: Ctx, x: number, y: number, w: number, h: number, fill = 'rgba(42,20,12,0.93)', edge = '#e8a93c', r = 12): void {
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.roundRect(x + 3, y + 5, w, h, r);
  ctx.fill();
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 2;
  ctx.stroke();
}

/** A push button; the focused one wears a cream ring. */
export function button(ctx: Ctx, b: Button, label: string, focused: boolean, size = 22, fill = '#b8361f'): void {
  plate(ctx, b.x, b.y, b.w, b.h, b.disabled ? '#3a2a22' : focused ? fill : '#6e2a18', focused ? INK : '#e8a93c', 12);
  if (focused) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(b.x - 3, b.y - 3, b.w + 6, b.h + 6, 14);
    ctx.stroke();
  }
  if (label) heading(ctx, label, b.x + b.w / 2, b.y + b.h / 2 + 1, size, b.disabled ? '#9c8a7a' : INK, 'center', b.w - 14);
}

export function star(ctx: Ctx, x: number, y: number, r: number, color: string, points = 5): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / points;
    const d = i % 2 ? r * 0.46 : r;
    if (i === 0) ctx.moveTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
    else ctx.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  ctx.closePath();
  ctx.fill();
}

/** A solid triangle pointing left (-1) or right (1). */
export function arrow(ctx: Ctx, x: number, y: number, dir: -1 | 1, size = 10, color = INK): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x + dir * size, y);
  ctx.lineTo(x - dir * size * 0.7, y - size);
  ctx.lineTo(x - dir * size * 0.7, y + size);
  ctx.closePath();
  ctx.fill();
}

export function stripes(ctx: Ctx, x: number, y: number, w: number, colors: readonly string[], band = 7): void {
  colors.forEach((c, i) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y + i * band, w, band);
  });
}

export function wrap(ctx: Ctx, value: string, x: number, y: number, width: number, size: number, color = INK, lineHeight = size * 1.3): number {
  ctx.font = sansFont(size, 700);
  const words = value.split(' ');
  let line = '';
  let at = y;
  const flush = () => {
    text(ctx, line, x, at, size, color, 'center');
    at += lineHeight;
  };
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (line && (ctx.measureText(next)?.width ?? 0) > width) {
      flush();
      ctx.font = sansFont(size, 700);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) flush();
  return at;
}
