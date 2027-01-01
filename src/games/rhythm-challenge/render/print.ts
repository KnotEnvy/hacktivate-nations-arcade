/**
 * The print shop: paper, halftone, two inks that never quite line up, poster
 * type and the four lane shapes. Everything on screen is made from these.
 */
import { luminance, parseColor } from '@/games/shared/fx/comfort';
import { createRng } from '@/games/shared/fx/juice';
import { sansFont } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';

export const W = 800;
export const H = 600;
const CACHE_SCALE = 2;

/** Misses and failure: the one colour no song palette uses. */
export const RED = '#c0141c';
export const PAPER_WHITE = '#fbf8f0';
/** Saved for a long run of hits. */
export const GOLD = '#f2b01e';
/** The same red for words in High contrast: deep enough to need no rim. */
const DEEP_RED = '#8c0a10';

const isDarkInk = (color: string): boolean => {
  const ink = parseColor(color);
  return ink !== null && luminance(ink) < 0.1;
};

export interface Layer {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
}

export function makeLayer(
  w: number,
  h: number,
  scale = CACHE_SCALE
): Layer | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.scale(scale, scale);
  return { canvas, ctx, w, h };
}

export function stamp(
  ctx: CanvasRenderingContext2D,
  layer: Layer | null,
  x = 0,
  y = 0
): void {
  if (layer) ctx.drawImage(layer.canvas, x, y, layer.w, layer.h);
}

/** Small keyed cache of pre-printed layers, oldest dropped first. */
export class LayerCache {
  private readonly layers = new Map<string, Layer | null>();

  constructor(private readonly limit = 24) {}

  get(
    key: string,
    w: number,
    h: number,
    paint: (ctx: CanvasRenderingContext2D) => void,
    scale?: number
  ): Layer | null {
    const found = this.layers.get(key);
    if (found !== undefined) return found;
    const layer = makeLayer(w, h, scale);
    if (layer) paint(layer.ctx);
    this.layers.set(key, layer);
    if (this.layers.size > this.limit) {
      const oldest = this.layers.keys().next().value;
      if (oldest !== undefined) this.layers.delete(oldest);
    }
    return layer;
  }

  clear(): void {
    this.layers.clear();
  }
}

// ------------------------------------------------------------- paper ----

/** One sheet of tooth per page height: 4:3, or the upright page's. */
const grains = new Map<number, Layer | null>();

function paintGrain(ctx: CanvasRenderingContext2D, height: number): void {
  const rng = createRng(91);
  const more = height / H;
  for (let i = 0; i < 9000 * more; i++) {
    const dark = rng() < 0.6;
    ctx.fillStyle = dark ? 'rgba(52,38,22,0.11)' : 'rgba(255,255,255,0.32)';
    const s = 0.5 + rng() * 1.1;
    ctx.fillRect(rng() * W, rng() * height, s, s);
  }
  // Paper fibres.
  ctx.strokeStyle = 'rgba(70,52,30,0.09)';
  ctx.lineWidth = 0.6;
  for (let i = 0; i < 260 * more; i++) {
    const x = rng() * W;
    const y = rng() * height;
    const a = rng() * Math.PI * 2;
    const len = 4 + rng() * 9;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
}

/** A clean sheet in `color`. */
export function sheet(
  ctx: CanvasRenderingContext2D,
  color: string,
  height = H
): void {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, W, height);
}

/** Paper tooth, laid over everything printed. */
export function tooth(ctx: CanvasRenderingContext2D, height = H): void {
  let grain = grains.get(height);
  if (grain === undefined) {
    grain = makeLayer(W, height);
    if (grain) paintGrain(grain.ctx, height);
    // A turned phone brings one new height at a time: keep only a couple.
    if (grains.size > 2) grains.clear();
    grains.set(height, grain);
  }
  stamp(ctx, grain);
}

// ---------------------------------------------------------- halftone ----

/**
 * A 45 degree dot screen. `tone(u, v)` gives coverage 0..1 across the box.
 * Meant for cached layers: it draws thousands of dots.
 */
export function halftone(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  cell: number,
  tone: (u: number, v: number) => number
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  let row = 0;
  for (let py = y; py < y + h; py += cell / 2, row++) {
    for (let px = x + (row % 2 ? cell / 2 : 0); px < x + w; px += cell) {
      const t = tone((px - x) / w, (py - y) / h);
      if (t <= 0.04) continue;
      const r = Math.min(cell * 0.56, Math.sqrt(t) * cell * 0.45);
      ctx.moveTo(px + r, py);
      ctx.arc(px, py, r, 0, Math.PI * 2);
    }
  }
  ctx.fill();
}

// -------------------------------------------------------------- type ----

export interface TypeStyle {
  size: number;
  color: string;
  align?: CanvasTextAlign;
  /** Horizontal squeeze for the tall poster look. */
  squeeze?: number;
  /** Shrink further rather than run past this width. */
  max?: number;
  weight?: number;
  /** Second ink printed slightly off register behind the type. */
  ghost?: string;
  off?: number;
}

export function type(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  style: TypeStyle
): number {
  const {
    size,
    color,
    align = 'left',
    squeeze = 1,
    max,
    weight = 700,
    ghost,
    off = 2.5,
  } = style;
  ctx.save();
  ctx.font = sansFont(size, weight);
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  let sx = squeeze;
  const width = ctx.measureText(text).width;
  if (max !== undefined && width * sx > max) sx = max / width;
  ctx.translate(x, y);
  ctx.scale(sx, 1);
  const plain = getPlayerSettings().highContrast;
  const ink = plain && color === RED ? DEEP_RED : color;
  if (ghost && !plain) {
    ctx.fillStyle = ghost;
    ctx.fillText(text, off / sx, off * 0.6);
  } else if (ghost && isDarkInk(ink)) {
    // High contrast: a clean paper edge in place of the off-register ink.
    ctx.strokeStyle = PAPER_WHITE;
    ctx.lineWidth = Math.max(3, size * 0.14);
    ctx.lineJoin = 'round';
    ctx.strokeText(text, 0, 0);
  }
  ctx.fillStyle = ink;
  ctx.fillText(text, 0, 0);
  ctx.restore();
  return width * sx;
}

/** Headline type: heavy, tall, two inks. */
export const headline = (
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  style: TypeStyle
): number => type(ctx, text, x, y, { weight: 900, squeeze: 0.82, ...style });

/** Break a title into at most `lines` roughly even lines. */
export function stack(title: string, lines = 3): string[] {
  const words = title.toUpperCase().split(' ');
  while (words.length > lines) {
    let best = 0;
    for (let i = 1; i < words.length - 1; i++) {
      if (
        words[i].length + words[i + 1].length <
        words[best].length + words[best + 1].length
      ) {
        best = i;
      }
    }
    words.splice(best, 2, `${words[best]} ${words[best + 1]}`);
  }
  return words;
}

// ------------------------------------------------------------ shapes ----

export function polygon(
  ctx: CanvasRenderingContext2D,
  points: readonly (readonly [number, number])[]
): void {
  ctx.beginPath();
  points.forEach(([x, y], i) =>
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
  );
  ctx.closePath();
}

/** Lane shapes: circle, triangle, square, diamond. `s` is the half size. */
export function laneShape(
  ctx: CanvasRenderingContext2D,
  lane: number,
  cx: number,
  cy: number,
  s: number
): void {
  if (lane === 0) {
    ctx.beginPath();
    ctx.arc(cx, cy, s, 0, Math.PI * 2);
    ctx.closePath();
  } else if (lane === 1) {
    polygon(ctx, [
      [cx, cy - s * 1.08],
      [cx + s * 1.16, cy + s * 0.88],
      [cx - s * 1.16, cy + s * 0.88],
    ]);
  } else if (lane === 2) {
    polygon(ctx, [
      [cx - s * 0.92, cy - s * 0.92],
      [cx + s * 0.92, cy - s * 0.92],
      [cx + s * 0.92, cy + s * 0.92],
      [cx - s * 0.92, cy + s * 0.92],
    ]);
  } else {
    polygon(ctx, [
      [cx, cy - s * 1.2],
      [cx + s * 1.2, cy],
      [cx, cy + s * 1.2],
      [cx - s * 1.2, cy],
    ]);
  }
}

export function cross(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  s: number,
  color: string,
  width = 6
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = PAPER_WHITE;
  ctx.lineWidth = width + 4;
  for (let pass = 0; pass < 2; pass++) {
    ctx.beginPath();
    ctx.moveTo(cx - s, cy - s);
    ctx.lineTo(cx + s, cy + s);
    ctx.moveTo(cx + s, cy - s);
    ctx.lineTo(cx - s, cy + s);
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
  }
  ctx.restore();
}

export function star(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  filled: boolean,
  color: string
): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 ? r * 0.45 : r;
    const x = cx + Math.cos(a) * rad;
    const y = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  if (filled) {
    ctx.fillStyle = color;
    ctx.fill();
  } else {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
}
