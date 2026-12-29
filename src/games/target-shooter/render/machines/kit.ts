// The workshop: cogs, pipes, bellows, gauges, shutters and the brass faces
// that watch you take their machines apart. Kept darker than any target.

import { dot, fill, line, poly } from '../places/shared';
import { rrect, type Ctx } from '../kit';
import type { MachineState } from './types';

export const TIMBER_HI = '#6a4028';
export const TIMBER = '#47281a';
export const TIMBER_LO = '#24120b';
export const BRONZE_HI = '#b59248';
export const BRONZE = '#80602c';
export const BRONZE_LO = '#4a3416';
export const COPPER = '#94512e';
export const IRON_HI = '#6d7488';
export const IRON = '#3d4252';
export const IRON_LO = '#22252f';

export function panel(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  edge = BRONZE_LO,
  radius = 6
): void {
  ctx.fillStyle = color;
  rrect(ctx, x, y, w, h, radius);
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = 3;
  ctx.stroke();
}

export function ringLine(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  color: string,
  width: number
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.stroke();
}

export function rivets(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  count: number,
  turn = 0
): void {
  for (let i = 0; i < count; i++) {
    const a = turn + (i / count) * Math.PI * 2;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    dot(ctx, px, py, 3, BRONZE_LO);
    dot(ctx, px - 0.8, py - 0.8, 1.4, BRONZE_HI);
  }
}

export function cog(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  teeth: number,
  angle: number,
  color = BRONZE_LO
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = color;
  ctx.beginPath();
  for (let i = 0; i < teeth * 4; i++) {
    const a = (i / (teeth * 4)) * Math.PI * 2;
    const k = i % 4 < 2 ? r : r - Math.max(5, r * 0.13);
    if (i) ctx.lineTo(Math.cos(a) * k, Math.sin(a) * k);
    else ctx.moveTo(Math.cos(a) * k, Math.sin(a) * k);
  }
  ctx.closePath();
  ctx.fill();
  // Spoke holes show the dark behind.
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    dot(
      ctx,
      Math.cos(a) * r * 0.5,
      Math.sin(a) * r * 0.5,
      r * 0.17,
      'rgba(12, 6, 10, 0.75)'
    );
  }
  ringLine(ctx, 0, 0, r * 0.74, 'rgba(255, 220, 150, 0.14)', 2);
  dot(ctx, 0, 0, r * 0.16, BRONZE);
  ctx.restore();
}

export function pipe(
  ctx: Ctx,
  points: ReadonlyArray<readonly [number, number]>,
  width: number,
  color = COPPER
): void {
  ctx.lineJoin = 'round';
  ctx.lineCap = 'butt';
  line(ctx, '#23100a', width + 4, points);
  line(ctx, color, width, points);
  line(ctx, 'rgba(255, 214, 170, 0.35)', Math.max(1.5, width * 0.22), points);
  for (const [x, y] of [points[0], points[points.length - 1]]) {
    dot(ctx, x, y, width * 0.72, BRONZE_LO);
    dot(ctx, x, y, width * 0.42, BRONZE);
  }
}

/** An accordion of leather between two boards; `squeeze` closes it. */
export function bellows(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  squeeze: number
): void {
  const tall = h * (1 - squeeze * 0.45);
  const top = y - tall;
  const folds = 4;
  ctx.fillStyle = '#5a1f28';
  ctx.beginPath();
  ctx.moveTo(x - w / 2, y);
  for (let i = 1; i <= folds * 2; i++) {
    const k = i / (folds * 2);
    ctx.lineTo(x - w / 2 + (i % 2 ? 9 : 0), y - tall * k);
  }
  for (let i = folds * 2; i >= 0; i--) {
    const k = i / (folds * 2);
    ctx.lineTo(x + w / 2 - (i % 2 ? 9 : 0), y - tall * k);
  }
  ctx.closePath();
  ctx.fill();
  for (let i = 1; i < folds; i++) {
    fill(
      ctx,
      'rgba(10, 2, 6, 0.5)',
      x - w / 2 + 6,
      y - (tall * i) / folds,
      w - 12,
      2
    );
  }
  panel(ctx, x - w / 2 - 5, top - 10, w + 10, 11, TIMBER_HI);
  panel(ctx, x - w / 2 - 5, y - 1, w + 10, 9, TIMBER);
  dot(ctx, x, top - 4, 4, BRONZE_HI);
}

export function gauge(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  value: number
): void {
  dot(ctx, x, y, r + 4, BRONZE);
  dot(ctx, x, y, r, '#c9bd9c');
  ctx.strokeStyle = '#8c2c39';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(x, y, r - 4, -0.4, 0.55);
  ctx.stroke();
  const a = Math.PI * 0.85 + Math.min(1, value) * Math.PI * 1.45;
  line(ctx, '#160b16', 2.5, [
    [x, y],
    [x + Math.cos(a) * (r - 3), y + Math.sin(a) * (r - 3)],
  ]);
  dot(ctx, x, y, 3, '#160b16');
}

/** 0 smug, 1 rattled, 2 furious, 3 beaten. */
export const moodOf = (s: MachineState): number =>
  s.ruin >= 0.999 ? 3 : s.ruin > 0.66 ? 2 : s.ruin > 0.3 ? 1 : 0;

export function eye(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  side: -1 | 1,
  s: MachineState
): void {
  dot(ctx, x, y, r + 4, TIMBER_LO);
  ringLine(ctx, x, y, r + 4, BRONZE, 3);
  const mood = moodOf(s);
  if (mood === 3) {
    ctx.strokeStyle = '#d9c9a0';
    ctx.lineWidth = Math.max(3, r * 0.24);
    ctx.beginPath();
    ctx.moveTo(x - r * 0.6, y - r * 0.6);
    ctx.lineTo(x + r * 0.6, y + r * 0.6);
    ctx.moveTo(x + r * 0.6, y - r * 0.6);
    ctx.lineTo(x - r * 0.6, y + r * 0.6);
    ctx.stroke();
  } else if (s.since < 0.22) {
    line(ctx, '#d9c9a0', Math.max(3, r * 0.22), [
      [x - r * 0.75, y - side * r * 0.2],
      [x + r * 0.75, y + side * r * 0.2],
    ]);
  } else {
    dot(ctx, x, y, r, '#e8dab2');
    const dx = s.aim.x - x;
    const dy = s.aim.y - y;
    const d = Math.hypot(dx, dy) || 1;
    const reach = Math.min(r * 0.42, d);
    const size = mood === 2 ? 0.3 : 0.46;
    const jitter = mood === 2 ? Math.sin(s.t * 31 + side) * 1.5 : 0;
    const ix = x + (dx / d) * reach + jitter;
    const iy = y + (dy / d) * reach;
    dot(ctx, ix, iy, r * size, '#2a1420');
    dot(ctx, ix - r * 0.12, iy - r * 0.12, r * 0.12, '#fff6da');
    // Heavy lids: lazy when smug, uneven when rattled.
    const lid = mood === 0 ? 0.42 : mood === 1 && side > 0 ? 0.3 : 0;
    if (lid) {
      ctx.fillStyle = BRONZE;
      ctx.beginPath();
      ctx.arc(x, y, r + 0.5, Math.PI * (1 + lid), Math.PI * (2 - lid));
      ctx.closePath();
      ctx.fill();
    }
  }
  // Brows carry the temper.
  const inner = [2, -7, 9, -4][mood];
  const outer = [-4, 3, -7, 2][mood];
  line(ctx, BRONZE_HI, Math.max(4, r * 0.3), [
    [x - side * r, y - r - 8 + inner],
    [x + side * r, y - r - 8 + outer],
  ]);
}

export function mouth(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  s: MachineState
): void {
  const mood = moodOf(s);
  ctx.lineCap = 'round';
  if (mood === 0) {
    ctx.strokeStyle = TIMBER_LO;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y - 6);
    ctx.quadraticCurveTo(x, y + w * 0.28, x + w / 2, y - 10);
    ctx.stroke();
  } else if (mood === 1) {
    ctx.strokeStyle = TIMBER_LO;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y);
    for (let i = 1; i <= 6; i++) {
      ctx.lineTo(x - w / 2 + (w * i) / 6, y + (i % 2 ? -5 : 5));
    }
    ctx.stroke();
  } else {
    const h = mood === 2 ? w * 0.3 + Math.sin(s.t * 12) * 3 : w * 0.36;
    panel(ctx, x - w / 2, y - h / 2, w, h, '#160a10', BRONZE, h / 2);
    if (mood === 2) {
      for (let i = 1; i < 5; i++) {
        const tx = x - w / 2 + (w * i) / 5;
        fill(ctx, '#c9bd9c', tx - 3, y - h / 2 + 2, 6, h * 0.3);
        fill(ctx, '#c9bd9c', tx - 3, y + h / 2 - 2 - h * 0.3, 6, h * 0.3);
      }
    } else {
      dot(ctx, x + w * 0.14, y + h * 0.2, h * 0.34, '#8c3a48');
    }
  }
  ctx.lineCap = 'butt';
}

/** A round brass mask: the whole face at once. */
export function mask(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  s: MachineState
): void {
  dot(ctx, x, y, r + 5, BRONZE_LO);
  dot(ctx, x, y, r, BRONZE);
  dot(ctx, x - r * 0.25, y - r * 0.3, r * 0.55, 'rgba(255, 226, 160, 0.13)');
  rivets(ctx, x, y, r - 5, 12, 0.2);
  eye(ctx, x - r * 0.38, y - r * 0.14, r * 0.2, -1, s);
  eye(ctx, x + r * 0.38, y - r * 0.14, r * 0.2, 1, s);
  dot(ctx, x, y + r * 0.14, r * 0.11, BRONZE_HI);
  mouth(ctx, x, y + r * 0.5, r * 0.82, s);
}

// ------------------------------------------------------------- shutters --

/** Brass leaves that close to a point. */
export function iris(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  open: number,
  front: boolean
): void {
  const R = r * 1.3;
  if (!front) {
    dot(ctx, x, y, R + 8, BRONZE);
    dot(ctx, x, y, R + 2, '#160a10');
    rivets(ctx, x, y, R + 5, 10);
    return;
  }
  if (open >= 0.98) return;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const b = ((i + 1) / 6) * Math.PI * 2;
    const m = (a + b) / 2 + open * 0.9;
    poly(ctx, i % 2 ? BRONZE : '#98743a', [
      [x + Math.cos(a) * R, y + Math.sin(a) * R],
      [
        x + Math.cos((a + b) / 2) * R * 1.04,
        y + Math.sin((a + b) / 2) * R * 1.04,
      ],
      [x + Math.cos(b) * R, y + Math.sin(b) * R],
      [x + Math.cos(m) * R * open, y + Math.sin(m) * R * open],
    ]);
    line(ctx, TIMBER_LO, 1.5, [
      [x + Math.cos(a) * R, y + Math.sin(a) * R],
      [x + Math.cos(m) * R * open, y + Math.sin(m) * R * open],
    ]);
  }
}

const archPath = (ctx: Ctx, x: number, y: number, s: number) => {
  ctx.beginPath();
  ctx.moveTo(x - s, y + s);
  ctx.lineTo(x - s, y - s * 0.3);
  ctx.quadraticCurveTo(x - s, y - s * 1.15, x, y - s * 1.2);
  ctx.quadraticCurveTo(x + s, y - s * 1.15, x + s, y - s * 0.3);
  ctx.lineTo(x + s, y + s);
  ctx.closePath();
};

/** The cuckoo's own little arched doors. */
export function archDoors(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  open: number,
  front: boolean
): void {
  const s = r * 1.32;
  if (!front) {
    archPath(ctx, x, y, s);
    ctx.fillStyle = '#140810';
    ctx.fill();
    ctx.strokeStyle = BRONZE;
    ctx.lineWidth = 5;
    ctx.stroke();
    return;
  }
  const w = s * (1 - open);
  if (w < 1) return;
  ctx.save();
  archPath(ctx, x, y, s - 2);
  ctx.clip();
  for (const side of [-1, 1]) {
    const left = side < 0 ? x - s : x + s - w;
    fill(ctx, TIMBER_HI, left, y - s * 1.3, w, s * 2.4);
    fill(
      ctx,
      TIMBER_LO,
      side < 0 ? left + w - 2 : left,
      y - s * 1.3,
      2,
      s * 2.4
    );
    if (w > 10) {
      ctx.strokeStyle = TIMBER;
      ctx.lineWidth = 3;
      ctx.strokeRect(left + 5, y - s * 0.5, w - 10, s * 1.3);
      dot(ctx, side < 0 ? left + w - 7 : left + 7, y + 4, 3, BRONZE_HI);
    }
  }
  ctx.restore();
}

/** A sliding brass cover over the mouth of an organ pipe. */
export function slide(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  open: number,
  front: boolean
): void {
  const s = r * 1.22;
  if (!front) {
    panel(ctx, x - s, y - s, s * 2, s * 2, '#140810', BRONZE_HI, 14);
    return;
  }
  const h = s * 2 * (1 - open);
  if (h < 1) return;
  panel(ctx, x - s, y - s, s * 2, h, '#98743a', BRONZE_LO, 10);
  for (let k = y - s + 9; k < y - s + h - 5; k += 11) {
    fill(ctx, TIMBER_LO, x - s + 9, k, s * 2 - 18, 3);
  }
}
