// The moments worth stopping for: a ring where a body or a pad met something,
// the goal banner and the horn. Everything holds still under Reduce motion and
// nothing blinks with flashes off.

import { blink, screenFlash } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import type { Team } from '../content/teams';
import { drawCrest } from './crests';
import { displayFont, INK, monoFont, sansFont, text, type Ctx } from './kit';

interface Impact {
  x: number;
  y: number;
  age: number;
  color: string;
  /** Rink units the ring reaches. */
  reach: number;
}

const LIFE = 0.42;

/** Rings and rays on the ice. Round, so they read the same on a turned rink. */
export class Impacts {
  private readonly list: Impact[] = [];

  add(x: number, y: number, reach: number, color: string): void {
    this.list.push({ x, y, age: 0, color, reach });
    if (this.list.length > 6) this.list.shift();
  }

  update(dt: number): void {
    for (let i = this.list.length - 1; i >= 0; i--) {
      this.list[i].age += dt;
      if (this.list[i].age >= LIFE) this.list.splice(i, 1);
    }
  }

  /** In rink coordinates. */
  draw(ctx: Ctx): void {
    const calm = getPlayerSettings().reducedMotion;
    for (const it of this.list) {
      const t = it.age / LIFE;
      const grow = calm ? 0.7 : 1 - (1 - t) ** 3;
      const r = 10 + it.reach * grow;
      ctx.globalAlpha = 1 - t * t;
      ctx.beginPath();
      ctx.arc(it.x, it.y, r, 0, Math.PI * 2);
      ctx.lineWidth = 7 * (1 - t) + 2;
      ctx.strokeStyle = INK.outline;
      ctx.stroke();
      ctx.lineWidth = 4 * (1 - t) + 0.5;
      ctx.strokeStyle = it.color;
      ctx.stroke();
      // Rays thrown out past the ring.
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + 0.4;
        const out = r + 5 + it.reach * 0.45 * (1 - t);
        ctx.moveTo(it.x + Math.cos(a) * (r + 5), it.y + Math.sin(a) * (r + 5));
        ctx.lineTo(it.x + Math.cos(a) * out, it.y + Math.sin(a) * out);
      }
      ctx.lineWidth = 3.4;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

/** A jagged plate behind a big word, in the current coordinates. */
export function starburst(
  ctx: Ctx,
  rx: number,
  ry: number,
  color: string
): void {
  const points = 14;
  ctx.beginPath();
  for (let i = 0; i <= points * 2; i++) {
    const a = (i / (points * 2)) * Math.PI * 2;
    const k = i % 2 ? 0.74 : 1;
    const x = Math.cos(a) * rx * k;
    const y = Math.sin(a) * ry * k;
    if (i) ctx.lineTo(x, y);
    else ctx.moveTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3;
  ctx.strokeStyle = INK.outline;
  ctx.stroke();
}

/** Where a banner sits and how big: one for each shape of picture. */
export interface Banner {
  y: number;
  tall: boolean;
}

const snap = (age: number): number =>
  getPlayerSettings().reducedMotion ? 1 : Math.min(1, age * 6);

function band(
  ctx: Ctx,
  y: number,
  h: number,
  age: number,
  color: string,
  trim: string
): void {
  const calm = getPlayerSettings().reducedMotion;
  const open = calm ? 1 : Math.min(1, age * 8);
  const half = (h / 2) * open;
  ctx.fillStyle = 'rgba(5, 11, 26, 0.9)';
  ctx.fillRect(0, y - half, 800, half * 2);
  // Slanted stripes of the club's colour running along the band.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, y - half, 800, half * 2);
  ctx.clip();
  ctx.globalAlpha = 0.34;
  ctx.fillStyle = color;
  const run = calm ? 0 : (age * 260) % 120;
  for (let x = -240 + run; x < 900; x += 120) {
    ctx.beginPath();
    ctx.moveTo(x, y + half);
    ctx.lineTo(x + 60, y + half);
    ctx.lineTo(x + 60 + half, y - half);
    ctx.lineTo(x + half, y - half);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = color;
  ctx.fillRect(0, y - half - 8, 800, 8);
  ctx.fillRect(0, y + half, 800, 8);
  ctx.fillStyle = trim;
  ctx.fillRect(0, y - half - 11, 800, 3);
  ctx.fillRect(0, y + half + 8, 800, 3);
}

/** GOAL! across the whole picture, in the colours of whoever scored. */
export function drawGoalBanner(
  ctx: Ctx,
  at: Banner,
  age: number,
  team: Team,
  sub: string
): void {
  const { y, tall } = at;
  const h = tall ? 250 : 168;
  band(ctx, y, h, age, team.primary, team.secondary);
  const calm = getPlayerSettings().reducedMotion;
  const slam = calm ? 1 : 1 + Math.max(0, 1 - age / 0.2) * 0.9;
  const size = tall ? 156 : 112;
  ctx.save();
  ctx.globalAlpha = snap(age);
  ctx.translate(400, y - (tall ? 28 : 17));
  ctx.scale(slam, slam);
  text(ctx, 'GOAL!', 0, 0, {
    font: displayFont(size, 800),
    halo: 14,
    max: 520,
  });
  ctx.restore();
  ctx.globalAlpha = snap(age);
  const crest = tall ? 54 : 44;
  drawCrest(ctx, team, tall ? 70 : 100, y - (tall ? 28 : 17), crest);
  drawCrest(ctx, team, tall ? 730 : 700, y - (tall ? 28 : 17), crest);
  text(ctx, sub, 400, y + (tall ? 84 : 58), {
    font: sansFont(tall ? 32 : 23, 800),
    halo: 5,
    max: 776,
  });
  ctx.globalAlpha = 1;
}

/** The horn: the clock at nought, two red lamps and what has just ended. */
export function drawHornBanner(
  ctx: Ctx,
  at: Banner,
  age: number,
  title: string,
  sub: string
): void {
  const { y, tall } = at;
  const h = tall ? 250 : 164;
  band(ctx, y, h, age, '#c8243c', INK.cream);
  ctx.globalAlpha = snap(age);
  const clockY = y - (tall ? 70 : 44);
  // The lamps beat three times and then stay lit.
  const beat = age < 1.2 && Math.floor(age * 5) % 2 === 1;
  const lit = beat ? blink(0.35, 1) : 1;
  for (const x of tall ? [200, 600] : [262, 538]) {
    ctx.fillStyle = `rgba(255, 60, 60, ${screenFlash(0.35) * lit})`;
    ctx.beginPath();
    ctx.arc(x, clockY, tall ? 38 : 27, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = lit < 1 ? '#8c2633' : '#ff4d4d';
    ctx.beginPath();
    ctx.arc(x, clockY, tall ? 20 : 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = INK.outline;
    ctx.stroke();
  }
  text(ctx, '0:00', 400, clockY, {
    font: monoFont(tall ? 62 : 42, 700),
    color: '#ff6b6b',
    halo: 6,
  });
  text(ctx, title, 400, y + (tall ? 16 : 10), {
    font: displayFont(tall ? 68 : 48, 800),
    halo: 8,
    max: 760,
  });
  text(ctx, sub, 400, y + (tall ? 86 : 58), {
    font: sansFont(tall ? 34 : 23, 800),
    halo: 5,
    max: 760,
  });
  ctx.globalAlpha = 1;
}
