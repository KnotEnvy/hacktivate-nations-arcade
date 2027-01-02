// What makes a hit feel like one: pins thrown into the air, the crack where the
// ball meets them, the track the ball leaves and the house lamps for a strike.
// All of it is drawing only; the pin physics never sees it.

import { blink } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { BALLS } from '../content/balls';
import { BALL_R, type Ball, type Pin } from '../logic/physics';
import { star } from '../ui/paint';
import { project, type Ctx } from './camera';
import { enterWall, MASK_BOTTOM, type View } from './view';

/** Pins knocked harder than this leave the deck, in inches a second. */
const AIRBORNE = 45;

export class Hops {
  private seen = new WeakMap<Pin, { age: number; long: number; high: number }>();

  /** Notes pins the moment they are struck, and times those in the air. */
  watch(pins: readonly Pin[], dt: number): void {
    for (const pin of pins) {
      if (pin.status === 'standing') continue;
      const hop = this.seen.get(pin);
      if (hop) {
        hop.age += dt;
        continue;
      }
      const speed = Math.hypot(pin.vx, pin.vz);
      const high = speed > AIRBORNE ? Math.min(14, speed * 0.06) * (0.55 + (pin.number % 3) * 0.25) : 0;
      this.seen.set(pin, { age: 0, long: 0.24 + Math.min(0.28, speed / 800), high });
    }
  }

  /** Inches off the deck. Pins stay down with Reduce motion on. */
  height(pin: Pin): number {
    const hop = this.seen.get(pin);
    if (!hop || hop.age >= hop.long || getPlayerSettings().reducedMotion) return 0;
    const p = hop.age / hop.long;
    return 4 * hop.high * p * (1 - p);
  }

  clear(): void {
    this.seen = new WeakMap();
  }
}

export interface Burst {
  x: number;
  y: number;
  /** Radius in canvas units. */
  r: number;
  age: number;
}

export const BURST_TIME = 0.24;

/** The crack of the first contact: a star that is gone in a quarter second. */
export function drawBurst(ctx: Ctx, burst: Burst | null): void {
  if (!burst || burst.age >= BURST_TIME || !getPlayerSettings().flashes) return;
  const t = burst.age / BURST_TIME;
  const r = burst.r * (0.55 + t * 0.75);
  ctx.save();
  ctx.globalAlpha = 1 - t;
  star(ctx, burst.x, burst.y, r, '#fff6d0', 8);
  star(ctx, burst.x, burst.y, r * 0.5, '#ffffff', 8);
  if (!getPlayerSettings().reducedMotion) {
    ctx.strokeStyle = '#ffd27a';
    ctx.lineWidth = 3 + 4 * (1 - t);
    ctx.beginPath();
    ctx.ellipse(burst.x, burst.y, r * 1.7, r * 0.8, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** The path behind a rolling ball, which is where its hook can be seen. */
export function drawStreak(ctx: Ctx, path: ReadonlyArray<{ x: number; z: number }>, ball: Ball): void {
  if (ball.gutter || ball.done || ball.z > 700 || getPlayerSettings().reducedMotion) return;
  const points = [...path.filter(p => p.z < ball.z - 6).slice(-9), { x: ball.x, z: ball.z }];
  ctx.save();
  ctx.strokeStyle = BALLS[ball.id].colors[2];
  ctx.lineCap = 'round';
  for (let i = 1; i < points.length; i++) {
    const a = project(points[i - 1].x, 0, points[i - 1].z);
    const b = project(points[i].x, 0, points[i].z);
    const t = i / (points.length - 1);
    ctx.globalAlpha = 0.5 * t * t;
    ctx.lineWidth = BALL_R * b.s * (0.35 + t * 0.9);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  ctx.restore();
}

export const PARTY_TIME = 1.8;

/**
 * A strike lights the house: lamps run along the foot of the masking unit and
 * rings go out across the deck. With flashes off the lamps simply stay lit.
 */
export function drawParty(ctx: Ctx, age: number, view: View): void {
  if (age >= PARTY_TIME) return;
  const { reducedMotion: calm, flashes } = getPlayerSettings();
  const fade = Math.min(1, (PARTY_TIME - age) * 2);
  const colors = ['#ffe08a', '#ff9b45', '#7fe0c9', '#fff6dc'];
  ctx.save();
  enterWall(ctx, view);
  for (let i = 0; i < 20; i++) {
    const step = calm || !flashes ? 0 : Math.floor(age * 9);
    const lit = blink((i + step) % 3 === 0 ? 1 : 0.3, 0.85);
    const x = 192 + i * 21.9;
    ctx.globalAlpha = fade * lit;
    ctx.fillStyle = colors[(i + step) % colors.length];
    ctx.beginPath();
    ctx.arc(x, MASK_BOTTOM - 6, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = fade * lit * 0.28;
    ctx.beginPath();
    ctx.arc(x, MASK_BOTTOM - 6, 12, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  if (calm) return;
  const deck = project(0, 0, 738);
  ctx.save();
  for (let i = 0; i < 3; i++) {
    const t = (age - i * 0.14) / 0.7;
    if (t <= 0 || t >= 1) continue;
    const r = (20 + t * 55) * deck.s;
    ctx.globalAlpha = (1 - t) * 0.85;
    ctx.strokeStyle = colors[i];
    ctx.lineWidth = 9 * (1 - t) + 2;
    ctx.beginPath();
    ctx.ellipse(deck.x, deck.y, r, r * 0.3, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

/** How the swing came out, said where the ball left the hand. */
export function drawVerdict(ctx: Ctx, word: string, color: string, x: number, y: number, age: number, k: number): void {
  if (age >= 0.9) return;
  const rise = getPlayerSettings().reducedMotion ? 0 : age * 40;
  ctx.save();
  ctx.globalAlpha = Math.min(1, (0.9 - age) * 3);
  ctx.font = `900 ${Math.round(26 * k)}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(30,10,4,0.9)';
  ctx.lineWidth = 7 * k;
  ctx.strokeText?.(word, x, y - rise);
  ctx.fillStyle = color;
  ctx.fillText(word, x, y - rise);
  ctx.restore();
}
