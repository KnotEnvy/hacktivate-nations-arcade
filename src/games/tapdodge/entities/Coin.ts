// ===== src/games/tapdodge/entities/Coin.ts =====
//
// Coins are currency, so they are amber and nothing else on the road is.
// They spin edge-on and back by scaling their width with cos(spin), keeping
// a bright rim at the thin point so they flash rather than vanish.

import { blink, idleTime, mark } from '@/games/shared/fx/comfort';
import { UI } from '@/games/shared/hud/canvasUi';
import { glint, lightPool } from '../systems/gleam';
import { drawStamp, makeStamp, realMatrix, stampScale } from '../systems/stamp';
import type { Rect } from '../systems/layout';

export const COIN_RADIUS = 11;

export class Coin {
  x: number;
  y: number;
  collected = false;
  private spin: number;

  constructor(x: number, y: number, phase = 0) {
    this.x = x;
    this.y = y;
    this.spin = phase;
  }

  update(dy: number, dt: number): void {
    this.y += dy;
    this.spin += dt * 4.2;
  }

  /** Pull toward a point (magnet). */
  attract(tx: number, ty: number, step: number): void {
    const dx = tx - this.x;
    const dy = ty - this.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 1) return;
    const k = Math.min(1, step / d);
    this.x += dx * k;
    this.y += dy * k;
  }

  hitbox(): Rect {
    const r = COIN_RADIUS + 2;
    return { x: this.x - r, y: this.y - r, w: r * 2, h: r * 2 };
  }

  render(ctx: CanvasRenderingContext2D): void {
    if (this.collected) return;
    const spin = idleTime(this.spin);
    if (!stampCoin(ctx, this.x, this.y, spin)) {
      paintCoin(ctx, this.x, this.y, spin);
    }
    mark(ctx, 'pickup', this.x, this.y, COIN_RADIUS + 5);
  }
}

/** How far the coin's light reaches from its middle. */
const REACH = COIN_RADIUS * 2.7;
/** A half turn looks the same as a whole one, so that is the cycle. */
const FRAMES = 32;
const FRAMES_OF = new Map<string, Array<HTMLCanvasElement | null | undefined>>();

/** The coin as one of its pre-painted spin frames. False: paint it instead. */
function stampCoin(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  spin: number
): boolean {
  const real = realMatrix(ctx);
  if (!real) return false;
  const scale = stampScale(real);
  // The glint holds steady with flashes off, so those frames differ.
  const key = `${scale}|${blink(1, 0)}`;
  let frames = FRAMES_OF.get(key);
  if (!frames) {
    if (FRAMES_OF.size >= 4) FRAMES_OF.clear();
    frames = new Array(FRAMES);
    FRAMES_OF.set(key, frames);
  }
  const turn = ((spin % Math.PI) + Math.PI) % Math.PI;
  const i = Math.min(FRAMES - 1, Math.floor((turn / Math.PI) * FRAMES));
  let art = frames[i];
  if (art === undefined) {
    const at = ((i + 0.5) / FRAMES) * Math.PI;
    art = makeStamp(-REACH, -REACH, REACH * 2, REACH * 2, scale, g =>
      paintCoin(g, 0, 0, at)
    );
    frames[i] = art;
  }
  if (!art) return false;
  drawStamp(ctx, real, art, x - REACH, y - REACH);
  return true;
}

function paintCoin(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  spin: number
): void {
  const r = COIN_RADIUS;
  const face = Math.cos(spin);
  const w = Math.max(1.6, r * Math.abs(face));
  ctx.save();
  // Its own light on the road: this is the thing to take.
  lightPool(ctx, x, y + 2, REACH, UI.coin);
  // It floats a hand above the road: the shadow is off to one side.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 7, w, r * 0.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = UI.coinDim;
  ctx.beginPath();
  ctx.ellipse(x, y, w, r, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = UI.coin;
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(1, w - 1.5), r - 1.5, 0, 0, Math.PI * 2);
  ctx.fill();
  if (Math.abs(face) > 0.35) {
    // Face-on: a struck centre, and the light on its upper rim.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.ellipse(x, y, w * 0.5, r * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 244, 214, 0.75)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(
      x,
      y,
      Math.max(0.5, w - 2.2),
      r - 2.2,
      0,
      Math.PI * 1.05,
      Math.PI * 1.75
    );
    ctx.stroke();
  } else {
    // Edge-on: a bright rim line so the coin flashes.
    ctx.fillStyle = `rgba(255, 244, 214, ${blink(0.9, 0.35)})`;
    ctx.fillRect(x - 0.8, y - r + 1, 1.6, r * 2 - 2);
  }
  // A glint off the upper rim each time the face swings round to the eye.
  const caught = Math.max(0, Math.abs(face) - 0.55) / 0.45;
  const k = blink(caught, 0.55);
  glint(ctx, x - w * 0.55, y - r * 0.62, 3 + 5.5 * k, 0.35 + 0.65 * k);
  ctx.restore();
}
