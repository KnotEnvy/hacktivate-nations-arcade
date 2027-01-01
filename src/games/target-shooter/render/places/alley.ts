// Tin Alley at dusk: corrugated stalls, washing lines of lamps, rooftops
// against the last of the sun.

import { createRng } from '@/games/shared/fx/juice';
import type { Ctx } from '../kit';
import {
  dot,
  fill,
  glow,
  lamps,
  lampString,
  line,
  poly,
  ramp,
  stars,
  type Place,
} from './shared';

/** Ridged sheet: alternate light and shade, then rust where water sits. */
function corrugated(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  seed: number
): void {
  const rng = createRng(seed);
  fill(ctx, base, x, y, w, h);
  for (let rx = x; rx < x + w; rx += 11) {
    fill(ctx, 'rgba(255, 224, 200, 0.09)', rx + 1, y, 3, h);
    fill(ctx, 'rgba(14, 4, 20, 0.3)', rx + 7, y, 3, h);
  }
  for (let i = 0; i < w / 14; i++) {
    const rx = x + rng() * w;
    const ry = y + rng() * h * 0.7;
    fill(ctx, 'rgba(160, 82, 40, 0.3)', rx, ry, 2 + rng() * 4, 12 + rng() * 40);
  }
  // Lap joint and its nails.
  fill(ctx, 'rgba(14, 4, 20, 0.4)', x, y + h * 0.52, w, 3);
  for (let nx = x + 8; nx < x + w - 4; nx += 33) {
    dot(ctx, nx, y + h * 0.52 + 1.5, 2, '#9a8d8a');
  }
}

function skyline(ctx: Ctx): void {
  const rng = createRng(7);
  const roof = '#4c2450';
  for (let x = 30; x < 780; x += 58 + rng() * 30) {
    const w = 54 + rng() * 34;
    const top = 196 + rng() * 62;
    poly(ctx, roof, [
      [x, 340],
      [x, top + 18],
      [x + w / 2, top],
      [x + w, top + 18],
      [x + w, 340],
    ]);
    if (rng() < 0.6) fill(ctx, roof, x + w * 0.7, top - 6, 9, 22);
    for (let i = 0; i < 2; i++) {
      fill(
        ctx,
        'rgba(255, 196, 120, 0.75)',
        x + 10 + i * 22,
        top + 30 + rng() * 14,
        6,
        8
      );
    }
  }
  // Water tower.
  line(ctx, roof, 5, [
    [152, 232],
    [164, 160],
  ]);
  line(ctx, roof, 5, [
    [206, 232],
    [194, 160],
  ]);
  fill(ctx, roof, 148, 122, 62, 44);
  poly(ctx, roof, [
    [144, 122],
    [179, 100],
    [214, 122],
  ]);
}

const STRINGS = [
  [44, 118, 320, 104, 20],
  [320, 104, 540, 132, 16],
  [540, 132, 756, 108, 20],
] as const;

let hung: Array<[number, number]> = [];

export const ALLEY: Place = {
  crowd: {
    back: '#4a2444',
    front: '#1e0d26',
    rim: 'rgba(255, 176, 112, 0.42)',
  },

  paint(ctx) {
    fill(
      ctx,
      ramp(ctx, 50, 310, ['#322262', '#94457c', '#f7a45c']),
      0,
      0,
      800,
      486
    );
    stars(ctx, 3, 40, 40, 760, 70, 160, 0.5);
    glow(ctx, 604, 244, 120, '255, 190, 110', 0.9);
    dot(ctx, 604, 244, 34, '#ffd08a');
    for (const [x, y, w] of [
      [430, 150, 130],
      [240, 188, 90],
      [650, 176, 100],
    ]) {
      ctx.fillStyle = 'rgba(255, 150, 130, 0.35)';
      ctx.beginPath();
      ctx.ellipse(x, y, w, 7, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    skyline(ctx);

    corrugated(ctx, 0, 236, 236, 250, '#43565e', 11);
    corrugated(ctx, 566, 222, 234, 264, '#66414a', 23);
    corrugated(ctx, 236, 282, 330, 204, '#4a3d58', 31);
    for (const [x, y, w] of [
      [0, 236, 236],
      [236, 282, 330],
      [566, 222, 234],
    ]) {
      fill(ctx, '#2c1a2c', x, y - 6, w, 9);
      fill(ctx, 'rgba(255, 190, 130, 0.5)', x, y - 6, w, 2);
    }
    // Patched panels and a faded painted board on each side.
    corrugated(ctx, 92, 300, 64, 92, '#6a5a48', 41);
    corrugated(ctx, 640, 340, 80, 74, '#3d5560', 43);
    for (const [x, y] of [
      [170, 262],
      [586, 250],
    ]) {
      fill(ctx, '#2a1c28', x - 4, y - 4, 56, 46);
      fill(ctx, '#65525a', x, y, 48, 38);
      // What is left of an old painted ring: pale, broken and with no centre.
      ctx.strokeStyle = 'rgba(64, 40, 56, 0.4)';
      ctx.lineWidth = 3;
      for (const from of [0.3, 2.5, 4.4]) {
        ctx.beginPath();
        ctx.arc(x + 24, y + 19, 11, from, from + 1.1);
        ctx.stroke();
      }
      // Peeled through to the wood, with a plank line across it.
      fill(ctx, 'rgba(28, 16, 30, 0.45)', x, y + 18, 48, 2);
      fill(ctx, '#65525a', x + 27, y + 8, 9, 7);
    }
    // Downpipe and stacked tins.
    line(ctx, '#2b3138', 9, [
      [232, 240],
      [232, 448],
    ]);
    for (const [x, y] of [
      [72, 426],
      [96, 426],
      [84, 402],
      [700, 428],
      [724, 428],
    ]) {
      fill(ctx, '#777a86', x - 11, y - 11, 22, 24);
      fill(ctx, 'rgba(20, 8, 30, 0.45)', x + 3, y - 11, 8, 24);
      fill(ctx, '#8c3a40', x - 11, y - 4, 22, 9);
    }
    hung = [];
    for (const [x0, y0, x1, y1, sag] of STRINGS) {
      hung.push(...lampString(ctx, x0, y0, x1, y1, sag, 9));
    }
  },

  live(ctx, t) {
    lamps(ctx, hung, t);
    // Smoke from two chimneys.
    for (const [x, y] of [
      [318, 204],
      [516, 196],
    ]) {
      for (let i = 0; i < 4; i++) {
        const k = (t * 0.16 + i / 4) % 1;
        dot(
          ctx,
          x + k * 34 + Math.sin(k * 7) * 5,
          y - k * 66,
          4 + k * 11,
          `rgba(220, 190, 205, ${0.22 * (1 - k)})`
        );
      }
    }
    // Washing on the line stirs.
    const colors = ['#a8505e', '#b9a27e', '#4f8a8c'];
    for (let i = 0; i < 3; i++) {
      const x = 92 + i * 34;
      const sway = Math.sin(t * 1.7 + i) * 4;
      poly(ctx, colors[i], [
        [x, 196],
        [x + 22, 196],
        [x + 22 + sway, 222],
        [x + sway, 224],
      ]);
    }
    line(ctx, 'rgba(20, 8, 24, 0.8)', 1.5, [
      [56, 194],
      [232, 198],
    ]);
  },

  flat(ctx, y, depth, t) {
    const h = 26 - depth * 2;
    const sway = Math.sin(t * 0.8 + depth) * 3;
    fill(ctx, depth === 3 ? '#5b4a66' : '#57606c', 56, y, 688, h);
    for (let x = 56 + sway; x < 744; x += 13) {
      if (x < 56) continue;
      poly(ctx, depth === 3 ? '#5b4a66' : '#57606c', [
        [x, y + 1],
        [x + 6.5, y - 7],
        [x + 13, y + 1],
      ]);
      fill(ctx, 'rgba(255, 224, 200, 0.14)', x + 1, y, 3, h);
      fill(ctx, 'rgba(14, 4, 20, 0.35)', x + 8, y, 3, h);
    }
    fill(ctx, 'rgba(255, 196, 130, 0.45)', 56, y, 688, 1.5);
  },
};
