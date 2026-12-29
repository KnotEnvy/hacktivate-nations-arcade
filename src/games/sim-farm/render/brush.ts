// A small gouache kit: soft uneven edges, visible brush dabs, a pooled darker
// rim and paper tooth. Everything here is meant for offscreen caches.

import { createRng } from '@/games/shared/fx/juice';

export type Ctx = CanvasRenderingContext2D;
export type Rng = () => number;

export const rng = (seed: number): Rng => createRng(seed);

export interface Layer {
  canvas: HTMLCanvasElement;
  ctx: Ctx;
  w: number;
  h: number;
}

/** An offscreen painting surface addressed in logical pixels. */
export function makeLayer(w: number, h: number, scale = 2): Layer {
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const ctx = canvas.getContext('2d') as Ctx;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  return { canvas, ctx, w, h };
}

export function blit(ctx: Ctx, layer: Layer, x: number, y: number): void {
  place(ctx, layer.canvas, x, y, layer.w, layer.h);
}

/** Copies of a picture at the sizes it is shown at, in device pixels. */
const sized = new WeakMap<
  HTMLCanvasElement,
  Map<string, HTMLCanvasElement>
>();
const MAX_SIZES = 12;

function fitted(
  source: HTMLCanvasElement,
  w: number,
  h: number
): HTMLCanvasElement {
  if (source.width === w && source.height === h) return source;
  let copies = sized.get(source);
  if (!copies) sized.set(source, (copies = new Map()));
  const key = `${w}x${h}`;
  let copy = copies.get(key);
  if (copy) return copy;
  // The oldest goes: the field zooms out as the farm grows.
  if (copies.size >= MAX_SIZES) copies.delete(copies.keys().next().value!);
  copy = document.createElement('canvas');
  copy.width = w;
  copy.height = h;
  const ctx = copy.getContext('2d');
  if (!ctx) return source;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, w, h);
  copies.set(key, copy);
  return copy;
}

/** The real pixel transform: a sharp surface answers in its own units. */
function pixelTransform(ctx: Ctx): DOMMatrix | undefined {
  return typeof CanvasRenderingContext2D !== 'undefined' &&
    ctx instanceof CanvasRenderingContext2D
    ? CanvasRenderingContext2D.prototype.getTransform?.call(ctx)
    : undefined;
}

/**
 * Draw a cached picture onto whole device pixels at exactly its shown size.
 * A plain copy costs a fraction of a shrunk one, which decides the frame time
 * where there is no graphics card. The transform is read but never set: that
 * is dear on a sharp surface.
 *
 * `cut` draws only a band of it: from that share of the height to this one.
 */
export function place(
  ctx: Ctx,
  source: HTMLCanvasElement,
  x: number,
  y: number,
  w: number,
  h: number,
  cut: readonly [number, number] = [0, 1]
): void {
  const m = pixelTransform(ctx);
  const [from, to] = cut;
  // Turned, mirrored or squashed: let the canvas do the work.
  if (!m || m.b || m.c || m.a <= 0 || m.d <= 0) {
    if (from === 0 && to === 1) ctx.drawImage(source, x, y, w, h);
    else {
      ctx.drawImage(
        source,
        0,
        source.height * from,
        source.width,
        source.height * (to - from),
        x,
        y + h * from,
        w,
        h * (to - from)
      );
    }
    return;
  }
  const width = Math.max(1, Math.round(m.a * w));
  const height = Math.max(1, Math.round(m.d * h));
  const copy = fitted(source, width, height);
  const left = Math.round(m.a * x + m.e);
  const top = Math.round(m.d * y + m.f);
  // Whole pixels, written back in the units the canvas is using.
  const across = (px: number) => (px - m.e) / m.a;
  const down = (px: number) => (px - m.f) / m.d;
  if (from === 0 && to === 1) {
    ctx.drawImage(copy, across(left), down(top), width / m.a, height / m.d);
    return;
  }
  // Both bands round the same edge, so they meet without a seam.
  const first = Math.round(copy.height * from);
  const rows = Math.round(copy.height * to) - first;
  const above = Math.round(height * from);
  ctx.drawImage(
    copy,
    0,
    first,
    copy.width,
    rows,
    across(left),
    down(top + above),
    width / m.a,
    (Math.round(height * to) - above) / m.d
  );
}

function channels(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const hex2 = (v: number) =>
  Math.max(0, Math.min(255, Math.round(v)))
    .toString(16)
    .padStart(2, '0');

/** Blend two #rrggbb colours, staying in #rrggbb so it can be blended again. */
export function blend(a: string, b: string, t: number): string {
  const x = channels(a);
  const y = channels(b);
  const k = Math.max(0, Math.min(1, t));
  return `#${hex2(x[0] + (y[0] - x[0]) * k)}${hex2(x[1] + (y[1] - x[1]) * k)}${hex2(x[2] + (y[2] - x[2]) * k)}`;
}

export const lighten = (c: string, t: number): string =>
  blend(c, '#fff6dd', t);
export const darken = (c: string, t: number): string => blend(c, '#2a1c22', t);

export function alpha(hex: string, a: number): string {
  const [r, g, b] = channels(hex);
  return `rgba(${r},${g},${b},${a})`;
}

/** A closed, slightly lumpy round shape. */
export function blobPath(
  ctx: Ctx,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  r: Rng,
  wobble = 0.12,
  points = 11
): void {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < points; i++) {
    const a = (i / points) * Math.PI * 2;
    const k = 1 + (r() - 0.5) * 2 * wobble;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  smoothClosed(ctx, pts);
}

/** Curve through the midpoints so corners come out brushed, not ruled. */
export function smoothClosed(ctx: Ctx, pts: Array<[number, number]>): void {
  const n = pts.length;
  const mid = (i: number): [number, number] => [
    (pts[i][0] + pts[(i + 1) % n][0]) / 2,
    (pts[i][1] + pts[(i + 1) % n][1]) / 2,
  ];
  ctx.beginPath();
  const start = mid(n - 1);
  ctx.moveTo(start[0], start[1]);
  for (let i = 0; i < n; i++) {
    const m = mid(i);
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]);
  }
  ctx.closePath();
}

/** A rectangle-ish outline with hand-drawn waver along every side. */
export function roughRectPath(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  r: Rng,
  jitter = 2,
  step = 18
): void {
  const pts: Array<[number, number]> = [];
  const side = (x0: number, y0: number, x1: number, y1: number) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(2, Math.round(len / step));
    for (let i = 0; i < n; i++) {
      const t = i / n;
      pts.push([
        x0 + (x1 - x0) * t + (r() - 0.5) * jitter * 2,
        y0 + (y1 - y0) * t + (r() - 0.5) * jitter * 2,
      ]);
    }
  };
  side(x, y, x + w, y);
  side(x + w, y, x + w, y + h);
  side(x + w, y + h, x, y + h);
  side(x, y + h, x, y);
  smoothClosed(ctx, pts);
}

/** One short stroke of a loaded brush. */
export function dab(
  ctx: Ctx,
  x: number,
  y: number,
  len: number,
  wid: number,
  angle: number,
  color: string,
  a = 1
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalAlpha *= a;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, 0, len / 2, wid / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export interface WashOptions {
  /** Area the dabs are scattered over. */
  box: [number, number, number, number];
  seed: number;
  /** Dab count. */
  dabs?: number;
  size?: number;
  angle?: number;
  light?: string;
  shade?: string;
  alpha?: number;
  /** Darker pooled rim around the shape. */
  rim?: string | null;
}

/**
 * Fill the current path the gouache way: flat opaque colour, then dabs of
 * lighter and darker paint kept inside it, then a soft rim.
 */
export function wash(ctx: Ctx, color: string, options: WashOptions): void {
  const [x, y, w, h] = options.box;
  const r = rng(options.seed);
  const light = options.light ?? lighten(color, 0.24);
  const shade = options.shade ?? darken(color, 0.2);
  const count = options.dabs ?? Math.min(240, Math.round((w * h) / 140));
  const size = options.size ?? 9;
  const base = options.angle ?? -0.25;
  ctx.fillStyle = color;
  ctx.fill();
  // The rim goes on now: each dab below starts a path of its own.
  if (options.rim !== null) {
    ctx.save();
    ctx.strokeStyle = options.rim ?? alpha(darken(color, 0.45), 0.45);
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  ctx.clip();
  for (let i = 0; i < count; i++) {
    const px = x + r() * w;
    const py = y + r() * h;
    // Light gathers to the upper left, shadow to the lower right.
    const up = (px - x) / w + (py - y) / h;
    const tone = r() * 2 > up + 0.1 ? light : shade;
    dab(
      ctx,
      px,
      py,
      size * (0.8 + r() * 1.4),
      size * (0.3 + r() * 0.35),
      base + (r() - 0.5) * 0.7,
      tone,
      (options.alpha ?? 0.32) * (0.5 + r() * 0.7)
    );
  }
  ctx.restore();
}

/** Blob plus wash, the workhorse for leaves, bushes, hills and bodies. */
export function paintBlob(
  ctx: Ctx,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
  seed: number,
  options: Partial<WashOptions> & { wobble?: number } = {}
): void {
  blobPath(ctx, cx, cy, rx, ry, rng(seed), options.wobble ?? 0.12);
  wash(ctx, color, {
    box: [cx - rx, cy - ry, rx * 2, ry * 2],
    seed: seed + 1,
    size: Math.max(2.5, Math.min(rx, ry) * 0.45),
    dabs: Math.min(90, Math.max(5, Math.round((rx * ry) / 14))),
    ...options,
  });
}

const stamps = new Map<string, Layer>();

/** paintBlob for things redrawn every frame: painted once, then stamped. */
export function stampBlob(
  ctx: Ctx,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  color: string,
  seed: number,
  options: Partial<WashOptions> & { wobble?: number } = {}
): void {
  const key = `${rx}|${ry}|${color}|${seed}|${JSON.stringify(options)}`;
  let layer = stamps.get(key);
  if (!layer) {
    layer = makeLayer(rx * 2 + 8, ry * 2 + 8, 2);
    paintBlob(layer.ctx, rx + 4, ry + 4, rx, ry, color, seed, options);
    stamps.set(key, layer);
  }
  blit(ctx, layer, cx - rx - 4, cy - ry - 4);
}

export function paintPoly(
  ctx: Ctx,
  points: Array<[number, number]>,
  color: string,
  seed: number,
  options: Partial<WashOptions> & { jitter?: number } = {}
): void {
  const r = rng(seed);
  const j = options.jitter ?? 1;
  ctx.beginPath();
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  points.forEach(([px, py], i) => {
    const x = px + (r() - 0.5) * j * 2;
    const y = py + (r() - 0.5) * j * 2;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  });
  ctx.closePath();
  wash(ctx, color, {
    box: [minX, minY, maxX - minX, maxY - minY],
    seed: seed + 1,
    ...options,
  });
}

/** A brushed line: a few overlapping dabs, thicker in the middle. */
export function brushLine(
  ctx: Ctx,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  width: number,
  color: string,
  bend = 0
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(
    (x0 + x1) / 2 + bend,
    (y0 + y1) / 2,
    x1,
    y1
  );
  ctx.stroke();
  ctx.restore();
}

let grain: Layer | null = null;

/** A repeating tile of paper tooth. */
export function grainTile(): Layer {
  if (grain) return grain;
  grain = makeLayer(200, 200, 1);
  const { ctx } = grain;
  const r = rng(91);
  for (let i = 0; i < 3600; i++) {
    ctx.fillStyle = r() < 0.5 ? 'rgba(70,44,30,0.16)' : 'rgba(255,250,232,0.2)';
    const s = 0.7 + r() * 1.3;
    ctx.fillRect(r() * 200, r() * 200, s, s);
  }
  // Longer fibres.
  for (let i = 0; i < 140; i++) {
    dab(
      ctx,
      r() * 200,
      r() * 200,
      4 + r() * 8,
      0.8,
      r() * Math.PI,
      r() < 0.5 ? '#6b4a30' : '#fff8e4',
      0.14
    );
  }
  return grain;
}

export function paper(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  strength = 1
): void {
  const tile = grainTile();
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.globalAlpha *= strength;
  for (let px = x; px < x + w; px += 200) {
    for (let py = y; py < y + h; py += 200) {
      ctx.drawImage(tile.canvas, px, py, 200, 200);
    }
  }
  ctx.restore();
}

/** For tests that swap the document. */
export function resetGrain(): void {
  grain = null;
}
