// The copper pot under the tray, on screens tall enough for it. It fills as
// the order does, takes the cleared drops and boils with the chain.

import { createRng } from '@/games/shared/fx/juice';
import { getPlayerSettings } from '@/lib/playerSettings';
import type { Goal } from '../logic/levels';
import { layer } from './art';
import { FLAVOURS, type Flavour, type Rect } from './layout';

type Ctx = CanvasRenderingContext2D;

const SCORE_LACQUER: Flavour = {
  name: 'order',
  deep: '#8c0a2b',
  base: '#e8456f',
  light: '#ff9ab5',
};
const CARAMEL: Flavour = {
  name: 'sugar',
  deep: '#8a4b1e',
  base: '#d99a55',
  light: '#ffdcae',
};

export const lacquerFor = (goal: Goal): Flavour =>
  goal.kind === 'collect'
    ? FLAVOURS[goal.color]
    : goal.kind === 'crust'
      ? CARAMEL
      : SCORE_LACQUER;

/** The copper stands in from each end, to leave room for the handles. */
const WALL = 30;

/** The inside of the pot, where the lacquer sits. */
const inside = (r: Rect) => ({
  x: r.x + WALL + 14,
  y: r.y + 26,
  w: r.w - (WALL + 14) * 2,
  h: r.h - 40,
});

/** Where the lacquer's surface is for a share of the order, 0 to 1. */
export function surfaceY(r: Rect, fill: number): number {
  const box = inside(r);
  const share = Math.max(0, Math.min(1, fill));
  return box.y + box.h - 10 - (box.h - 26) * share;
}

/** A flat-topped bowl with rounded lower corners. */
function bowl(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  round: number
): void {
  const k = Math.min(round, h * 0.7);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + h - k);
  ctx.quadraticCurveTo(x + w, y + h, x + w - k, y + h);
  ctx.lineTo(x + k, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - k);
  ctx.closePath();
}

function paintBody(ctx: Ctx, w: number, h: number): void {
  const copper = ctx.createLinearGradient(0, 0, w, h);
  copper.addColorStop(0, '#f2a276');
  copper.addColorStop(0.3, '#b4583b');
  copper.addColorStop(0.6, '#e98e64');
  copper.addColorStop(1, '#7a2f22');
  // Handles.
  ctx.strokeStyle = copper;
  ctx.lineWidth = 12;
  for (const x of [WALL, w - WALL]) {
    ctx.beginPath();
    ctx.arc(x, 52, 23, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = copper;
  bowl(ctx, WALL, 14, w - WALL * 2, h - 14, 90);
  ctx.fill();
  ctx.fillStyle = '#240a1a';
  bowl(ctx, WALL + 14, 26, w - (WALL + 14) * 2, h - 40, 76);
  ctx.fill();
  // The rim.
  ctx.fillStyle = copper;
  ctx.fillRect(WALL - 8, 8, w - (WALL - 8) * 2, 18);
  ctx.fillStyle = 'rgba(255, 231, 210, 0.75)';
  ctx.fillRect(WALL - 4, 11, w - (WALL - 4) * 2, 3);
}

export interface PotModel {
  /** Share of the order filled, 0 to 1. */
  fill: number;
  color: Flavour;
  /** The chain on screen. */
  heat: number;
  /** 1 as a drop lands, fading. */
  splash: number;
  time: number;
}

export class PotView {
  private body: { key: string; art: HTMLCanvasElement } | null = null;
  private readonly seeds: { x: number; s: number; r: number }[];

  constructor() {
    const rng = createRng(53);
    this.seeds = Array.from({ length: 18 }, () => ({
      x: rng(),
      s: 0.18 + rng() * 0.3,
      r: 4 + rng() * 7,
    }));
  }

  draw(ctx: Ctx, r: Rect, m: PotModel): void {
    const key = `${r.w}x${r.h}`;
    if (this.body?.key !== key) {
      this.body = { key, art: layer(r.w, r.h, x => paintBody(x, r.w, r.h)) };
    }
    ctx.drawImage(this.body.art, r.x, r.y, r.w, r.h);
    const box = inside(r);
    const calm = getPlayerSettings().reducedMotion;
    const t = calm ? 0 : m.time;
    const full = m.fill >= 1;
    if (m.fill > 0) {
      const top = surfaceY(r, m.fill);
      const swell = calm ? 0 : 3 + m.splash * 9 + Math.min(m.heat, 8);
      ctx.save();
      bowl(ctx, box.x, box.y, box.w, box.h, 76);
      ctx.clip();
      ctx.fillStyle = m.color.base;
      ctx.beginPath();
      ctx.moveTo(box.x, box.y + box.h);
      for (let i = 0; i <= 16; i++) {
        const x = box.x + (box.w * i) / 16;
        ctx.lineTo(x, top + Math.sin(i * 1.4 + t * 3.2) * swell);
      }
      ctx.lineTo(box.x + box.w, box.y + box.h);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = m.color.deep;
      ctx.fillRect(box.x, box.y + box.h - 22, box.w, 22);
      // Bubbles, more of them the hotter the chain.
      ctx.fillStyle = m.color.light;
      const depth = box.y + box.h - top - 12;
      const count = Math.min(this.seeds.length, 5 + m.heat * 2);
      for (let i = 0; i < count && depth > 10; i++) {
        const b = this.seeds[i];
        const rise = (t * b.s * (1 + m.heat * 0.18) + i * 0.37) % 1;
        ctx.beginPath();
        ctx.arc(
          box.x + 20 + b.x * (box.w - 40),
          top + 8 + depth * (1 - rise),
          b.r * (0.5 + rise * 0.6),
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
      ctx.restore();
    }
    // Glaze down the glass.
    ctx.fillStyle = 'rgba(255, 255, 255, 0.13)';
    ctx.fillRect(box.x + 14, box.y + 6, 12, box.h - 60);
    // Brimming: the order is filled and the pot runs over its rim.
    if (full) {
      ctx.fillStyle = m.color.base;
      for (const [at, len] of [
        [0.16, 46],
        [0.47, 30],
        [0.81, 58],
      ]) {
        const x = r.x + r.w * at;
        ctx.beginPath();
        ctx.moveTo(x - 20, r.y + 8);
        ctx.quadraticCurveTo(x - 7, r.y + 12, x - 7, r.y + len);
        ctx.arc(x, r.y + len, 7, Math.PI, 0, true);
        ctx.quadraticCurveTo(x + 7, r.y + 12, x + 20, r.y + 8);
        ctx.closePath();
        ctx.fill();
      }
    }
    // Steam off a hot pot.
    if (m.heat >= 3 && !calm) {
      ctx.fillStyle = 'rgba(255, 228, 214, 0.16)';
      for (let i = 0; i < 6; i++) {
        const rise = (t * 0.55 + i * 0.29) % 1;
        ctx.beginPath();
        ctx.arc(
          r.x + r.w * (0.12 + i * 0.15) + Math.sin(t * 2 + i) * 10,
          r.y + 6 - rise * 34,
          8 + rise * 14,
          0,
          Math.PI * 2
        );
        ctx.fill();
      }
    }
  }
}
