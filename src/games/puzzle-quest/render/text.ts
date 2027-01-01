// Running text in the platform faces.

import { monoFont, sansFont } from '@/games/shared/hud/canvasUi';
import { INK } from './theme';

type Ctx = CanvasRenderingContext2D;

/**
 * On an upright phone the 800 px picture is drawn 390 wide, so anything smaller
 * than this would be read at under 11 css px.
 */
export const MIN_TEXT = 23;

/** The upright pages are read down to 320 css px wide, so they set it larger. */
export const TALL_TEXT = 28;

let floor = MIN_TEXT;

/** The game sets this before each frame, to suit the page it is drawing. */
export const setTextFloor = (px: number): void => {
  floor = px;
};

const sizeOf = (style: TextStyle) => Math.max(style.size ?? floor, floor);

export interface TextStyle {
  size?: number;
  weight?: number;
  color?: string;
  align?: CanvasTextAlign;
  mono?: boolean;
  maxWidth?: number;
}

const apply = (c: Ctx, style: TextStyle) => {
  const size = sizeOf(style);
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
  leading = sizeOf(style) * 1.25
): number {
  let at = y;
  for (const line of lines(c, value, width, style)) {
    text(c, line, x, at, style);
    at += Math.max(leading, floor * 1.08);
  }
  return at;
}
