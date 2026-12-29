// The fairground seen through the open back of a booth. The sky runs from
// dusk to deep night as the pier's booths go by.

import { createRng } from '@/games/shared/fx/juice';
import { mix } from '@/games/shared/hud/canvasUi';
import { makeLayer, type Ctx, type Layer } from './kit';

/** Night is cached in this many steps. */
const STEPS = 8;

const SKY = {
  top: ['#2c1d58', '#05061a'],
  mid: ['#83397a', '#121a42'],
  low: ['#f29357', '#3a2d63'],
} as const;

const skyColor = (band: keyof typeof SKY, night: number): string =>
  mix(SKY[band][0], SKY[band][1], night);

function ferris(ctx: Ctx, cx: number, cy: number, r: number, night: number) {
  ctx.strokeStyle = `rgba(20, 8, 34, ${0.75})`;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.82, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    ctx.stroke();
    ctx.fillStyle = '#1a0a2c';
    ctx.fillRect(cx + Math.cos(a) * r - 6, cy + Math.sin(a) * r - 2, 12, 10);
  }
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.55, cy + r * 1.35);
  ctx.lineTo(cx, cy);
  ctx.lineTo(cx + r * 0.55, cy + r * 1.35);
  ctx.stroke();
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    ctx.fillStyle = `rgba(255, ${i % 3 ? 214 : 150}, 130, ${0.45 + night * 0.45})`;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
}

function tent(ctx: Ctx, x: number, base: number, w: number, h: number) {
  ctx.beginPath();
  ctx.moveTo(x - w / 2, base);
  ctx.lineTo(x - w / 2, base - h * 0.45);
  ctx.quadraticCurveTo(x - w * 0.18, base - h * 0.6, x, base - h);
  ctx.quadraticCurveTo(
    x + w * 0.18,
    base - h * 0.6,
    x + w / 2,
    base - h * 0.45
  );
  ctx.lineTo(x + w / 2, base);
  ctx.closePath();
  ctx.fill();
  // Pennant.
  ctx.beginPath();
  ctx.moveTo(x, base - h);
  ctx.lineTo(x, base - h - 14);
  ctx.lineTo(x + 13, base - h - 10);
  ctx.lineTo(x, base - h - 6);
  ctx.fill();
}

function paint(ctx: Ctx, night: number): void {
  const sky = ctx.createLinearGradient(0, 40, 0, 440);
  sky.addColorStop(0, skyColor('top', night));
  sky.addColorStop(0.55, skyColor('mid', night));
  sky.addColorStop(1, skyColor('low', night));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 800, 486);

  const rng = createRng(20);
  for (let i = 0; i < 90; i++) {
    const x = rng() * 800;
    const y = 50 + rng() * 230;
    const size = 0.6 + rng() * 1.4;
    ctx.fillStyle = `rgba(255, 246, 225, ${(0.15 + night * 0.7) * (1 - y / 320)})`;
    ctx.fillRect(x, y, size, size);
  }
  if (night > 0.3) {
    ctx.fillStyle = `rgba(250, 236, 200, ${Math.min(0.9, night)})`;
    ctx.beginPath();
    ctx.arc(652, 134, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = skyColor('top', night);
    ctx.beginPath();
    ctx.arc(662, 127, 21, 0, Math.PI * 2);
    ctx.fill();
  }

  // Far tents and the wheel, hazed toward the horizon colour.
  ctx.globalAlpha = 0.55;
  ferris(ctx, 148, 268, 98, night);
  ctx.fillStyle = '#2a1140';
  for (let i = 0; i < 7; i++) {
    tent(ctx, 260 + i * 92 + rng() * 30, 420, 70 + rng() * 40, 70 + rng() * 60);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#1d0b2b';
  tent(ctx, 66, 440, 170, 100);
  tent(ctx, 740, 440, 190, 128);
  tent(ctx, 520, 442, 120, 62);

  // Strings of small lamps between the tents.
  for (const [x0, y0, x1, y1] of [
    [20, 330, 300, 356],
    [300, 356, 560, 340],
    [560, 340, 790, 318],
  ]) {
    ctx.strokeStyle = 'rgba(20, 8, 30, 0.8)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + 34, x1, y1);
    ctx.stroke();
    for (let i = 1; i < 12; i++) {
      const t = i / 12;
      const x = x0 + (x1 - x0) * t;
      const y = y0 + (y1 - y0) * t + 68 * t * (1 - t);
      const glow = ctx.createRadialGradient(x, y + 3, 0, x, y + 3, 9);
      glow.addColorStop(0, `rgba(255, 205, 120, ${0.55 + night * 0.3})`);
      glow.addColorStop(1, 'rgba(255, 205, 120, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(x - 9, y - 6, 18, 18);
      ctx.fillStyle = '#ffe2a0';
      ctx.fillRect(x - 1.5, y + 1.5, 3, 3.5);
    }
  }
  dressing(ctx, night);
}

/** Pennant strings and paper lanterns, dim enough never to pass for targets. */
function dressing(ctx: Ctx, night: number): void {
  const flags = ['#f6e7c8', '#c2495a', '#f0b429', '#4fa3a0'];
  ctx.globalAlpha = 0.5;
  for (const [x0, x1, y] of [
    [24, 292, 86],
    [292, 508, 92],
    [508, 776, 86],
  ]) {
    const sag = 26;
    ctx.strokeStyle = '#160b16';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x0, y);
    ctx.quadraticCurveTo((x0 + x1) / 2, y + sag * 2, x1, y);
    ctx.stroke();
    const n = Math.round((x1 - x0) / 30);
    for (let i = 1; i < n; i++) {
      const t = i / n;
      const x = x0 + (x1 - x0) * t;
      const fy = y + 4 * sag * t * (1 - t);
      ctx.fillStyle = flags[i % flags.length];
      ctx.beginPath();
      ctx.moveTo(x - 8, fy - 1);
      ctx.lineTo(x + 8, fy - 1);
      ctx.lineTo(x, fy + 16);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  for (const [x, y] of [
    [62, 132],
    [262, 112],
    [538, 112],
    [738, 132],
  ]) {
    ctx.strokeStyle = 'rgba(22, 11, 22, 0.8)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(x, 62);
    ctx.lineTo(x, y - 17);
    ctx.stroke();
    const glow = ctx.createRadialGradient(x, y, 4, x, y, 40);
    glow.addColorStop(0, `rgba(255, 176, 96, ${0.2 + night * 0.3})`);
    glow.addColorStop(1, 'rgba(255, 160, 80, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 40, y - 40, 80, 80);
    ctx.fillStyle = night > 0.4 ? '#c26a44' : '#a8524a';
    ctx.beginPath();
    ctx.ellipse(x, y, 12, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(40, 12, 30, 0.55)';
    ctx.lineWidth = 1;
    for (const rx of [3.5, 8.5]) {
      ctx.beginPath();
      ctx.ellipse(x, y, rx, 15, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#2a1426';
    ctx.fillRect(x - 6, y - 18, 12, 4);
    ctx.fillRect(x - 5, y + 14, 10, 4);
    ctx.fillRect(x - 1, y + 18, 2, 8);
  }
}

function paintCrowd(ctx: Ctx, seed: number, shade: string): void {
  const rng = createRng(seed);
  ctx.fillStyle = shade;
  for (let x = -10; x < 820; x += 21 + rng() * 14) {
    const h = 26 + rng() * 24;
    const y = 72 - h;
    const r = 8 + rng() * 3.5;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    const hat = rng();
    if (hat < 0.22) {
      ctx.fillRect(x - r * 1.35, y - r * 0.75, r * 2.7, 3);
      ctx.fillRect(x - r * 0.8, y - r * 1.75, r * 1.6, r * 1.1);
    } else if (hat < 0.34) {
      ctx.beginPath();
      ctx.arc(x, y - r * 0.55, r * 1.05, Math.PI, 0);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.ellipse(x, y + r + 16, r * 1.7, 18, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(x - r * 1.7, y + r + 15, r * 3.4, 80);
    // Now and then a child on shoulders or a candyfloss.
    if (rng() < 0.08) {
      ctx.beginPath();
      ctx.arc(x + 13, y - 15, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(x + 12, y - 8, 2, 30);
    }
  }
}

const skies: Array<Layer | undefined> = [];
let crowdBack: Layer | null = null;
let crowdFront: Layer | null = null;

export function skyLayer(night: number): Layer {
  const step = Math.round(Math.max(0, Math.min(1, night)) * STEPS);
  let layer = skies[step];
  if (!layer) {
    layer = makeLayer(800, 486, ctx => paint(ctx, step / STEPS));
    skies[step] = layer;
  }
  return layer;
}

/** Two rows of onlookers far behind the range; they stir when it goes well. */
export function drawCrowd(
  ctx: Ctx,
  time: number,
  cheer: number,
  still: boolean
): void {
  crowdBack ??= makeLayer(800, 90, c => paintCrowd(c, 41, '#35163f'));
  crowdFront ??= makeLayer(800, 90, c => paintCrowd(c, 97, '#170a22'));
  const bob = still ? 0 : Math.sin(time * 1.6) * 1.2;
  const jump = still ? 0 : Math.abs(Math.sin(time * 13)) * cheer * 7;
  ctx.drawImage(crowdBack.canvas, 0, 388 + bob - jump * 0.6, 800, 90);
  ctx.drawImage(crowdFront.canvas, -12, 414 - bob - jump, 824, 90);
}
