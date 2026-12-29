// The colosseum as a poster: sun, mesas, tiers of crowd as pattern, a painted
// wall and raked sand. Everything static is rendered once per arena at 2x,
// twice over so the crowd can bob by swapping frames.

import { createRng } from '@/games/shared/fx/juice';
import { ARENAS, type ArenaSpec } from '../content/arenas';
import { ARENA_RADIUS } from '../sim/tuning';
import type { ArenaId } from '../sim/types';
import { CX, CY, INK, SQUASH } from './view';

const RX = ARENA_RADIUS;
const RY = ARENA_RADIUS * SQUASH;

function oval(
  ctx: CanvasRenderingContext2D,
  k: number,
  fill: string,
  dy = 0
): void {
  ctx.beginPath();
  ctx.ellipse(CX, CY + dy, RX * k, RY * k, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
}

function sky(ctx: CanvasRenderingContext2D, a: ArenaSpec): void {
  const g = ctx.createLinearGradient(0, 0, 0, 170);
  g.addColorStop(0, a.sky[0]);
  g.addColorStop(1, a.sky[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 800, 600);
  // The sun, printed large and off-centre.
  const sunX = 742;
  const sunY = 44;
  ctx.fillStyle = 'rgba(255, 244, 216, 0.22)';
  for (let i = 0; i < 18; i++) {
    const t = (i / 18) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(sunX, sunY);
    ctx.lineTo(sunX + Math.cos(t) * 460, sunY + Math.sin(t) * 460);
    ctx.lineTo(
      sunX + Math.cos(t + 0.16) * 460,
      sunY + Math.sin(t + 0.16) * 460
    );
    ctx.fill();
  }
  for (const [r, color] of [
    [50, 'rgba(255,244,216,0.5)'],
    [38, '#fff4d8'],
  ] as const) {
    ctx.beginPath();
    ctx.arc(sunX, sunY, r, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }
  // Flat-topped mesas, two layers deep.
  for (const [color, base, peak, seed] of [
    [a.wall, 92, 46, 5],
    [a.wallDark, 108, 34, 11],
  ] as const) {
    const rng = createRng(seed);
    ctx.beginPath();
    ctx.moveTo(0, base);
    let x = 0;
    while (x < 800) {
      const h = base - 8 - rng() * peak;
      const w = 40 + rng() * 90;
      ctx.lineTo(x + 14, h);
      ctx.lineTo(x + w - 14, h + rng() * 5);
      ctx.lineTo(x + w, base);
      x += w + rng() * 30;
    }
    ctx.lineTo(800, 200);
    ctx.lineTo(0, 200);
    ctx.closePath();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = color;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

const TIERS = [1.5, 1.39, 1.28, 1.17];

function stands(ctx: CanvasRenderingContext2D, a: ArenaSpec): void {
  TIERS.forEach((k, i) => {
    oval(ctx, k + 0.012, INK, -3);
    oval(ctx, k, i % 2 ? a.wallDark : a.wall);
  });
}

function crowd(
  ctx: CanvasRenderingContext2D,
  a: ArenaSpec,
  frame: number
): void {
  const rng = createRng(77);
  for (let row = TIERS.length - 1; row >= 0; row--) {
    const k = TIERS[TIERS.length - 1 - row] - 0.048;
    const rx = RX * k;
    const ry = RY * k;
    const count = Math.floor((Math.PI * (rx + ry)) / 15.5);
    for (let i = 0; i < count; i++) {
      const t = ((i + (row % 2) * 0.5) / count) * Math.PI * 2;
      const color = a.crowd[Math.floor(rng() * a.crowd.length)];
      const hop = (rng() < 0.5 ? 0 : 1) === frame ? -2.4 : 0;
      const skip = rng() < 0.07;
      const x = CX + Math.cos(t) * rx;
      const y = CY + Math.sin(t) * ry + hop;
      if (skip || x < -10 || x > 810 || y < 8 || y > 612) continue;
      // Shoulders and head.
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y + 3, 6.4, Math.PI, 0);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x, y - 6, 3.6, 0, Math.PI * 2);
      ctx.fillStyle = INK;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x - 0.6, y - 6.8, 2.7, 0, Math.PI * 2);
      ctx.fillStyle = a.crowd[(i + row) % a.crowd.length];
      ctx.fill();
      if (rng() < 0.08) {
        // A raised pennant.
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x + 5, y);
        ctx.lineTo(x + 7, y - 17 + hop);
        ctx.stroke();
        ctx.fillStyle = a.banner2;
        ctx.beginPath();
        ctx.moveTo(x + 7, y - 17 + hop);
        ctx.lineTo(x + 18, y - 14 + hop);
        ctx.lineTo(x + 6.6, y - 10 + hop);
        ctx.fill();
      }
    }
  }
}

function wall(ctx: CanvasRenderingContext2D, a: ArenaSpec): void {
  oval(ctx, 1.085, INK, -17);
  oval(ctx, 1.07, a.wall, -15);
  oval(ctx, 1.025, a.wallDark, -12);
  // Arches along the far face.
  for (let i = 1; i < 18; i++) {
    const t = Math.PI + (i / 18) * Math.PI;
    const x = CX + Math.cos(t) * RX * 1.005;
    const y = CY + Math.sin(t) * RY * 1.005;
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.moveTo(x - 5, y);
    ctx.lineTo(x - 5, y - 7);
    ctx.arc(x, y - 7, 5, Math.PI, 0);
    ctx.lineTo(x + 5, y);
    ctx.fill();
  }
}

function floor(ctx: CanvasRenderingContext2D, a: ArenaSpec): void {
  oval(ctx, 1.008, INK);
  oval(ctx, 1, a.floor);
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(CX, CY, RX, RY, 0, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(CX, CY);
  ctx.scale(1, SQUASH);
  // Sunburst wedges printed into the sand.
  ctx.globalAlpha = 0.34;
  ctx.fillStyle = a.floorDark;
  for (let i = 0; i < 16; i += 2) {
    const t = (i / 16) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, RX * 0.8, t, t + Math.PI / 16);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = a.line;
  for (const [r, w] of [
    [RX * 0.97, 7],
    [RX * 0.8, 3],
    [RX * 0.3, 3],
  ]) {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Rake lines.
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.5;
  for (let r = RX * 0.36; r < RX * 0.78; r += 17) {
    ctx.beginPath();
    ctx.arc(0, 0, r, r * 0.07, r * 0.07 + 4.4);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.75;
  ctx.fillStyle = a.floorDark;
  ctx.beginPath();
  for (let i = 0; i <= 16; i++) {
    const t = (i / 16) * Math.PI * 2;
    const r = i % 2 ? 30 : 66;
    ctx.lineTo(Math.cos(t) * r, Math.sin(t) * r);
  }
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, 0, 20, 0, Math.PI * 2);
  ctx.fillStyle = a.floor;
  ctx.fill();
  ctx.globalAlpha = 1;
  // Grit.
  const rng = createRng(31);
  for (let i = 0; i < 520; i++) {
    const r = Math.sqrt(rng()) * RX;
    const t = rng() * Math.PI * 2;
    ctx.fillStyle = rng() < 0.5 ? a.line : '#ffffff';
    ctx.globalAlpha = 0.16 + rng() * 0.3;
    ctx.fillRect(Math.cos(t) * r, Math.sin(t) * r, 1.5 + rng() * 2.5, 2);
  }
  ctx.restore();
  ctx.globalAlpha = 1;
  // Shade under the far wall.
  ctx.beginPath();
  ctx.ellipse(CX, CY, RX - 4, RY - 4, 0, Math.PI, Math.PI * 2);
  ctx.strokeStyle = 'rgba(64, 30, 50, 0.22)';
  ctx.lineWidth = 9;
  ctx.stroke();
  // The near wall's lip.
  ctx.beginPath();
  ctx.ellipse(CX, CY, RX + 6, RY + 6, 0, 0.02, Math.PI - 0.02);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 14;
  ctx.stroke();
  ctx.strokeStyle = a.wall;
  ctx.lineWidth = 9;
  ctx.stroke();
}

function render(id: ArenaId, frame: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 1600;
  canvas.height = 1200;
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(2, 0, 0, 2, 0, 0);
  const a = ARENAS[id];
  sky(ctx, a);
  stands(ctx, a);
  crowd(ctx, a, frame);
  wall(ctx, a);
  floor(ctx, a);
  return canvas;
}

export class Backdrop {
  private id: ArenaId | null = null;
  private frames: HTMLCanvasElement[] = [];

  draw(
    ctx: CanvasRenderingContext2D,
    id: ArenaId,
    time: number,
    excitement: number,
    still: boolean
  ): void {
    if (this.id !== id) {
      this.id = id;
      this.frames = [render(id, 0), render(id, 1)];
    }
    const rate = 1.2 + excitement * 5;
    const frame = still ? 0 : Math.floor(time * rate) % 2;
    ctx.drawImage(this.frames[frame], 0, 0, 800, 600);
    this.banners(ctx, ARENAS[id], still ? 0 : time);
  }

  /** Cloth hung from the wall, stirring in the heat. */
  private banners(
    ctx: CanvasRenderingContext2D,
    a: ArenaSpec,
    time: number
  ): void {
    for (const [i, t] of [3.62, 4.12, 5.31, 5.81].entries()) {
      const x = CX + Math.cos(t) * RX * 1.06;
      const y = CY + Math.sin(t) * RY * 1.06 - 16;
      const sway = Math.sin(time * 2.2 + i * 1.9) * 3;
      ctx.beginPath();
      ctx.moveTo(x - 11, y - 24);
      ctx.lineTo(x + 11, y - 24);
      ctx.quadraticCurveTo(x + 11 + sway, y - 4, x + 11 + sway * 1.6, y + 16);
      ctx.lineTo(x + sway * 1.4, y + 8);
      ctx.lineTo(x - 11 + sway * 1.6, y + 16);
      ctx.quadraticCurveTo(x - 11 + sway, y - 4, x - 11, y - 24);
      ctx.closePath();
      ctx.fillStyle = i % 2 ? a.banner : a.banner2;
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x + sway * 0.6, y - 9, 5, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 ? a.banner2 : a.banner;
      ctx.fill();
    }
  }
}
