// The ball: a painted sphere with finger holes and swirl marks that really roll.

import { BALLS, type BallId } from '../content/balls';
import { BALL_R, type Ball } from '../logic/physics';
import { makeLayer, project, type Ctx } from './camera';

const SIZE = 128;
const sprites = new Map<BallId, HTMLCanvasElement | null>();

function sphere(id: BallId): HTMLCanvasElement | null {
  let art = sprites.get(id);
  if (art !== undefined) return art;
  const layer = makeLayer(SIZE, SIZE, 1);
  if (layer) {
    const { ctx } = layer;
    const [base, dark, light] = BALLS[id].colors;
    const fill = ctx.createRadialGradient(SIZE * 0.36, SIZE * 0.3, 4, SIZE / 2, SIZE / 2, SIZE / 2);
    fill.addColorStop(0, light);
    fill.addColorStop(0.35, base);
    fill.addColorStop(1, dark);
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(SIZE / 2, SIZE / 2, SIZE / 2 - 1, 0, Math.PI * 2);
    ctx.fill();
  }
  art = layer?.canvas ?? null;
  sprites.set(id, art);
  return art;
}

type Vec3 = [number, number, number];
const unit = (x: number, y: number, z: number): Vec3 => {
  const d = Math.hypot(x, y, z);
  return [x / d, y / d, z / d];
};
const HOLES: Vec3[] = [unit(0.22, 0.95, -0.2), unit(-0.2, 0.96, -0.12), unit(0, 0.82, -0.56)];
const SWIRLS: Vec3[] = [unit(1, 0.2, 0.3), unit(-0.8, -0.3, 0.6), unit(0.2, -1, -0.3), unit(-0.3, 0.3, 1), unit(0.6, -0.5, -0.8)];

/** `p` turned about the unit axis `k`. */
function turn(p: Vec3, k: Vec3, angle: number): Vec3 {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const dot = (p[0] * k[0] + p[1] * k[1] + p[2] * k[2]) * (1 - c);
  return [
    p[0] * c + (k[1] * p[2] - k[2] * p[1]) * s + k[0] * dot,
    p[1] * c + (k[2] * p[0] - k[0] * p[2]) * s + k[1] * dot,
    p[2] * c + (k[0] * p[1] - k[1] * p[0]) * s + k[2] * dot,
  ];
}

/** Draws a ball of screen radius `r` turned by `angle` about `axis`. */
export function paintBall(ctx: Ctx, id: BallId, cx: number, cy: number, r: number, angle = 0, axis: Vec3 = [1, 0, 0]): void {
  const art = sphere(id);
  if (art) ctx.drawImage(art, cx - r, cy - r, r * 2, r * 2);
  const marks = (points: Vec3[], draw: (size: number) => void, size: number) => {
    for (const home of points) {
      const p = turn(home, axis, angle);
      // Only the side facing the bowler shows.
      const facing = p[1] * 0.28 - p[2] * 0.96;
      if (facing < 0.08) continue;
      ctx.save();
      ctx.translate(cx + p[0] * r * 0.9, cy - (p[1] * 0.96 + p[2] * 0.28) * r * 0.9);
      ctx.rotate(Math.atan2(-p[1], p[0]));
      ctx.scale(Math.max(0.25, facing), 1);
      draw(size);
      ctx.restore();
    }
  };
  ctx.fillStyle = BALLS[id].colors[2];
  ctx.globalAlpha = 0.34;
  marks(SWIRLS, s => {
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 0.55, s * 1.35, 0.5, 0, Math.PI * 2);
    ctx.fill();
  }, r * 0.26);
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(12,6,4,0.88)';
  marks(HOLES, s => {
    ctx.beginPath();
    ctx.arc(0, 0, s, 0, Math.PI * 2);
    ctx.fill();
  }, r * 0.13);
}

export function drawBall(ctx: Ctx, ball: Ball, gloss: number): void {
  if (ball.z > 790) return;
  const dip = ball.gutter ? -2.2 : 0;
  const at = project(ball.x, BALL_R + dip, ball.z);
  const r = BALL_R * at.s;
  const floor = project(ball.x, dip, ball.z);
  if (!ball.gutter && gloss > 0.05) {
    const mirror = project(ball.x, -BALL_R, ball.z);
    ctx.globalAlpha = 0.2 * gloss;
    const art = sphere(ball.id);
    if (art) ctx.drawImage(art, mirror.x - r, mirror.y - r, r * 2, r * 2);
    ctx.globalAlpha = 1;
  }
  ctx.fillStyle = 'rgba(40,18,5,0.36)';
  ctx.beginPath();
  ctx.ellipse(floor.x, floor.y, r, r * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();
  const speed = Math.hypot(ball.vx, ball.vz) || 1;
  // Rolling forward, tipped by the side spin.
  const axis = unit(ball.vz / speed, ball.spin * 0.5, -ball.vx / speed + ball.spin * 0.6);
  paintBall(ctx, ball.id, at.x, at.y, r, ball.travel / (BALL_R * 1.9), axis);
}
