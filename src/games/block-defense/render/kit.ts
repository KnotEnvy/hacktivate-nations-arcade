// Palette, layout, cached layers, type and shared shapes. Warm painted wood
// over a cool blueprint; chalk-white pencil for everything drawn on paper.

import {
  displayFont,
  monoFont,
  roundRectPath,
  sansFont,
} from '@/games/shared/hud/canvasUi';
import { COLS, ROWS, type Paint } from '../sim/types';

export const CELL = 44;
export const BOARD = { x: 10, y: 58, w: COLS * CELL, h: ROWS * CELL };
export const SIDE = { x: 634, y: 56, w: 160, h: 490 };
export const TOP_H = 50;
export const FOOT = { y: 548, h: 52 };

export const cellX = (col: number): number => BOARD.x + col * CELL;
export const cellY = (row: number): number => BOARD.y + row * CELL;
/** Board position of a point given in cells. */
export const px = (x: number): number => BOARD.x + x * CELL;
export const py = (y: number): number => BOARD.y + y * CELL;

export const C = {
  paper: '#1c4a7e',
  paperDeep: '#153a66',
  paperLight: '#24598f',
  pencil: '#dbe9ff',
  pencilDim: '#8fb3dd',
  line: 'rgba(196, 222, 255, 0.17)',
  lineStrong: 'rgba(196, 222, 255, 0.34)',
  desk: '#4a2f1e',
  deskDark: '#2e1c11',
  wood: '#c99a62',
  woodLight: '#e3bd86',
  woodDark: '#8a5f37',
  panel: '#3a2517',
  panelEdge: '#8d6240',
  cream: '#f8ecd2',
  creamDim: '#cbb791',
  ink: '#2a1b10',
  brass: '#f0b429',
  brassDark: '#a87516',
  bad: '#ff6a5c',
  /** A price that cannot be met yet: warm, and still easy to read. */
  short: '#ffb3a8',
  good: '#8fe59a',
  tin: '#b9c4cc',
  tinDark: '#66747f',
  iron: '#4a525c',
} as const;

export const PAINT_FACE: Record<
  Paint,
  { top: string; light: string; side: string }
> = {
  coral: { top: '#dd6a50', light: '#f08d72', side: '#9c3f2e' },
  moss: { top: '#6b9f45', light: '#8dbf62', side: '#446a2a' },
  plum: { top: '#9566a8', light: '#b487c6', side: '#634075' },
  pine: { top: '#d2a56b', light: '#e8c590', side: '#95683c' },
};

export const font = {
  display: displayFont,
  sans: sansFont,
  mono: monoFont,
};

export const round = roundRectPath;

export interface Layer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
}

const SCALE = 2;

export function makeLayer(w: number, h: number): Layer {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * SCALE);
  canvas.height = Math.ceil(h * SCALE);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  return { canvas, ctx, w, h };
}

export function blit(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  x: number,
  y: number,
  w = layer.w,
  h = layer.h
): void {
  ctx.drawImage(layer.canvas, x, y, w, h);
}

/** Sprites drawn once, centred, and reused. */
export class SpriteCache {
  private readonly items = new Map<string, Layer>();

  get(
    key: string,
    size: number,
    paint: (ctx: CanvasRenderingContext2D, r: number) => void
  ): Layer {
    let layer = this.items.get(key);
    if (!layer) {
      layer = makeLayer(size, size);
      layer.ctx.translate(size / 2, size / 2);
      paint(layer.ctx, size / 2);
      this.items.set(key, layer);
    }
    return layer;
  }

  clear(): void {
    this.items.clear();
  }
}

export function stamp(
  ctx: CanvasRenderingContext2D,
  layer: Layer,
  x: number,
  y: number
): void {
  ctx.drawImage(
    layer.canvas,
    x - layer.w / 2,
    y - layer.h / 2,
    layer.w,
    layer.h
  );
}

export function disc(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  fill: string
): void {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

export function ring(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  stroke: string,
  width = 1
): void {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}

export function box(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string
): void {
  ctx.fillStyle = fill;
  roundRectPath(ctx, x, y, w, h, r);
  ctx.fill();
}

export function frame(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  stroke: string,
  width = 1
): void {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  roundRectPath(ctx, x, y, w, h, r);
  ctx.stroke();
}

export interface TextStyle {
  size?: number;
  weight?: number;
  color?: string;
  align?: CanvasTextAlign;
  face?: 'sans' | 'display' | 'mono';
  /** Shrink to fit this width. */
  max?: number;
  /** A dark offset under the letters, for text over busy art. */
  shadow?: boolean;
}

/** Text centred vertically on y. */
export function text(
  ctx: CanvasRenderingContext2D,
  value: string,
  x: number,
  y: number,
  style: TextStyle = {}
): number {
  const {
    size = 18,
    weight = 700,
    color = C.cream,
    align = 'left',
    face = 'sans',
    max,
    shadow,
  } = style;
  let s = size;
  ctx.font = font[face](s, weight);
  let width = ctx.measureText(value).width;
  if (max && width > max) {
    // Never below 13: the floor for anything meant to be read.
    s = Math.max(13, Math.floor((size * max) / width));
    ctx.font = font[face](s, weight);
    width = ctx.measureText(value).width;
  }
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (shadow) {
    ctx.fillStyle = 'rgba(10, 18, 34, 0.75)';
    ctx.fillText(value, x + 1, y + 2);
  }
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
  return width;
}

/** Greedy word wrap. */
export function wrap(
  ctx: CanvasRenderingContext2D,
  value: string,
  maxWidth: number,
  size: number,
  weight = 600
): string[] {
  ctx.font = font.sans(size, weight);
  const lines: string[] = [];
  let line = '';
  for (const word of value.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function star(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  fill: string,
  stroke?: string
): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.45 : r;
    const sx = x + Math.cos(a) * rr;
    const sy = y + Math.sin(a) * rr;
    if (i) ctx.lineTo(sx, sy);
    else ctx.moveTo(sx, sy);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

/** A toothed wheel, the currency and the workshop's motif. */
export function cog(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  turn = 0,
  fill: string = C.brass,
  hub: string = C.brassDark
): void {
  const teeth = 8;
  ctx.beginPath();
  for (let i = 0; i < teeth * 4; i++) {
    const a = turn + (i * Math.PI) / (teeth * 2);
    const rr = i % 4 < 2 ? r : r * 0.74;
    const gx = x + Math.cos(a) * rr;
    const gy = y + Math.sin(a) * rr;
    if (i) ctx.lineTo(gx, gy);
    else ctx.moveTo(gx, gy);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  disc(ctx, x, y, r * 0.32, hub);
}

export type IconName =
  | 'undo'
  | 'turn'
  | 'march'
  | 'hold'
  | 'play'
  | 'cross'
  | 'tick'
  | 'heart'
  | 'hammer'
  | 'dice'
  | 'lock'
  | 'help'
  | 'sell'
  | 'up';

/** Small pictures drawn as paths, so no system font is ever needed. */
export function icon(
  ctx: CanvasRenderingContext2D,
  name: IconName,
  x: number,
  y: number,
  r: number,
  color: string = C.cream
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2, r * 0.22);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  const poly = (pts: number[], close = true) => {
    ctx.moveTo(pts[0] * r, pts[1] * r);
    for (let i = 2; i < pts.length; i += 2) {
      ctx.lineTo(pts[i] * r, pts[i + 1] * r);
    }
    if (close) ctx.closePath();
  };
  switch (name) {
    case 'play':
      poly([-0.5, -0.8, 0.8, 0, -0.5, 0.8]);
      ctx.fill();
      break;
    case 'march':
      poly([-0.8, -0.7, 0.05, 0, -0.8, 0.7]);
      poly([0.05, -0.7, 0.9, 0, 0.05, 0.7]);
      ctx.fill();
      break;
    case 'hold':
      ctx.fillRect(-0.6 * r, -0.75 * r, 0.4 * r, 1.5 * r);
      ctx.fillRect(0.2 * r, -0.75 * r, 0.4 * r, 1.5 * r);
      break;
    case 'undo':
      ctx.arc(0.1 * r, 0.1 * r, 0.62 * r, -Math.PI * 0.85, Math.PI * 0.7);
      ctx.stroke();
      ctx.beginPath();
      poly([-0.95, -0.42, -0.2, -0.3, -0.62, 0.34]);
      ctx.fill();
      break;
    case 'turn':
      ctx.arc(0, 0, 0.65 * r, -Math.PI * 0.2, Math.PI * 1.45);
      ctx.stroke();
      ctx.beginPath();
      poly([0.95, -0.55, 0.95, 0.2, 0.25, -0.18]);
      ctx.fill();
      break;
    case 'cross':
      poly([-0.6, -0.6, 0.6, 0.6], false);
      poly([0.6, -0.6, -0.6, 0.6], false);
      ctx.stroke();
      break;
    case 'tick':
      poly([-0.7, 0.05, -0.2, 0.55, 0.75, -0.55], false);
      ctx.stroke();
      break;
    case 'up':
      poly([0, -0.85, 0.75, 0, 0.3, 0, 0.3, 0.8, -0.3, 0.8, -0.3, 0, -0.75, 0]);
      ctx.fill();
      break;
    case 'heart':
      ctx.moveTo(0, 0.8 * r);
      ctx.bezierCurveTo(-1.3 * r, -0.1 * r, -0.6 * r, -1.1 * r, 0, -0.4 * r);
      ctx.bezierCurveTo(0.6 * r, -1.1 * r, 1.3 * r, -0.1 * r, 0, 0.8 * r);
      ctx.fill();
      break;
    case 'hammer':
      poly([-0.7, 0.75, 0.15, -0.1], false);
      ctx.stroke();
      ctx.beginPath();
      poly([-0.1, -0.75, 0.3, -0.95, 0.95, -0.3, 0.75, 0.1]);
      ctx.fill();
      break;
    case 'dice':
      round(ctx, -0.75 * r, -0.75 * r, 1.5 * r, 1.5 * r, 0.3 * r);
      ctx.stroke();
      disc(ctx, -0.32 * r, -0.32 * r, 0.14 * r, color);
      disc(ctx, 0.32 * r, 0.32 * r, 0.14 * r, color);
      disc(ctx, 0, 0, 0.14 * r, color);
      break;
    case 'lock':
      ctx.arc(0, -0.25 * r, 0.42 * r, Math.PI, 0);
      ctx.stroke();
      ctx.fillRect(-0.62 * r, -0.2 * r, 1.24 * r, 0.95 * r);
      break;
    case 'help':
      ctx.arc(0, -0.3 * r, 0.42 * r, -Math.PI, Math.PI * 0.45);
      ctx.lineTo(0, 0.3 * r);
      ctx.stroke();
      disc(ctx, 0, 0.72 * r, 0.14 * r, color);
      break;
    case 'sell':
      cog(ctx, 0, 0, 0.85 * r);
      break;
  }
  ctx.restore();
}
