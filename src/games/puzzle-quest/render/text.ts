// Running text in the platform faces.

import { monoFont, sansFont } from '@/games/shared/hud/canvasUi';
import { INK } from './theme';

type Ctx = CanvasRenderingContext2D;

export interface TextStyle {
  size?: number;
  weight?: number;
  color?: string;
  align?: CanvasTextAlign;
  mono?: boolean;
  maxWidth?: number;
}

const apply = (c: Ctx, style: TextStyle) => {
  const size = style.size ?? 14;
  c.font = style.mono
    ? monoFont(size, style.weight ?? 700)
    : sansFont(size, style.weight ?? 600);
  c.fillStyle = style.color ?? INK;
  c.textAlign = style.align ?? 'left';
  c.textBaseline = 'alphabetic';
};

export function text(c: Ctx, value: string, x: number, y: number, style: TextStyle = {}): void {
  apply(c, style);
  if (style.maxWidth) c.fillText(value, x, y, style.maxWidth);
  else c.fillText(value, x, y);
}

/** Breaks prose into lines no wider than `width`. */
export function lines(c: Ctx, value: string, width: number, style: TextStyle = {}): string[] {
  apply(c, style);
  const out: string[] = [];
  let line = '';
  for (const word of value.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && c.measureText(next).width > width) {
      out.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) out.push(line);
  return out;
}

/** Wrapped text; returns the baseline after the last line. */
export function paragraph(
  c: Ctx,
  value: string,
  x: number,
  y: number,
  width: number,
  style: TextStyle = {},
  leading = (style.size ?? 14) * 1.3
): number {
  let at = y;
  for (const line of lines(c, value, width, style)) {
    text(c, line, x, at, style);
    at += leading;
  }
  return at;
}
