// The small moments: the putter's swing, the ball's trail, the knock off a
// rail and the words for a near miss. All of it is picture only.

import { sansFont } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { BALL_R } from '../logic/physics';
import type { Vec, Wall } from '../logic/types';
import type { Theme } from './themes';
import { lean, type GolfView } from './view';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

/** How far behind the ball the head waits for a putt of this power. */
export const backswing = (power: number): number => 34 + power * 30;

/**
 * A putter behind the ball, its shaft running toward the foot of the screen.
 * `back` is the head's distance behind the ball; negative is past it.
 */
export function drawPutter(
  ctx: Ctx,
  ball: Vec,
  angle: number,
  back: number,
  alpha: number,
  turned: boolean
): void {
  if (alpha <= 0) return;
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  // Of the two sides of the line, the shaft takes the one lower on the screen.
  const down = turned ? uy : ux;
  const side = down >= 0 ? 1 : -1;
  const px = -uy * side;
  const py = ux * side;
  const hx = ball.x - ux * back;
  const hy = ball.y - uy * back;
  const gx = hx + px * 52 - ux * 14;
  const gy = hy + py * 52 - uy * 14;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.lineCap = 'round';
  const [sx, sy] = lean(turned, 5, 7);
  ctx.strokeStyle = 'rgba(20, 10, 0, 0.22)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(hx + sx, hy + sy);
  ctx.lineTo(gx + sx * 2, gy + sy * 2);
  ctx.stroke();
  ctx.strokeStyle = '#4a4038';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(hx, hy);
  ctx.lineTo(gx, gy);
  ctx.stroke();
  ctx.strokeStyle = '#2a1e16';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(gx - px * 16 + ux * 4.5, gy - py * 16 + uy * 4.5);
  ctx.lineTo(gx, gy);
  ctx.stroke();
  ctx.translate(hx, hy);
  ctx.rotate(angle);
  ctx.fillStyle = '#5b6470';
  ctx.beginPath();
  ctx.roundRect(-5, -13, 10, 26, 4);
  ctx.fill();
  ctx.fillStyle = '#c9d2dc';
  ctx.beginPath();
  ctx.roundRect(1, -11, 3, 22, 1.5);
  ctx.fill();
  ctx.restore();
}

export interface Crumb {
  x: number;
  y: number;
  age: number;
}

const TRAIL_LIFE = 0.2;

export function ageTrail(trail: Crumb[], dt: number): void {
  for (const c of trail) c.age += dt;
  while (trail.length && trail[0].age > TRAIL_LIFE) trail.shift();
}

/** A soft streak behind a ball that is really moving. */
export function drawTrail(ctx: Ctx, trail: readonly Crumb[]): void {
  if (getPlayerSettings().reducedMotion) return;
  ctx.save();
  ctx.fillStyle = '#ffffff';
  for (const c of trail) {
    const k = 1 - c.age / TRAIL_LIFE;
    if (k <= 0) continue;
    ctx.globalAlpha = k * 0.3;
    ctx.beginPath();
    ctx.arc(c.x, c.y, BALL_R * (0.35 + k * 0.55), 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

/** The stretch of rail nearest a knock, to light for a moment. */
export interface Glint {
  a: Vec;
  b: Vec;
  r: number;
  age: number;
}

const GLINT_LIFE = 0.28;

export function glintAt(walls: readonly Wall[], x: number, y: number): Glint | null {
  let found: Glint | null = null;
  let near = Infinity;
  for (const wall of walls) {
    const dx = wall.b.x - wall.a.x;
    const dy = wall.b.y - wall.a.y;
    const len = Math.hypot(dx, dy);
    if (!len) continue;
    const t = Math.max(0, Math.min(len, ((x - wall.a.x) * dx + (y - wall.a.y) * dy) / len));
    const cx = wall.a.x + (dx * t) / len;
    const cy = wall.a.y + (dy * t) / len;
    const d = Math.hypot(x - cx, y - cy);
    if (d >= near) continue;
    near = d;
    const from = Math.max(0, t - 38);
    const to = Math.min(len, t + 38);
    found = {
      a: { x: wall.a.x + (dx * from) / len, y: wall.a.y + (dy * from) / len },
      b: { x: wall.a.x + (dx * to) / len, y: wall.a.y + (dy * to) / len },
      r: wall.r,
      age: 0,
    };
  }
  return found;
}

export function drawGlint(ctx: Ctx, glint: Glint, theme: Theme): void {
  const k = 1 - glint.age / GLINT_LIFE;
  if (k <= 0 || !getPlayerSettings().flashes) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (const [width, color, alpha] of [
    [glint.r * 2 + 8, theme.railLight, 0.4],
    [glint.r, '#ffffff', 0.9],
  ] as const) {
    ctx.globalAlpha = k * alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(glint.a.x, glint.a.y);
    ctx.lineTo(glint.b.x, glint.b.y);
    ctx.stroke();
  }
  ctx.restore();
}

/** A word or two under a spot on the course (clear of the flag), level on the canvas. */
export function drawCallout(ctx: Ctx, view: GolfView, at: Vec, words: string, left: number): void {
  if (left <= 0) return;
  const p = view.at(at.x, at.y);
  const size = view.tall ? 48 : 28;
  const drop = getPlayerSettings().reducedMotion ? 0 : Math.max(0, left - 0.9) * 40;
  ctx.save();
  ctx.font = sansFont(size, 900);
  const w = ctx.measureText(words).width;
  const x = Math.max(w / 2 + 14, Math.min(786 - w / 2, p.x));
  const y = Math.min(view.deck - size, p.y + size * 0.9 + 14 * view.s + drop);
  ctx.globalAlpha = Math.min(1, left * 3);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.24;
  ctx.strokeStyle = '#3a2716';
  ctx.strokeText(words, x, y);
  ctx.fillStyle = '#fff3c4';
  ctx.fillText(words, x, y);
  ctx.restore();
}
