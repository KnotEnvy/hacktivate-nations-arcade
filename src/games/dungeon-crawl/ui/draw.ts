// Shared screen chrome: one frame, one type scale, one button. The canvas is
// 800x600 and shows about 390 CSS px wide on an upright phone, so anything that
// must be read is set at 20px or more.

import { PALETTE } from '../data/constants';
import type { UiAction, UiHits } from './hits';

export const TYPE = { title: 32, heading: 26, body: 20, small: 16 } as const;

/**
 * A phone shows the 800px canvas at about half size, so the world is drawn
 * closer there. 1.25 keeps a 32px tile on whole pixels.
 */
export function worldZoom(canvas: HTMLCanvasElement, touch: boolean): number {
  const shown = canvas.clientWidth;
  return touch && shown > 0 && shown < 600 ? 1.25 : 1;
}

export function font(size: number, bold = false): string {
  return `${bold ? 'bold ' : ''}${size}px monospace`;
}

export function measure(ctx: CanvasRenderingContext2D, text: string, size: number): number {
  return ctx.measureText?.(text)?.width ?? text.length * size * 0.6;
}

export interface TextStyle {
  size?: number;
  color?: string;
  bold?: boolean;
  align?: CanvasTextAlign;
}

export function label(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  { size = TYPE.body, color = PALETTE.textWarm, bold = false, align = 'left' }: TextStyle = {},
): void {
  ctx.font = font(size, bold);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
}

/** Greedy word wrap at the current type size. */
export function wrap(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  size: number,
  bold = false,
  maxLines = Number.POSITIVE_INFINITY,
): string[] {
  ctx.font = font(size, bold);
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && measure(ctx, next, size) > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = `${kept[maxLines - 1]}…`;
  return kept;
}

/** Draws wrapped text and returns the baseline the next block can start on. */
export function paragraph(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  style: TextStyle & { maxLines?: number } = {},
): number {
  const size = style.size ?? TYPE.body;
  const lineHeight = Math.round(size * 1.3);
  let cursor = y;
  for (const line of wrap(ctx, text, maxWidth, size, style.bold, style.maxLines)) {
    label(ctx, line, x, cursor, style);
    cursor += lineHeight;
  }
  return cursor;
}

export function scrim(ctx: CanvasRenderingContext2D, alpha = 0.82): void {
  ctx.fillStyle = `rgba(5, 3, 8, ${alpha})`;
  ctx.fillRect(0, 0, 800, 600);
}

/** The iron-bound page every screen is written on. */
export function frame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  accent: string = PALETTE.hudBorder,
  fill = 'rgba(17, 12, 9, 0.97)',
): void {
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w, h);
  ctx.lineWidth = 2;
  ctx.strokeStyle = accent;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255, 201, 77, 0.16)';
  ctx.strokeRect(x + 5.5, y + 5.5, w - 11, h - 11);
  ctx.fillStyle = accent;
  for (const [cx, cy] of [
    [x, y],
    [x + w - 7, y],
    [x, y + h - 7],
    [x + w - 7, y + h - 7],
  ]) {
    ctx.fillRect(cx, cy, 7, 7);
  }
}

export function bar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  frac: number,
  color: string,
): void {
  ctx.fillStyle = '#241d38';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
  ctx.lineWidth = 1;
  ctx.strokeStyle = PALETTE.hudBorder;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

export function button(
  ctx: CanvasRenderingContext2D,
  hits: UiHits,
  x: number,
  y: number,
  w: number,
  h: number,
  text: string,
  action: UiAction,
  primary = false,
): void {
  ctx.fillStyle = primary ? '#4a2a0e' : '#221a13';
  ctx.fillRect(x, y, w, h);
  ctx.lineWidth = 2;
  ctx.strokeStyle = primary ? PALETTE.emberBright : '#6b5a46';
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  ctx.lineWidth = 1;
  label(ctx, text, x + w / 2, y + h / 2 + 7, {
    size: TYPE.body,
    bold: true,
    align: 'center',
    color: primary ? PALETTE.textWarm : PALETTE.textDim,
  });
  hits.add(x, y, w, h, action);
}
