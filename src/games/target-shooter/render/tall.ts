// The upright phone's surroundings: night sky over the booth, and the counter
// carried on down to the thumbs. Both stand still, so they are painted once.

import { createRng } from '@/games/shared/fx/juice';
import { drawBulb, lookOf } from './booth';
import {
  blit,
  exactLayer,
  pixelsPerUnit,
  BRASS,
  BRASS_HI,
  BRASS_LO,
  BRASS_STOPS,
  bar,
  board,
  CREAM,
  text,
  WOOD,
  WOOD_LO,
  type Ctx,
  type Layer,
} from './kit';
import type { Stage } from './layout';

/** A big wheel, dark against the sky, with a few cars lit. */
function wheel(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.strokeStyle = 'rgba(120, 84, 140, 0.4)';
  ctx.lineWidth = 7;
  for (const k of [1, 0.9]) {
    ctx.beginPath();
    ctx.arc(x, y, r * k, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.moveTo(x, y);
  ctx.lineTo(x - r * 0.55, y + r * 1.9);
  ctx.moveTo(x, y);
  ctx.lineTo(x + r * 0.55, y + r * 1.9);
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + 0.26;
    ctx.fillStyle =
      i % 3 ? 'rgba(255, 205, 130, 0.55)' : 'rgba(160, 225, 220, 0.5)';
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, 6, 0, Math.PI * 2);
    ctx.fill();
  }
}

function tent(
  ctx: Ctx,
  x: number,
  foot: number,
  w: number,
  h: number,
  stripe: string
): void {
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 ? '#241338' : stripe;
    ctx.beginPath();
    ctx.moveTo(x, foot - h);
    ctx.lineTo(x - w / 2 + (i * w) / 6, foot - h * 0.5);
    ctx.lineTo(x - w / 2 + ((i + 1) * w) / 6, foot - h * 0.5);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = '#1d1030';
  ctx.fillRect(x - w * 0.42, foot - h * 0.5, w * 0.84, h * 0.5);
  ctx.fillStyle = BRASS;
  ctx.fillRect(x - 1.5, foot - h - 22, 3, 22);
  ctx.beginPath();
  ctx.moveTo(x, foot - h - 22);
  ctx.lineTo(x + 20, foot - h - 16);
  ctx.lineTo(x, foot - h - 10);
  ctx.fill();
}

function bunting(ctx: Ctx, y: number, sag: number): void {
  const colors = ['#a63c4c', '#c99a3a', '#3f8a86', '#7b5ca8'];
  ctx.strokeStyle = 'rgba(12, 5, 18, 0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-10, y);
  ctx.quadraticCurveTo(400, y + sag * 2, 810, y);
  ctx.stroke();
  for (let i = 1; i < 24; i++) {
    const k = i / 24;
    const x = -10 + 820 * k;
    const at = y + 4 * sag * k * (1 - k);
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath();
    ctx.moveTo(x - 11, at);
    ctx.lineTo(x + 11, at);
    ctx.lineTo(x, at + 24);
    ctx.fill();
  }
}

function paintBack(ctx: Ctx, booth: number, stage: Stage): void {
  const look = lookOf(booth);
  const roof = stage.oy + 40;
  const sky = ctx.createLinearGradient(0, 0, 0, roof);
  sky.addColorStop(0, '#0c0720');
  sky.addColorStop(0.55, '#231446');
  sky.addColorStop(1, '#6a3368');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 800, roof);
  const rng = createRng(11 + booth);
  for (let i = 0; i < 90; i++) {
    const y = rng() * stage.oy * 0.9;
    ctx.fillStyle = `rgba(255, 246, 225, ${0.2 + rng() * 0.5})`;
    const size = 1 + rng() * 2;
    ctx.fillRect(rng() * 800, y, size, size);
  }
  if (stage.oy > 330) {
    wheel(ctx, 664, stage.oy - 84, Math.min(150, stage.oy * 0.3));
    tent(ctx, 104, stage.oy + 20, 240, 190, look.stripe);
    tent(ctx, 286, stage.oy + 40, 150, 130, look.stripeLo);
    bunting(ctx, stage.oy - 196, 26);
  }

  // The counter runs on down to the thumbs.
  const top = stage.oy + 590 * stage.s;
  const wood = ctx.createLinearGradient(0, top, 0, stage.height);
  wood.addColorStop(0, WOOD_LO);
  wood.addColorStop(0.25, WOOD);
  wood.addColorStop(1, WOOD_LO);
  ctx.fillStyle = wood;
  ctx.fillRect(0, top - 40, 800, stage.height - top + 40);
  ctx.strokeStyle = 'rgba(20, 8, 6, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let y = top + 24; y < stage.height; y += 44) {
    ctx.moveTo(0, y);
    ctx.lineTo(800, y);
  }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 214, 160, 0.12)';
  ctx.beginPath();
  for (let i = 0; i < 60; i++) {
    const x = (i * 137) % 800;
    const y = top + ((i * 53) % Math.max(60, stage.height - top));
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + 30, y - 4, x + 68, y);
  }
  ctx.stroke();
  bar(ctx, 0, stage.height - 16, 800, 16, BRASS_STOPS, 0);
}

const painted = new Map<string, Layer>();

export function drawTallBack(ctx: Ctx, booth: number, stage: Stage): void {
  const layer = exactLayer(
    painted,
    `${booth}:${stage.height}`,
    800,
    stage.height,
    pixelsPerUnit(ctx),
    c => paintBack(c, booth, stage)
  );
  blit(ctx, layer);
}

/** Bulbs round a rectangle, chasing unless the player wants them still. */
function bulbFrame(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  time: number,
  excite: number,
  still: boolean
): void {
  const phase = Math.floor(time * (4 + excite * 8));
  const across = Math.round(w / 46);
  const down = Math.max(2, Math.round(h / 46));
  let n = 0;
  const lamp = (bx: number, by: number) => {
    const lit = still ? 0.75 : (n + phase) % 3 === 0 ? 1 : 0.4 + excite * 0.4;
    drawBulb(ctx, bx, by, lit);
    n += 1;
  };
  for (let i = 0; i <= across; i++) lamp(x + (w * i) / across, y);
  for (let i = 1; i < down; i++) lamp(x + w, y + (h * i) / down);
  for (let i = across; i >= 0; i--) lamp(x + (w * i) / across, y + h);
  for (let i = down - 1; i > 0; i--) lamp(x, y + (h * i) / down);
}

/** The lit sign over a booth. */
export function marquee(
  ctx: Ctx,
  title: string,
  y: number,
  h: number,
  options: {
    time: number;
    still: boolean;
    excite?: number;
    line?: string;
    size?: number;
    w?: number;
  }
): void {
  const { time, still, excite = 0, line, size = 56, w = 660 } = options;
  const x = 400 - w / 2;
  board(ctx, x, y, w, h, { rim: BRASS_LO, radius: 22 });
  bulbFrame(ctx, x + 14, y + 14, w - 28, h - 28, time, excite, still);
  text(ctx, title, 400, y + h / 2 - (line ? 18 : -2), {
    size,
    display: true,
    color: BRASS_HI,
    maxWidth: w - 80,
  });
  if (line) {
    text(ctx, line, 400, y + h / 2 + size * 0.45 + 6, {
      size: 30,
      color: CREAM,
      maxWidth: w - 80,
    });
  }
}
