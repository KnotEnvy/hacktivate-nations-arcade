// Cached layers, lettering and the enamel plaques of the soap works.

import { cardInk } from '@/games/shared/fx/comfort';
import {
  displayFont,
  roundRectPath,
  sansFont,
} from '@/games/shared/hud/canvasUi';

export type Ctx = CanvasRenderingContext2D;

export const NAVY = '#1b2350';
export const PORCELAIN = '#f3f7fb';
export const AQUA = '#7fe0e8';
export const BRASS = '#d9a955';
export const BRASS_HI = '#ffe2a0';
export const BRASS_LO = '#8b6428';
export const CORAL = '#ff6f7d';
export const MUTED = '#5a648c';

/** The signs' quieter inks, each with the deep one high contrast writes in. */
const DEEP_INK: Record<string, string> = {
  [MUTED]: NAVY,
  '#c2410c': '#8a2c05',
  '#d6293f': '#8f0f2b',
  '#1178b8': '#0d3d66',
  '#b35300': '#7a3600',
  '#b3174a': '#84103a',
  '#1557b8': '#0d3a80',
};

export interface Layer {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
}

export function makeLayer(
  w: number,
  h: number,
  draw: (ctx: Ctx) => void,
  scale = 2
): Layer {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.save();
    ctx.scale(scale, scale);
    draw(ctx);
    ctx.restore();
  }
  return { canvas, w, h };
}

export function blit(ctx: Ctx, layer: Layer, x: number, y: number): void {
  ctx.drawImage(layer.canvas, x, y, layer.w, layer.h);
}

export function disc(
  ctx: Ctx,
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

export interface TextStyle {
  size: number;
  color?: string;
  align?: CanvasTextAlign;
  /** Headline face instead of the reading face. */
  display?: boolean;
  weight?: number;
  /** Dark rim for lettering over the scene. */
  outline?: boolean;
  /** Squeeze to this width. */
  max?: number;
}

export function text(
  ctx: Ctx,
  value: string,
  x: number,
  y: number,
  style: TextStyle
): void {
  const {
    size,
    color = NAVY,
    align = 'left',
    display = false,
    weight = 800,
    outline = false,
    max,
  } = style;
  ctx.font = display ? displayFont(size, weight) : sansFont(size, weight);
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  if (outline) {
    ctx.strokeStyle = 'rgba(12, 14, 40, 0.92)';
    ctx.lineWidth = Math.max(3, size * 0.18);
    ctx.lineJoin = 'round';
    ctx.strokeText(value, x, y, max);
  }
  // Outlined words are over the scene; the rest are on porcelain.
  ctx.fillStyle = outline ? color : cardInk(color, DEEP_INK[color] ?? color);
  ctx.fillText(value, x, y, max);
}

/** A porcelain sign with a brass rim and two screws. */
export function plaque(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  ctx.fillStyle = 'rgba(8, 10, 32, 0.45)';
  roundRectPath(ctx, x + 3, y + 5, w, h, 14);
  ctx.fill();
  ctx.fillStyle = BRASS;
  roundRectPath(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.fillStyle = PORCELAIN;
  roundRectPath(ctx, x + 3.5, y + 3.5, w - 7, h - 7, 11);
  ctx.fill();
  disc(ctx, x + 11, y + 11, 2.6, BRASS_LO);
  disc(ctx, x + w - 11, y + 11, 2.6, BRASS_LO);
}

/** A five-point star, filled or hollow. */
export function starShape(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  filled: boolean
): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const d = i % 2 ? r * 0.46 : r;
    const px = x + Math.cos(a) * d;
    const py = y + Math.sin(a) * d;
    if (i) ctx.lineTo(px, py);
    else ctx.moveTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = filled ? '#ffc53d' : 'rgba(27, 35, 80, 0.14)';
  ctx.fill();
  ctx.strokeStyle = filled ? BRASS_LO : 'rgba(27, 35, 80, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}
