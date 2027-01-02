// Drawing basics for the gallery: its palette, cached layers and lettering.

import {
  displayFont,
  roundRectPath,
  sansFont,
} from '@/games/shared/hud/canvasUi';

export const INK = '#160b16';
export const CREAM = '#f6e7c8';
export const CREAM_DIM = '#c9b494';
export const BRASS = '#c9973d';
export const BRASS_HI = '#ffe7a3';
export const BRASS_LO = '#6e4a1c';
export const AWNING = '#8c2c39';
export const AWNING_LO = '#5e1b28';
export const WOOD = '#4b2a1c';
export const WOOD_HI = '#74452a';
export const WOOD_LO = '#2a160f';
export const STEEL = '#8e96a6';
export const AMBER = '#f0b429';
export const DECOY_RED = '#f0353f';
export const GOOD = '#6fe0a8';
export const BULB = '#ffd98a';

export const PAINT = ['#2f8f8c', '#3f63ad', '#74914a', '#83508c'] as const;

export type Ctx = CanvasRenderingContext2D;

/** Cached layers are drawn at twice size so they stay sharp when shown. */
export const RENDER_SCALE = 2;

export interface Layer {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
}

export function makeLayer(
  w: number,
  h: number,
  draw: (ctx: Ctx) => void,
  scale = RENDER_SCALE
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

/**
 * How many backing pixels one unit of the current drawing covers. The arcade's
 * sharp canvas reports logical transforms, so this asks the context's own.
 */
export function pixelsPerUnit(ctx: Ctx): number {
  if (typeof CanvasRenderingContext2D === 'undefined') return 1;
  const get = CanvasRenderingContext2D.prototype.getTransform;
  if (!get) return 1;
  const m = get.call(ctx);
  return Math.round(Math.hypot(m.a, m.b) * 100) / 100 || 1;
}

/**
 * A cached layer painted at exactly the size it will show, so it copies pixel
 * for pixel. Resampling a whole backdrop every frame is the costly way.
 */
export function exactLayer(
  cache: Map<string, Layer>,
  key: string,
  w: number,
  h: number,
  scale: number,
  draw: (ctx: Ctx) => void
): Layer {
  const id = `${key}@${scale}`;
  let layer = cache.get(id);
  if (!layer) {
    const made = makeLayer(w, h, draw, scale);
    layer = {
      canvas: made.canvas,
      w: made.canvas.width / scale,
      h: made.canvas.height / scale,
    };
    // One shape of phone at a time: old sizes are dropped.
    if (cache.size >= 12) cache.clear();
    cache.set(id, layer);
  }
  return layer;
}

export function blit(ctx: Ctx, layer: Layer, x = 0, y = 0): void {
  ctx.drawImage(layer.canvas, x, y, layer.w, layer.h);
}

export const rrect = roundRectPath;

export interface TextOptions {
  size?: number;
  color?: string;
  align?: CanvasTextAlign;
  /** Headline face instead of the reading face. */
  display?: boolean;
  weight?: number;
  /** Dark rim for text laid over the scene. */
  outline?: boolean;
  maxWidth?: number;
}

export function text(
  ctx: Ctx,
  value: string,
  x: number,
  y: number,
  options: TextOptions = {}
): void {
  const {
    size = 20,
    color = CREAM,
    align = 'center',
    display = false,
    weight = 700,
    outline = false,
    maxWidth,
  } = options;
  ctx.font = display ? displayFont(size, weight) : sansFont(size, weight);
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (outline) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, size * 0.22);
    ctx.strokeStyle = INK;
    ctx.strokeText(value, x, y, maxWidth);
  }
  ctx.fillStyle = color;
  ctx.fillText(value, x, y, maxWidth);
}

/** Lines of words centred on `x`, as many as they need. Returns the last y. */
export function wrapped(
  ctx: Ctx,
  value: string,
  x: number,
  y: number,
  width: number,
  leading: number,
  options: TextOptions = {}
): number {
  const { size = 20, display = false, weight = 700 } = options;
  ctx.font = display ? displayFont(size, weight) : sansFont(size, weight);
  let line = '';
  let at = y;
  for (const word of value.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      text(ctx, line, x, at, { ...options, maxWidth: width });
      at += leading;
      ctx.font = display ? displayFont(size, weight) : sansFont(size, weight);
      line = word;
    } else line = next;
  }
  text(ctx, line, x, at, { ...options, maxWidth: width });
  return at;
}

/** A vertical brass, wood or steel bar shaded like a cylinder. */
export function bar(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  stops: readonly [string, string, string],
  radius = h / 2
): void {
  const flat = w >= h;
  const g = flat
    ? ctx.createLinearGradient(x, y, x, y + h)
    : ctx.createLinearGradient(x, y, x + w, y);
  g.addColorStop(0, stops[0]);
  g.addColorStop(0.35, stops[1]);
  g.addColorStop(1, stops[2]);
  ctx.fillStyle = g;
  rrect(ctx, x, y, w, h, Math.min(radius, w / 2, h / 2));
  ctx.fill();
}

export const BRASS_STOPS = [BRASS, BRASS_HI, BRASS_LO] as const;

/** A dark, brass-rimmed board: the gallery's one kind of panel. */
export function board(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  options: { fill?: string; rim?: string; radius?: number } = {}
): void {
  const { fill = 'rgba(30, 13, 26, 0.94)', rim = BRASS, radius = 14 } = options;
  ctx.fillStyle = 'rgba(8, 3, 10, 0.45)';
  rrect(ctx, x + 3, y + 5, w, h, radius);
  ctx.fill();
  ctx.fillStyle = fill;
  rrect(ctx, x, y, w, h, radius);
  ctx.fill();
  ctx.strokeStyle = rim;
  ctx.lineWidth = 3;
  rrect(ctx, x, y, w, h, radius);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 231, 163, 0.28)';
  ctx.lineWidth = 1;
  rrect(ctx, x + 5, y + 5, w - 10, h - 10, Math.max(2, radius - 5));
  ctx.stroke();
}

/** A five-pointed star path. */
export function starPath(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  inner = 0.45,
  turn = -Math.PI / 2
): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = turn + (i * Math.PI) / 5;
    const k = i % 2 ? r * inner : r;
    const px = x + Math.cos(a) * k;
    const py = y + Math.sin(a) * k;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export const MEDAL_COLORS = [
  '#3a2a35',
  '#c47f48',
  '#d5dbe6',
  '#ffcf4a',
] as const;
export const MEDAL_NAMES = ['', 'Bronze', 'Silver', 'Gold'] as const;

/** A rosette: earned ones carry a star, so colour is not the only cue. */
export function medal(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  tier: number
): void {
  if (tier <= 0) {
    ctx.strokeStyle = 'rgba(246, 231, 200, 0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.8, 0, Math.PI * 2);
    ctx.stroke();
    return;
  }
  ctx.fillStyle = MEDAL_COLORS[tier];
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    const k = i % 2 ? r * 0.86 : r;
    if (i === 0) ctx.moveTo(x + k * Math.cos(a), y + k * Math.sin(a));
    else ctx.lineTo(x + k * Math.cos(a), y + k * Math.sin(a));
  }
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.stroke();
  // One, two or three pips below the star tell the tiers apart.
  ctx.fillStyle = INK;
  starPath(ctx, x, y - r * 0.1, r * 0.46);
  ctx.fill();
  for (let i = 0; i < tier; i++) {
    ctx.beginPath();
    ctx.arc(
      x + (i - (tier - 1) / 2) * r * 0.3,
      y + r * 0.5,
      Math.max(1.2, r * 0.1),
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
}

/** A raffle ticket, the gallery's money. */
export function ticket(ctx: Ctx, x: number, y: number, w = 30): void {
  const h = w * 0.58;
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y - h / 2);
  ctx.lineTo(x + w / 2, y - h / 2);
  ctx.arc(x + w / 2, y, h * 0.22, -Math.PI / 2, Math.PI / 2, true);
  ctx.lineTo(x + w / 2, y + h / 2);
  ctx.lineTo(x - w / 2, y + h / 2);
  ctx.arc(x - w / 2, y, h * 0.22, Math.PI / 2, -Math.PI / 2, true);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = INK;
  starPath(ctx, x, y, h * 0.28);
  ctx.fill();
}

export const formatTime = (seconds: number): string => {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export const formatScore = (n: number): string =>
  Math.round(n).toLocaleString('en-US');
