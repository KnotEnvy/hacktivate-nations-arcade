// Each pose is painted once, at the screen's own pixel size, then copied 1:1.
// The bake is where the whole cast is lit alike: a soot keyline all round, the
// floor's flame on the front and top edges, shade on the back and underside.

import { Act, Figure, INK, Pen, pose } from './pen';

export interface Look {
  act: Act;
  f: number;
  facing?: 1 | -1;
  /** The flame colour that catches the lit edge. */
  rim?: string;
  /** A second, coloured outline: elites. */
  ring?: string;
  flash?: boolean;
  /** A wash of colour over the whole body: a wound. */
  tint?: string;
  /** 0..3 once fallen. */
  dead?: number;
  armed?: boolean;
  /** High contrast: a pale line outside the dark one. */
  contrast?: boolean;
  /** Drawn larger than life, for portraits. */
  scale?: number;
}

interface Sprite {
  canvas: HTMLCanvasElement;
  /** Where the feet are, in the canvas. */
  ox: number;
  oy: number;
}

const DEFAULT_RIM = '#ffb45a';
/** Pixels of art held at once (4 bytes each); the oldest poses go first. */
const BUDGET = 14_000_000;
const cache = new Map<string, Sprite>();
let held = 0;
const scratch: HTMLCanvasElement[] = [];

type Surface = [HTMLCanvasElement, CanvasRenderingContext2D];

function surface(slot: number, w: number, h: number): Surface {
  const canvas = (scratch[slot] ??= document.createElement('canvas'));
  canvas.width = w; // also clears it and resets the context
  canvas.height = h;
  return [canvas, canvas.getContext('2d')!];
}

/** A copy of `source`'s shape in one colour. */
function tinted(slot: number, source: HTMLCanvasElement, color: string): HTMLCanvasElement {
  const [canvas, g] = surface(slot, source.width, source.height);
  g.drawImage(source, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

/** The pixels of `source` with nothing beside them on the (dx, dy) side. */
function edge(source: HTMLCanvasElement, dx: number, dy: number, color: string): HTMLCanvasElement {
  const [canvas, g] = surface(2, source.width, source.height);
  g.drawImage(source, 0, 0);
  g.globalCompositeOperation = 'destination-out';
  g.drawImage(source, -dx, -dy);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

function around(g: CanvasRenderingContext2D, shape: HTMLCanvasElement, r: number): void {
  const d = Math.max(1, Math.round(r * 0.72));
  for (const [x, y] of [[r, 0], [-r, 0], [0, r], [0, -r], [d, d], [-d, d], [d, -d], [-d, -d]]) {
    g.drawImage(shape, x, y);
  }
}

/** How a body goes down, set on the context before it is painted. */
function fall(g: CanvasRenderingContext2D, figure: Figure, dead: number): void {
  const p = (dead + 1) / 4;
  if (figure.death === 'topple') {
    g.translate(0, -p * 5);
    g.rotate(-p * 1.45);
  } else if (figure.death === 'melt') {
    g.scale(1 + 0.6 * p, 1 - 0.74 * p);
  } else if (figure.death === 'fall') {
    const mid = -figure.h * 0.4;
    g.translate(0, mid * (1 - p));
    g.rotate(p * 2.1);
    g.translate(0, -mid * (1 - p * 0.5));
  } else {
    g.scale(1 + 0.75 * p, 1 + 0.45 * p);
    g.globalAlpha = 1 - 0.7 * p;
  }
}

/** Room a figure needs, including where it lands when it falls. */
function room(figure: Figure, dead: number | undefined): { left: number; right: number; up: number; down: number } {
  const { w, h } = figure;
  const d = figure.d ?? 4;
  if (dead === undefined) return { left: w, right: w, up: h, down: d };
  if (figure.death === 'topple') return { left: h + 6, right: w, up: h, down: w };
  if (figure.death === 'fall') return { left: h, right: h, up: h + 8, down: d + 16 };
  return { left: w * 1.65, right: w * 1.65, up: h * 1.3, down: d + 6 };
}

function bake(figure: Figure, look: Look, k: number): Sprite {
  const facing = look.facing ?? 1;
  const raw = figure.raw === true;
  const pad = raw ? 1 : Math.ceil(3.4 * k);
  const box = room(figure, look.dead);
  const left = facing > 0 ? box.left : box.right;
  const right = facing > 0 ? box.right : box.left;
  const ox = pad + Math.ceil(left * k);
  const oy = pad + Math.ceil(box.up * k);
  const w = ox + Math.ceil(right * k) + pad;
  const h = oy + Math.ceil(box.down * k) + pad;

  const [sheet, b] = surface(0, w, h);
  b.setTransform(k * facing, 0, 0, k, ox, oy);
  if (look.dead !== undefined) fall(b, figure, look.dead);
  const posed = pose(look.act, look.f);
  posed.armed = look.armed !== false;
  const pen = new Pen(b);
  figure.paint(pen, posed);

  // Cut to what was drawn: every empty pixel would be blended on every frame.
  const cut = trim(pen, b.getTransform(), w, h);
  const cw = cut.w + pad * 2;
  const ch = cut.h + pad * 2;
  const [body, c] = surface(3, cw, ch);
  c.drawImage(sheet, cut.x, cut.y, cut.w, cut.h, pad, pad, cut.w, cut.h);
  const fx = ox - cut.x + pad;
  const fy = oy - cut.y + pad;

  const canvas = document.createElement('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const g = canvas.getContext('2d')!;
  if (raw) {
    g.drawImage(body, 0, 0);
    return { canvas, ox: fx, oy: fy };
  }

  const line = Math.max(1, Math.round(1.15 * k));
  if (look.ring) around(g, tinted(1, body, look.ring), line + Math.max(1, Math.round(1.3 * k)));
  else if (look.contrast) around(g, tinted(1, body, '#ffffff'), line + Math.max(1, Math.round(0.9 * k)));
  around(g, tinted(1, body, INK.soot), line);
  g.drawImage(body, 0, 0);

  const lip = Math.max(1, Math.round(1.05 * k));
  g.globalAlpha = 0.72;
  g.drawImage(edge(body, lip * facing, -lip, look.rim ?? DEFAULT_RIM), 0, 0);
  g.globalAlpha = 0.45;
  g.drawImage(edge(body, -lip * facing, lip, '#140626'), 0, 0);
  if (look.tint) {
    g.globalAlpha = 0.5;
    g.drawImage(tinted(1, body, look.tint), 0, 0);
  }
  if (look.flash) {
    g.globalAlpha = 0.85;
    g.drawImage(tinted(1, body, '#ffffff'), 0, 0);
  }
  g.globalAlpha = 1;
  return { canvas, ox: fx, oy: fy };
}

/** The painted box in canvas pixels, from the pen's own bounds. */
function trim(pen: Pen, m: DOMMatrix, w: number, h: number): { x: number; y: number; w: number; h: number } {
  if (pen.left > pen.right) return { x: 0, y: 0, w, h };
  const xs: number[] = [];
  const ys: number[] = [];
  for (const [x, y] of [[pen.left, pen.top], [pen.right, pen.top], [pen.left, pen.bottom], [pen.right, pen.bottom]]) {
    xs.push(m.a * x + m.c * y + m.e);
    ys.push(m.b * x + m.d * y + m.f);
  }
  const x = Math.max(0, Math.floor(Math.min(...xs)) - 1);
  const y = Math.max(0, Math.floor(Math.min(...ys)) - 1);
  return {
    x,
    y,
    w: Math.max(1, Math.min(w, Math.ceil(Math.max(...xs)) + 1) - x),
    h: Math.max(1, Math.min(h, Math.ceil(Math.max(...ys)) + 1) - y),
  };
}

/** The real pixel transform, past any wrapping; null on a stand-in context. */
function pixels(ctx: CanvasRenderingContext2D): DOMMatrix | null {
  if (typeof CanvasRenderingContext2D === 'undefined' || !(ctx instanceof CanvasRenderingContext2D)) return null;
  return CanvasRenderingContext2D.prototype.getTransform.call(ctx);
}

/**
 * Stand a figure with its feet at (x, y). A stand-in context (no pixels to
 * copy) gets the shapes drawn straight onto it instead.
 */
export function stamp(ctx: CanvasRenderingContext2D, figure: Figure, x: number, y: number, look: Look): void {
  const m = pixels(ctx);
  const zoom = look.scale ?? 1;
  if (!m || m.b || m.c || !(m.a > 0)) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale((look.facing ?? 1) * zoom, zoom);
    const posed = pose(look.act, look.f);
    posed.armed = look.armed !== false;
    figure.paint(new Pen(ctx), posed);
    ctx.restore();
    return;
  }
  const k = Math.round(m.a * zoom * 1000) / 1000;
  const key = `${figure.id}|${look.act}${look.f}|${look.facing ?? 1}|${k}|${look.rim ?? ''}|${look.ring ?? ''}|${look.tint ?? ''}|${look.flash ? 1 : 0}${look.contrast ? 1 : 0}${look.armed === false ? 1 : 0}|${look.dead ?? ''}`;
  let sprite = cache.get(key);
  if (!sprite) {
    sprite = bake(figure, look, k);
    cache.set(key, sprite);
    held += sprite.canvas.width * sprite.canvas.height;
    for (const [old, s] of cache) {
      if (held <= BUDGET || old === key) break;
      cache.delete(old);
      held -= s.canvas.width * s.canvas.height;
    }
  }
  const left = Math.round(m.a * x + m.e) - sprite.ox;
  const top = Math.round(m.d * y + m.f) - sprite.oy;
  // Straight onto whole device pixels, past the world transform: a plain copy
  // costs a third less than the same blit through a scaled one.
  const set = CanvasRenderingContext2D.prototype.setTransform as (this: CanvasRenderingContext2D, ...matrix: number[]) => void;
  set.call(ctx, 1, 0, 0, 1, 0, 0);
  ctx.drawImage(sprite.canvas, left, top);
  set.call(ctx, m.a, m.b, m.c, m.d, m.e, m.f);
}
