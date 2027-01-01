// Ink primitives. Everything with soft or ragged edges is painted once to an
// offscreen sheet at the screen's own resolution, then copied: shrinking a
// larger sheet every frame is what a software canvas is slowest at.

import { sansFont, monoFont } from '@/games/shared/hud/canvasUi';
import { dimScenery } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { createRng } from '@/games/shared/fx/juice';

export type Ctx = CanvasRenderingContext2D;
export type Point = readonly [number, number];

export const INK = {
  night: '#110f18',
  deep: '#07060b',
  paper: '#efe6d2',
  paperDim: '#b9b0a0',
  faint: '#989184',
  black: '#14111a',
  lamp: '#ffc477',
  lampHot: '#ffe7b8',
  danger: '#ff7b72',
  good: '#7fe0a8',
  coin: '#f0b429',
} as const;

const sheets = new Map<string, HTMLCanvasElement>();

/** Backing pixels per logical unit that sheets are painted for. */
let density = 1;

export const sheetDensity = (): number => density;

/** A cached drawing, painted in its own logical units at `scale`. */
export function sheet(
  key: string,
  w: number,
  h: number,
  paint: (ctx: Ctx) => void,
  scale = density
): HTMLCanvasElement {
  let canvas = sheets.get(key);
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.width = Math.ceil(w * scale);
    canvas.height = Math.ceil(h * scale);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.save();
      ctx.scale(scale, scale);
      paint(ctx);
      ctx.restore();
    }
    sheets.set(key, canvas);
  }
  return canvas;
}

const nativeWidth =
  typeof HTMLCanvasElement === 'undefined'
    ? undefined
    : Object.getOwnPropertyDescriptor(HTMLCanvasElement.prototype, 'width');

/** Device pixels per logical unit of the screen canvas. */
export function backingScale(canvas: HTMLCanvasElement): number {
  const width: unknown = nativeWidth?.get?.call(canvas);
  return typeof width === 'number' && width > 800 ? width / 800 : 1;
}

let held: { key: string; canvas: HTMLCanvasElement } | null = null;

/**
 * Everything on a screen that does not move, painted once at the screen's own
 * resolution and laid down with a single copy each frame. An upright phone's
 * page is taller than 600.
 */
export function still(ctx: Ctx, key: string, paint: (g: Ctx) => void, height = 600): void {
  const scale = backingScale(ctx.canvas);
  // High contrast paints its own copy, with the night laid heavier.
  const plate = getPlayerSettings().highContrast ? '+hc' : '';
  const full = `${key}@${scale}x${height}${plate}`;
  if (held?.key !== full) {
    const canvas = held?.canvas ?? document.createElement('canvas');
    canvas.width = Math.round(800 * scale);
    canvas.height = Math.round(height * scale);
    const g = canvas.getContext('2d', { alpha: false });
    if (g) {
      g.setTransform(scale, 0, 0, scale, 0, 0);
      paint(g);
    }
    held = { key: full, canvas };
  }
  ctx.drawImage(held.canvas, 0, 0, 800, height);
}

export interface Trim {
  x: number;
  y: number;
  w: number;
  h: number;
}

const trims = new WeakMap<HTMLCanvasElement, Trim>();

/**
 * Where a sheet actually has paint, in its own pixels. Blending a figure's
 * empty margins costs as much as blending the figure.
 */
export function trimmed(canvas: HTMLCanvasElement): Trim {
  let box = trims.get(canvas);
  if (box) return box;
  const { width, height } = canvas;
  box = { x: 0, y: 0, w: width, h: height };
  const data = canvas.getContext('2d')?.getImageData?.(0, 0, width, height)?.data;
  if (data) {
    // Walk in from each edge and stop at the first paint, not over every pixel.
    const inked = (x: number, y: number) => data[(y * width + x) * 4 + 3] >= 3;
    const row = (y: number) => {
      for (let x = 0; x < width; x++) if (inked(x, y)) return true;
      return false;
    };
    const column = (x: number, from: number, to: number) => {
      for (let y = from; y <= to; y++) if (inked(x, y)) return true;
      return false;
    };
    let top = 0;
    while (top < height && !row(top)) top++;
    if (top < height) {
      let bottom = height - 1;
      while (!row(bottom)) bottom--;
      let left = 0;
      while (!column(left, top, bottom)) left++;
      let right = width - 1;
      while (!column(right, top, bottom)) right--;
      box = { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
    }
  }
  trims.set(canvas, box);
  return box;
}

/** A sheet to paint before the frame that needs it. */
export type Job = () => void;

let soon: readonly Job[] = [];
let waiting: Job[] = [];
let restUntil = 0;

/** Sheets already asked for ahead of time are queued again, to be repainted. */
export const clearSheets = (): void => {
  sheets.clear();
  held = null;
  waiting = [...soon];
};

/** Keep queued paintings off a new screen's first frames. */
export const holdPainting = (ms = 250): void => {
  restUntil = Math.max(restUntil, performance.now() + ms);
};

/** What a screen will soon want, in place of whatever the last one asked for. */
export function paintSoon(jobs: readonly Job[]): void {
  soon = jobs;
  waiting = [...jobs];
}

/**
 * Work through them until a few milliseconds are gone. A slow painting is paid
 * off with free frames after it: several in a row would read as a struggling
 * machine, and the shell would drop the resolution and repaint everything.
 */
export function paintAhead(budget = 4): void {
  const from = performance.now();
  if (!waiting.length || from < restUntil) return;
  while (waiting.length && performance.now() - from < budget) waiting.shift()!();
  const spent = performance.now() - from;
  if (spent > 8) restUntil = from + spent * 5;
}

const settled = new WeakSet<HTMLCanvasElement>();

/**
 * A canvas may put its drawing off until first use; make it happen now. Once
 * is enough: reading one canvas back again and again moves it off the GPU.
 */
export function settle(canvas: HTMLCanvasElement): void {
  if (settled.has(canvas)) return;
  settled.add(canvas);
  canvas.getContext('2d')?.getImageData?.(0, 0, 1, 1);
}

/** Match the sheets to the screen; a change of resolution repaints them. */
export function fitSheets(canvas: HTMLCanvasElement): void {
  const scale = Math.min(2, backingScale(canvas));
  if (scale === density) return;
  density = scale;
  clearSheets();
}

export function alpha(hex: string, a: number): string {
  const p = parseInt(hex.slice(1), 16);
  return `rgba(${(p >> 16) & 255},${(p >> 8) & 255},${p & 255},${Math.max(0, Math.min(1, a))})`;
}

/**
 * A tapering brush stroke through `points`: ragged edges, a swelling belly
 * and a few dry bristle lines trailing the body.
 */
export function brush(
  ctx: Ctx,
  points: readonly Point[],
  width: number,
  color: string,
  seed = 1,
  dry = 0.6
): void {
  if (points.length < 2) return;
  const rand = createRng(seed);
  // Resample to even steps so jitter looks the same at any length.
  const even: Point[] = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1];
    const [bx, by] = points[i];
    const steps = Math.max(1, Math.round(Math.hypot(bx - ax, by - ay) / 5));
    for (let s = 1; s <= steps; s++) {
      even.push([ax + ((bx - ax) * s) / steps, ay + ((by - ay) * s) / steps]);
    }
  }
  const last = even.length - 1;
  const left: Point[] = [];
  const right: Point[] = [];
  const normals: Point[] = [];
  even.forEach(([x, y], i) => {
    const [px, py] = even[Math.max(0, i - 1)];
    const [nx, ny] = even[Math.min(last, i + 1)];
    const len = Math.hypot(nx - px, ny - py) || 1;
    const normal: Point = [-(ny - py) / len, (nx - px) / len];
    normals.push(normal);
    const t = i / last;
    const profile = Math.min(1, 0.35 + t * 5) * Math.min(1, 0.15 + (1 - t) * 2.2);
    const half = (width / 2) * profile;
    const jl = half * (1 + (rand() - 0.5) * 0.4);
    const jr = half * (1 + (rand() - 0.5) * 0.4);
    left.push([x + normal[0] * jl, y + normal[1] * jl]);
    right.push([x - normal[0] * jr, y - normal[1] * jr]);
  });
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(left[0][0], left[0][1]);
  for (const [x, y] of left) ctx.lineTo(x, y);
  for (let i = right.length - 1; i >= 0; i--)
    ctx.lineTo(right[i][0], right[i][1]);
  ctx.closePath();
  ctx.fill();
  if (dry <= 0) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.globalAlpha *= 0.55 * dry;
  ctx.lineWidth = Math.max(0.6, width * 0.07);
  for (let b = 0; b < 5; b++) {
    const off = (rand() - 0.5) * width * 1.15;
    const from = Math.floor(rand() * last * 0.5);
    const to = Math.min(last, from + Math.floor(last * (0.4 + rand() * 0.6)));
    ctx.beginPath();
    for (let i = from; i <= to; i++) {
      const x = even[i][0] + normals[i][0] * off;
      const y = even[i][1] + normals[i][1] * off;
      if (i === from) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

/** An irregular ink dab. */
export function blot(
  ctx: Ctx,
  x: number,
  y: number,
  rx: number,
  ry: number,
  color: string,
  seed = 1,
  rough = 0.12
): void {
  const rand = createRng(seed);
  const n = 22;
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = ((i % n) / n) * Math.PI * 2;
    const k = i % n === 0 ? 1 : 1 + (rand() - 0.5) * rough * 2;
    const px = x + Math.cos(a) * rx * k;
    const py = y + Math.sin(a) * ry * k;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

export function circle(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  color: string
): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

export function poly(ctx: Ctx, points: readonly Point[], color: string): void {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++)
    ctx.lineTo(points[i][0], points[i][1]);
  ctx.closePath();
  ctx.fill();
}

/** A soft round light, cached per colour and stamped at any size. */
export function glow(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  color: string,
  strength = 1
): void {
  if (r <= 0 || strength <= 0) return;
  const image = sheet(
    `glow:${color}`,
    128,
    128,
    g => {
      const gradient = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gradient.addColorStop(0, alpha(color, 0.85));
      gradient.addColorStop(0.35, alpha(color, 0.38));
      gradient.addColorStop(1, alpha(color, 0));
      g.fillStyle = gradient;
      g.fillRect(0, 0, 128, 128);
    },
    1
  );
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha *= Math.min(1, strength);
  ctx.drawImage(image, x - r, y - r, r * 2, r * 2);
  ctx.restore();
}

/** A stamp lands a little large and settles; a still page shows it settled. */
export const stampScale = (age: number): number =>
  getPlayerSettings().reducedMotion ? 1 : 1 + 0.4 * Math.max(0, 1 - Math.max(0, age) / 0.16) ** 2;

export interface Light {
  x: number;
  y: number;
  r: number;
}

let dark: HTMLCanvasElement | null = null;

/** Lay night over the rect, then let each lamp push it back. */
export function darkness(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  depth: number,
  lights: readonly Light[]
): void {
  if (!dark) dark = document.createElement('canvas');
  const tall = Math.max(600, Math.ceil(y + h));
  if (dark.width !== 800 || dark.height !== tall) {
    dark.width = 800;
    dark.height = tall;
  }
  const d = dark.getContext('2d');
  if (!d) return;
  const hole = sheet(
    'hole',
    128,
    128,
    g => {
      const gradient = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gradient.addColorStop(0, 'rgba(0,0,0,1)');
      gradient.addColorStop(0.45, 'rgba(0,0,0,0.8)');
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gradient;
      g.fillRect(0, 0, 128, 128);
    },
    1
  );
  d.globalCompositeOperation = 'source-over';
  d.clearRect(0, 0, 800, tall);
  d.fillStyle = `rgba(6,5,11,${depth})`;
  d.fillRect(x, y, w, h);
  d.globalCompositeOperation = 'destination-out';
  for (const l of lights) {
    d.drawImage(hole, l.x - l.r, l.y - l.r, l.r * 2, l.r * 2);
  }
  // Blit only the darkened part: the rest is clear and still costs fill.
  ctx.drawImage(dark, x, y, w, h, x, y, w, h);
  // High contrast: the scenery under every lamp drops back too.
  dimScenery(ctx, x, y, w, h, 0.45);
}

/** Dark rice paper: fibres, flecks and a deepening toward the edges. */
export function paper(
  key: string,
  base: string,
  seed = 3,
  height = 600
): HTMLCanvasElement {
  return sheet(height === 600 ? `paper:${key}` : `paper:${key}:${height}`, 800, height, g => {
    const rand = createRng(seed);
    g.fillStyle = base;
    g.fillRect(0, 0, 800, height);
    for (let i = 0; i < Math.round((90 * height) / 600); i++) {
      blot(
        g,
        rand() * 800,
        rand() * height,
        30 + rand() * 120,
        20 + rand() * 80,
        rand() < 0.5 ? 'rgba(255,240,215,0.012)' : 'rgba(0,0,0,0.05)',
        i + seed,
        0.3
      );
    }
    grain(g, 800, height, seed, 1);
    const mid = height / 2;
    const edge = g.createRadialGradient(400, mid - 10, height / 3, 400, mid, Math.max(540, height * 0.72));
    edge.addColorStop(0, 'rgba(0,0,0,0)');
    edge.addColorStop(1, 'rgba(0,0,0,0.62)');
    g.fillStyle = edge;
    g.fillRect(0, 0, 800, height);
  });
}

export function grain(
  ctx: Ctx,
  w: number,
  h: number,
  seed: number,
  strength: number
): void {
  const rand = createRng(seed * 7 + 1);
  const dots = Math.round((w * h) / 90);
  for (let i = 0; i < dots; i++) {
    const light = rand() < 0.55;
    ctx.fillStyle = light
      ? `rgba(255,238,205,${(0.02 + rand() * 0.07) * strength})`
      : `rgba(0,0,0,${(0.08 + rand() * 0.2) * strength})`;
    const s = rand() < 0.94 ? 1 : 2;
    ctx.fillRect(rand() * w, rand() * h, s, s);
  }
  ctx.lineWidth = 0.6;
  const fibres = Math.round((w * h) / 900);
  for (let i = 0; i < fibres; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const a = rand() * Math.PI;
    const len = 3 + rand() * 12;
    ctx.strokeStyle = `rgba(255,232,196,${(0.025 + rand() * 0.06) * strength})`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(
      x + Math.cos(a) * len * 0.5 + (rand() - 0.5) * 4,
      y + Math.sin(a) * len * 0.5 + (rand() - 0.5) * 4,
      x + Math.cos(a) * len,
      y + Math.sin(a) * len
    );
    ctx.stroke();
  }
}

/** Press paper grain into whatever a sheet has painted so far, and nowhere else. */
export function grainInto(ctx: Ctx, w: number, h: number, seed: number): void {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-atop';
  grain(ctx, w, h, seed, 1.1);
  ctx.restore();
}

export type TagTone = 'dark' | 'light' | 'lit';

/** The strip itself, painted once for each size and tone. */
export function tagSheet(w: number, h: number, tone: TagTone): HTMLCanvasElement {
  return sheet(`tag:${w}x${h}:${tone}`, w + 12, h + 12, g => {
    const rand = createRng(w * 31 + h);
    const edge: Point[] = [];
    const jag = (v: number, amount: number) => v + (rand() - 0.5) * amount;
    const across = Math.max(3, Math.round(w / 16));
    const down = Math.max(2, Math.round(h / 12));
    for (let i = 0; i <= across; i++)
      edge.push([6 + (w * i) / across, jag(6, 2.6)]);
    for (let i = 1; i <= down; i++)
      edge.push([jag(6 + w, 5), 6 + (h * i) / down]);
    for (let i = across - 1; i >= 0; i--)
      edge.push([6 + (w * i) / across, jag(6 + h, 2.6)]);
    for (let i = down - 1; i > 0; i--)
      edge.push([jag(6, 5), 6 + (h * i) / down]);
    g.save();
    g.translate(0, 3);
    poly(g, edge, 'rgba(0,0,0,0.45)');
    g.restore();
    poly(
      g,
      edge,
      tone === 'light' ? '#e6dcc4' : tone === 'lit' ? '#4a3322' : '#221d2b'
    );
    g.save();
    g.beginPath();
    edge.forEach(([px, py], i) =>
      i ? g.lineTo(px, py) : g.moveTo(px, py)
    );
    g.closePath();
    g.clip();
    grain(g, w + 12, h + 12, w + h, 0.9);
    g.restore();
    brush(
      g,
      [
        [4, h + 5],
        [6 + w * 0.5, h + 6],
        [w + 9, h + 4],
      ],
      tone === 'lit' ? 3.4 : 2.4,
      tone === 'lit'
        ? '#ffc477'
        : tone === 'light'
          ? '#2a2230'
          : 'rgba(239,230,210,0.45)',
      w + 2,
      1
    );
  });
}

/** A torn paper strip: the game's button and caption shape. */
export function tag(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  tone: TagTone = 'dark'
): void {
  ctx.drawImage(tagSheet(w, h, tone), x - 6, y - 6, w + 12, h + 12);
  if (!getPlayerSettings().highContrast) return;
  // High contrast: every slip has a firm edge, so what can be pressed shows.
  ctx.save();
  ctx.strokeStyle = tone === 'light' ? INK.black : INK.paper;
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  ctx.restore();
}

export interface TextStyle {
  size?: number;
  color?: string;
  align?: CanvasTextAlign;
  weight?: number;
  mono?: boolean;
  shadow?: boolean;
  italic?: boolean;
  /** Condense the words to fit, rather than run past this width. */
  maxWidth?: number;
  /** A dark edge all round, for words that cross the moon or a lit sky. */
  edge?: boolean;
}

export function text(
  ctx: Ctx,
  value: string,
  x: number,
  y: number,
  style: TextStyle = {}
): void {
  const {
    size = 14,
    color = INK.paper,
    align = 'left',
    weight = 600,
    mono = false,
    shadow = true,
    italic = false,
    maxWidth,
    edge = false,
  } = style;
  const font = mono ? monoFont(size, weight) : sansFont(size, weight);
  ctx.font = italic ? `italic ${font}` : font;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  if (edge && typeof ctx.strokeText === 'function') {
    ctx.strokeStyle = 'rgba(8,6,14,0.9)';
    ctx.lineWidth = Math.max(3, size * 0.2);
    ctx.lineJoin = 'round';
    ctx.strokeText(value, x, y + 0.5, maxWidth);
  } else if (shadow) {
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillText(value, x + 1, y + 1.5, maxWidth);
  }
  ctx.fillStyle = color;
  ctx.fillText(value, x, y, maxWidth);
}

const wraps = new Map<string, string[]>();

export function wrap(
  ctx: Ctx,
  value: string,
  maxWidth: number,
  size: number,
  weight = 600
): string[] {
  const key = `${size}:${weight}:${maxWidth}:${value}`;
  let lines = wraps.get(key);
  if (!lines) {
    ctx.font = sansFont(size, weight);
    lines = [];
    let line = '';
    for (const word of value.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (line && ctx.measureText(next).width > maxWidth) {
        lines.push(line);
        line = word;
      } else line = next;
    }
    if (line) lines.push(line);
    wraps.set(key, lines);
  }
  return lines;
}

export function paragraph(
  ctx: Ctx,
  value: string,
  x: number,
  y: number,
  maxWidth: number,
  style: TextStyle & { leading?: number } = {}
): number {
  const size = style.size ?? 14;
  const leading = style.leading ?? Math.round(size * 1.45);
  const lines = wrap(ctx, value, maxWidth, size, style.weight ?? 600);
  lines.forEach((line, i) => text(ctx, line, x, y + i * leading, style));
  return lines.length * leading;
}
