// Ink-wash anatomy: washed shapes with brush-weight edges, sleeves that bend at
// the elbow, hands with thumbs, faces, and the lantern light laid over it all.

import { createRng } from '@/games/shared/fx/juice';
import { blot, brush, grain, type Ctx, type Point } from './paint';

export const LINE = '#0d0a12';

export type Mood = 'calm' | 'fierce' | 'hurt' | 'glad';

/** The soft curve through a ring (or run) of points, sampled finely. */
export function curve(points: readonly Point[], closed: boolean, step = 6): Point[] {
  const n = points.length;
  if (n < 3) return [...points];
  const mid = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const out: Point[] = [];
  const bend = (from: Point, ctrl: Point, to: Point) => {
    for (let s = 0; s < step; s++) {
      const t = s / step;
      const u = 1 - t;
      out.push([
        u * u * from[0] + 2 * u * t * ctrl[0] + t * t * to[0],
        u * u * from[1] + 2 * u * t * ctrl[1] + t * t * to[1],
      ]);
    }
  };
  if (closed) {
    for (let i = 0; i < n; i++) {
      const p = points[i];
      bend(mid(points[(i + n - 1) % n], p), p, mid(p, points[(i + 1) % n]));
    }
    out.push(out[0]);
  } else {
    let from = points[0];
    for (let i = 1; i < n - 1; i++) {
      const to = i === n - 2 ? points[n - 1] : mid(points[i], points[i + 1]);
      bend(from, points[i], to);
      from = to;
    }
    out.push(points[n - 1]);
  }
  return out;
}

export function path(ctx: Ctx, points: readonly Point[]): void {
  ctx.beginPath();
  points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.closePath();
}

export function shape(ctx: Ctx, points: readonly Point[], color: string): void {
  path(ctx, curve(points, true));
  ctx.fillStyle = color;
  ctx.fill();
}

/** A brush line following the curve through `points`. */
export function stroke(
  ctx: Ctx,
  points: readonly Point[],
  width: number,
  color: string = LINE,
  seed = 1,
  dry = 0
): void {
  brush(ctx, curve(points, false), width, color, seed, dry);
}

export interface Wash {
  seed: number;
  folds?: Point[][];
  /** Width of the edge; 0 leaves the shape soft. */
  line?: number;
  /** Light comes from this side of the figure. */
  lamp?: 1 | -1;
  /** How deep the shadow side falls, 0 to 1. */
  shade?: number;
  /** How much pigment pools in the wash; skin wants little. */
  pool?: number;
}

/**
 * A garment or limb as an ink painter would lay it: flat colour, pooled
 * pigment, shade away from the lamp, then an edge that is heavy in shadow and
 * light where the light falls.
 */
export function wash(ctx: Ctx, points: readonly Point[], color: string, o: Wash): void {
  const outline = curve(points, true);
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of outline) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const w = maxX - minX;
  const h = maxY - minY;
  const lamp = o.lamp ?? 1;
  const rand = createRng(o.seed * 13 + 5);
  ctx.save();
  path(ctx, outline);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.clip();
  const pools = Math.round(6 * (o.pool ?? 1));
  for (let i = 0; i < pools; i++) {
    blot(
      ctx,
      minX + rand() * w,
      minY + rand() * h,
      2 + rand() * w * 0.28,
      3 + rand() * h * 0.22,
      rand() < 0.62 ? 'rgba(6,3,16,0.2)' : 'rgba(255,242,224,0.09)',
      o.seed + i,
      0.4
    );
  }
  const g = ctx.createLinearGradient(lamp > 0 ? minX : maxX, 0, lamp > 0 ? maxX : minX, 0);
  g.addColorStop(0, `rgba(8,5,22,${0.62 * (o.shade ?? 1)})`);
  g.addColorStop(0.55, 'rgba(8,5,22,0)');
  g.addColorStop(1, 'rgba(255,184,104,0.24)');
  ctx.fillStyle = g;
  ctx.fillRect(minX - 1, minY - 1, w + 2, h + 2);
  o.folds?.forEach((fold, i) => stroke(ctx, fold, 2.6, 'rgba(9,5,20,0.62)', o.seed + 40 + i, 0.8));
  ctx.restore();

  const width = o.line ?? 2.4;
  if (width <= 0) return;
  brush(ctx, outline, width * 0.55, LINE, o.seed + 1, 0);
  // Weight the side turned from the lamp, and the underside.
  const cx = (minX + maxX) / 2;
  let run: Point[] = [];
  const flush = () => {
    if (run.length > 3) brush(ctx, run, width * 1.35, LINE, o.seed + 2, 0.35);
    run = [];
  };
  for (const p of outline) {
    if ((p[0] - cx) * lamp < -w * 0.18 || p[1] > maxY - h * 0.08) run.push(p);
    else flush();
  }
  flush();
}

// --- limbs -------------------------------------------------------------------

/** Where the joint sits between `a` and `b` with bones of these lengths. */
export function joint(a: Point, b: Point, first: number, second: number, side: 1 | -1): Point {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const d = Math.max(1, Math.min(first + second - 0.5, Math.hypot(dx, dy)));
  const along = (first * first - second * second + d * d) / (2 * d);
  const out = Math.sqrt(Math.max(0, first * first - along * along)) * side;
  const ux = dx / (Math.hypot(dx, dy) || 1);
  const uy = dy / (Math.hypot(dx, dy) || 1);
  return [a[0] + ux * along - uy * out, a[1] + uy * along + ux * out];
}

export function hand(ctx: Ctx, at: Point, angle: number, size: number, skin: string, seed: number): void {
  ctx.save();
  ctx.translate(at[0], at[1]);
  ctx.rotate(angle);
  const s = size;
  wash(
    ctx,
    [[-s * 0.2, -s * 0.48], [s * 0.7, -s * 0.52], [s * 1.25, -s * 0.18], [s * 1.18, s * 0.36], [s * 0.5, s * 0.55], [-s * 0.2, s * 0.42]],
    skin,
    { seed, line: 1.3, pool: 0.3, shade: 0.6 }
  );
  stroke(ctx, [[s * 0.2, -s * 0.35], [s * 0.65, -s * 0.8], [s * 1.0, -s * 0.66]], s * 0.34, skin, seed + 1);
  stroke(ctx, [[s * 0.2, -s * 0.46], [s * 0.66, -s * 0.94], [s * 1.04, -s * 0.72]], 1, LINE, seed + 2);
  stroke(ctx, [[s * 0.72, -s * 0.1], [s * 1.2, -s * 0.02]], 0.9, LINE, seed + 3);
  stroke(ctx, [[s * 0.7, s * 0.2], [s * 1.14, s * 0.2]], 0.9, LINE, seed + 4);
  ctx.restore();
}

export interface Arm {
  shoulder: Point;
  wrist: Point;
  /** Upper arm and forearm lengths. */
  bones: [number, number];
  elbow: 1 | -1;
  /** Sleeve width at the shoulder and at the cuff, and how far cloth hangs. */
  width: number;
  cuff: number;
  droop: number;
  color: string;
  skin: string;
  grip?: number;
  seed: number;
}

/** A shade lighter, for the parts that stand nearest the light. */
export function lift(hex: string, k: number): string {
  const p = parseInt(hex.slice(1), 16);
  const up = (v: number) => Math.round(v + (255 - v) * k);
  return `rgb(${up((p >> 16) & 255)},${up((p >> 8) & 255)},${up(p & 255)})`;
}

/** A sleeve through the elbow with a hanging cuff, and the hand past it. */
export function arm(ctx: Ctx, a: Arm): void {
  const e = joint(a.shoulder, a.wrist, a.bones[0], a.bones[1], a.elbow);
  const normal = (p: Point, q: Point): Point => {
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    const n: Point = [-(q[1] - p[1]) / len, (q[0] - p[0]) / len];
    return n[1] > 0 ? [-n[0], -n[1]] : n;
  };
  const n1 = normal(a.shoulder, e);
  const n2 = normal(e, a.wrist);
  const mix: Point = [(n1[0] + n2[0]) / 2, (n1[1] + n2[1]) / 2];
  const at = (p: Point, n: Point, k: number, dy = 0): Point => [p[0] + n[0] * k, p[1] + n[1] * k + dy];
  const forearm = Math.atan2(a.wrist[1] - e[1], a.wrist[0] - e[0]);
  const cap = at(a.shoulder, n1, a.width * 0.5);
  const top = [cap, at(e, mix, a.width * 0.5), at(a.wrist, n2, a.cuff * 0.42)];
  const cuffEnd = at(a.wrist, n2, -a.cuff * 0.55, a.droop);
  const under = [cuffEnd, at(e, mix, -a.width * 0.5, a.droop * 0.55), at(a.shoulder, n1, -a.width * 0.45)];
  wash(
    ctx,
    [...top, top[2], at(a.wrist, n2, -a.cuff * 0.3, a.droop * 0.5), ...under],
    a.color,
    { seed: a.seed, line: 0, shade: 0.3, pool: 0.5, folds: [[at(e, mix, 0), at(a.wrist, n2, -a.cuff * 0.2, a.droop * 0.5)]] }
  );
  stroke(ctx, [at(e, mix, a.width * 0.5), top[2], at(a.wrist, n2, -a.cuff * 0.3, a.droop * 0.5), cuffEnd], 2.2, LINE, a.seed + 2);
  stroke(ctx, [under[0], under[1], [(under[1][0] + under[2][0]) / 2, (under[1][1] + under[2][1]) / 2]], 2.8, LINE, a.seed + 3);
  stroke(ctx, [at(a.shoulder, n1, a.width * 0.36), at(e, mix, a.width * 0.5), top[2]], 1.6, LINE, a.seed + 4);
  hand(ctx, a.wrist, forearm, a.grip ?? 6.5, a.skin, a.seed + 9);
}

// --- heads and faces ---------------------------------------------------------

/** Skull, cheek and a chin that juts the way the figure faces. */
export function headShape(x: number, y: number, r: number, jaw = 1): Point[] {
  return (
    [
      [0, -1], [-0.76, -0.72], [-0.96, -0.08], [-0.76, 0.5], [-0.3, 0.84 * jaw],
      [0.3, 1.06 * jaw], [0.72, 0.72 * jaw], [0.9, 0.22], [0.86, -0.42], [0.56, -0.86],
    ] as Point[]
  ).map(([px, py]) => [x + px * r, y + py * r]);
}

export function face(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  mood: Mood,
  o: { brow: string; detail?: boolean; old?: boolean; seed: number }
): void {
  const p = (dx: number, dy: number): Point => [x + dx * r, y + dy * r];
  const detail = o.detail === true;
  const closed = mood === 'hurt' || mood === 'glad';
  // The far eye is foreshortened.
  for (const [cx, w] of [[0.08, 0.2], [0.6, 0.14]] as const) {
    if (closed) {
      const rise = mood === 'glad' ? -0.14 : 0.12;
      stroke(ctx, [p(cx - w, 0), p(cx, rise), p(cx + w, 0)], r * 0.11, LINE, o.seed + 3);
      continue;
    }
    const open = mood === 'fierce' ? 0.07 : 0.11;
    stroke(ctx, [p(cx - w, -0.01), p(cx, -open), p(cx + w, -0.04)], r * (detail ? 0.1 : 0.14), LINE, o.seed + 4);
    ctx.fillStyle = LINE;
    ctx.beginPath();
    ctx.ellipse(x + (cx + 0.04) * r, y + 0.03 * r, r * 0.085, r * (mood === 'fierce' ? 0.08 : 0.11), 0, 0, Math.PI * 2);
    ctx.fill();
    if (detail) {
      ctx.fillStyle = 'rgba(255,224,180,0.85)';
      ctx.beginPath();
      ctx.arc(x + (cx + 0.07) * r, y - 0.005 * r, r * 0.028, 0, Math.PI * 2);
      ctx.fill();
      stroke(ctx, [p(cx - w * 0.8, 0.13), p(cx, 0.17), p(cx + w * 0.8, 0.12)], r * 0.025, 'rgba(60,30,30,0.6)', o.seed + 5);
    }
  }
  // Brows carry most of the feeling.
  const inner = mood === 'fierce' ? 0.14 : mood === 'hurt' ? -0.14 : mood === 'glad' ? -0.04 : 0.01;
  stroke(ctx, [p(-0.2, -0.3 - inner * 0.4), p(0.06, -0.35), p(0.34, -0.3 + inner)], r * 0.13, o.brow, o.seed + 1);
  stroke(ctx, [p(0.48, -0.31 + inner), p(0.64, -0.36), p(0.82, -0.31 - inner * 0.4)], r * 0.11, o.brow, o.seed + 2);
  stroke(ctx, [p(0.56, 0.02), p(0.74, 0.3), p(0.56, 0.37)], r * (detail ? 0.055 : 0.08), 'rgba(48,24,26,0.8)', o.seed + 6);
  if (mood === 'glad') {
    shape(ctx, [p(0.22, 0.55), p(0.46, 0.57), p(0.68, 0.52), p(0.46, 0.76)], '#4a1c22');
    stroke(ctx, [p(0.18, 0.53), p(0.46, 0.6), p(0.72, 0.49)], r * 0.08, LINE, o.seed + 7);
  } else if (mood === 'hurt') {
    shape(ctx, [p(0.3, 0.6), p(0.46, 0.55), p(0.6, 0.62), p(0.46, 0.74)], '#3a141a');
  } else {
    const turn = mood === 'fierce' ? 0.08 : -0.01;
    stroke(ctx, [p(0.25, 0.6 + turn), p(0.45, 0.58), p(0.66, 0.6 + turn * 0.5)], r * 0.09, LINE, o.seed + 7);
    if (detail) stroke(ctx, [p(0.34, 0.72), p(0.46, 0.74), p(0.57, 0.71)], r * 0.045, 'rgba(140,60,56,0.55)', o.seed + 8);
  }
  blot(ctx, x + 0.18 * r, y + 0.34 * r, r * 0.22, r * 0.14, 'rgba(204,84,66,0.2)', o.seed + 9, 0.3);
  if (o.old) {
    stroke(ctx, [p(-0.02, 0.22), p(0.14, 0.27)], r * 0.035, 'rgba(70,40,34,0.6)', o.seed + 10);
    stroke(ctx, [p(0.72, 0.46), p(0.78, 0.66)], r * 0.035, 'rgba(70,40,34,0.6)', o.seed + 11);
    stroke(ctx, [p(0.12, -0.56), p(0.6, -0.6)], r * 0.03, 'rgba(70,40,34,0.45)', o.seed + 12);
  }
}

export function ear(ctx: Ctx, x: number, y: number, r: number, skin: string, seed: number): void {
  blot(ctx, x - 0.32 * r, y + 0.1 * r, r * 0.12, r * 0.19, skin, seed, 0.08);
  stroke(ctx, [[x - 0.28 * r, y - 0.08 * r], [x - 0.42 * r, y + 0.06 * r], [x - 0.32 * r, y + 0.27 * r]], r * 0.06, 'rgba(40,20,22,0.75)', seed);
}

// --- finishing ---------------------------------------------------------------

/**
 * Over a finished figure: ink bleeding into the paper behind it, a warm rim
 * where the lantern catches its edge, and paper grain.
 */
export function finish(
  ctx: Ctx,
  side: 1 | -1,
  o: { seed: number; px: number; rim?: string; bleed?: boolean }
): void {
  const canvas = ctx.canvas;
  const { width, height } = canvas;
  const { px } = o;
  const copy = document.createElement('canvas');
  copy.width = width;
  copy.height = height;
  const t = copy.getContext('2d');
  if (!t) return;

  t.drawImage(canvas, 0, 0);
  t.globalCompositeOperation = 'source-in';
  t.fillStyle = o.rim ?? '#ffb562';
  t.fillRect(0, 0, width, height);
  t.globalCompositeOperation = 'destination-out';
  t.drawImage(canvas, -side * Math.max(2, px * 1.9), Math.max(1, px * 0.9));

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.globalAlpha = 0.85;
  ctx.drawImage(copy, 0, 0);
  ctx.globalAlpha = 1;
  grain(ctx, width, height, o.seed, 1);

  if (o.bleed !== false) {
    t.globalCompositeOperation = 'source-over';
    t.clearRect(0, 0, width, height);
    t.drawImage(canvas, 0, 0);
    t.globalCompositeOperation = 'source-in';
    t.fillStyle = '#07050d';
    t.fillRect(0, 0, width, height);
    ctx.globalCompositeOperation = 'destination-over';
    ctx.globalAlpha = 0.22;
    const d = Math.max(2, px * 2.2);
    for (const [dx, dy] of [[-d, 0], [d, 0], [0, -d], [-d, d], [d, d]]) ctx.drawImage(copy, dx, dy);
  }
  ctx.restore();
}
