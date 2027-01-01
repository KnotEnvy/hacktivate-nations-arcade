// Paper cards, wooden buttons and lettering for every screen.

import { idleTime } from '@/games/shared/fx/comfort';
import { sansFont } from '@/games/shared/hud/canvasUi';
import {
  blend,
  dab,
  makeLayer,
  paper,
  rng,
  roughRectPath,
  wash,
  blit,
  type Ctx,
  type Layer,
} from './brush';
import { INK, PAPER, PAPER_DEEP, WOOD, WOOD_DARK } from './palette';

export type CardStyle =
  | 'paper'
  | 'wood'
  | 'button'
  | 'go'
  | 'active'
  | 'slip'
  | 'dim'
  | 'night'
  | 'bad'
  | 'good';

const STYLES: Record<CardStyle, { fill: string; rim: string; lip: number }> = {
  paper: { fill: PAPER, rim: '#8a6a48', lip: 4 },
  wood: { fill: WOOD, rim: WOOD_DARK, lip: 0 },
  button: { fill: '#f9eed2', rim: '#8a6240', lip: 5 },
  go: { fill: '#7fae4e', rim: '#3f6a2c', lip: 5 },
  active: { fill: '#ffd45e', rim: '#9a6412', lip: 3 },
  slip: { fill: '#f2e3bd', rim: '#a98a62', lip: 2 },
  dim: { fill: '#d8ccb2', rim: '#9a8a70', lip: 2 },
  night: { fill: '#43567a', rim: '#26324c', lip: 5 },
  bad: { fill: '#f0c8b8', rim: '#a8483a', lip: 3 },
  good: { fill: '#d3e6b0', rim: '#56813a', lip: 3 },
};

const cache = new Map<string, Layer>();
const PAD = 8;
const MAX_CACHED = 160;

function paintCard(w: number, h: number, style: CardStyle): Layer {
  const { fill, rim, lip } = STYLES[style];
  const layer = makeLayer(w + PAD * 2, h + PAD * 2, 2);
  const { ctx } = layer;
  const r = rng(Math.round(w * 7 + h * 13));
  const radius = Math.min(1.4, h / 40);
  // Drop shadow, then the thick lower lip that makes a button pressable.
  ctx.fillStyle = 'rgba(45,28,14,0.25)';
  roughRectPath(ctx, PAD + 1, PAD + lip + 2, w, h, r, radius, 26);
  ctx.fill();
  if (lip) {
    roughRectPath(ctx, PAD, PAD + lip, w, h - 1, r, radius, 26);
    ctx.fillStyle = blend(fill, rim, 0.7);
    ctx.fill();
  }
  roughRectPath(ctx, PAD, PAD, w, h, r, radius, 26);
  wash(ctx, fill, {
    box: [PAD, PAD, w, h],
    seed: Math.round(w + h * 3),
    size: 16,
    dabs: Math.min(150, Math.round((w * h) / 420)),
    alpha: style === 'paper' ? 0.2 : 0.26,
    angle: style === 'wood' ? 0 : -0.2,
    rim,
  });
  if (style === 'wood') {
    for (let y = PAD + 10; y < PAD + h; y += 17) {
      for (let x = PAD; x < PAD + w; x += 90) {
        dab(ctx, x + r() * 70, y + r() * 5, 60 + r() * 50, 1.3, 0, WOOD_DARK, 0.5);
      }
    }
  }
  paper(ctx, PAD + 1, PAD + 1, w - 2, h - 2, 0.55);
  return layer;
}

/** A painted card, cached by size and style. */
export function card(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  style: CardStyle = 'paper'
): void {
  const key = `${Math.round(w)}x${Math.round(h)}:${style}`;
  let layer = cache.get(key);
  if (!layer) {
    if (cache.size >= MAX_CACHED) {
      cache.delete(cache.keys().next().value as string);
    }
    layer = paintCard(Math.round(w), Math.round(h), style);
    cache.set(key, layer);
  }
  blit(ctx, layer, x - PAD, y - PAD);
}

export interface TextStyle {
  size?: number;
  color?: string;
  align?: CanvasTextAlign;
  weight?: number;
  /** Squeeze to fit this width. */
  max?: number;
}

export function text(
  ctx: Ctx,
  value: string,
  x: number,
  y: number,
  style: TextStyle = {}
): void {
  ctx.font = sansFont(style.size ?? 18, style.weight ?? 700);
  ctx.fillStyle = style.color ?? INK;
  ctx.textAlign = style.align ?? 'left';
  ctx.textBaseline = 'middle';
  if (style.max !== undefined) ctx.fillText(value, x, y, style.max);
  else ctx.fillText(value, x, y);
}

export function textWidth(
  ctx: Ctx,
  value: string,
  size = 18,
  weight = 700
): number {
  ctx.font = sansFont(size, weight);
  return ctx.measureText(value).width;
}

/** Break into lines no wider than `max`. */
export function wrap(
  ctx: Ctx,
  value: string,
  max: number,
  size = 18,
  weight = 600
): string[] {
  ctx.font = sansFont(size, weight);
  const lines: string[] = [];
  let line = '';
  for (const word of value.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > max) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

/** The keyboard cursor: a bold double ring that reads on any season. */
export function focusRing(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  time: number
): void {
  const grow = 2 + Math.sin(idleTime(time) * 5) * 1.2;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5.5;
  ctx.strokeRect(x - grow, y - grow, w + grow * 2, h + grow * 2);
  ctx.strokeStyle = '#fff3b0';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(x - grow, y - grow, w + grow * 2, h + grow * 2);
  ctx.restore();
}

/** A measure with notches, so it reads without colour. */
export function meter(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  share: number,
  color: string
): void {
  const k = Math.max(0, Math.min(1, share));
  ctx.fillStyle = 'rgba(61,42,34,0.22)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * k, h);
  ctx.fillStyle = 'rgba(255,244,214,0.75)';
  for (let i = 1; i < 6; i++) ctx.fillRect(x + (w * i) / 6, y, 1.2, h);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.strokeRect(x, y, w, h);
}

export { PAPER_DEEP };

export function clearCardCache(): void {
  cache.clear();
}
