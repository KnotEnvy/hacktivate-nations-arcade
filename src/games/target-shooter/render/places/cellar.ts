// The Trick Cellar at midnight: brick vaults, barrels, copper pipes and
// lanterns that swing on their chains.

import type { Ctx } from '../kit';
import {
  boards,
  dot,
  fill,
  glow,
  line,
  masonry,
  poly,
  ramp,
  stars,
  type Place,
} from './shared';

function barrel(ctx: Ctx, x: number, y: number, r: number): void {
  dot(ctx, x, y, r, '#46281a');
  dot(ctx, x, y, r - 5, '#35190f');
  ctx.strokeStyle = '#6a5a4a';
  ctx.lineWidth = 3;
  for (const k of [r - 2, r * 0.62]) {
    ctx.beginPath();
    ctx.arc(x, y, k, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = -1; i <= 1; i++) {
    line(ctx, 'rgba(12, 4, 2, 0.5)', 1.5, [
      [x + i * r * 0.35, y - r * 0.7],
      [x + i * r * 0.35, y + r * 0.7],
    ]);
  }
  dot(ctx, x, y, 3.5, '#1a0c06');
}

function arch(ctx: Ctx, x: number, half: number): void {
  ctx.fillStyle = 'rgba(8, 2, 6, 0.55)';
  ctx.beginPath();
  ctx.moveTo(x - half, 448);
  ctx.lineTo(x - half, 250);
  ctx.quadraticCurveTo(x - half, 148, x, 148);
  ctx.quadraticCurveTo(x + half, 148, x + half, 250);
  ctx.lineTo(x + half, 448);
  ctx.closePath();
  ctx.fill();
  // Voussoirs round the top.
  for (let i = 0; i <= 14; i++) {
    const a = Math.PI + (i / 14) * Math.PI;
    ctx.save();
    ctx.translate(x + Math.cos(a) * (half + 7), 250 + Math.sin(a) * 109);
    ctx.rotate(a + Math.PI / 2);
    fill(ctx, i % 2 ? '#6a3a2c' : '#5a3024', -10, -9, 20, 18);
    ctx.restore();
  }
}

function web(ctx: Ctx, x: number, y: number, dir: number): void {
  ctx.strokeStyle = 'rgba(230, 224, 214, 0.2)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  for (let i = 0; i <= 4; i++) {
    const a = (i / 4) * (Math.PI / 2);
    ctx.moveTo(x, y);
    ctx.lineTo(x + dir * Math.cos(a) * 70, y + Math.sin(a) * 70);
  }
  for (const r of [22, 40, 58]) {
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * (Math.PI / 2);
      const b = ((i + 1) / 4) * (Math.PI / 2);
      ctx.moveTo(x + dir * Math.cos(a) * r, y + Math.sin(a) * r);
      ctx.lineTo(x + dir * Math.cos(b) * r, y + Math.sin(b) * r);
    }
  }
  ctx.stroke();
}

const LANTERNS = [126, 674] as const;

export const CELLAR: Place = {
  crowd: {
    back: '#341a16',
    front: '#140807',
    rim: 'rgba(255, 164, 84, 0.4)',
  },

  paint(ctx) {
    masonry(
      ctx,
      0,
      56,
      800,
      430,
      40,
      18,
      ['#4a241e', '#552a22', '#40201c', '#4e2c28'],
      '#22100f',
      29
    );
    arch(ctx, 166, 80);
    arch(ctx, 400, 118);
    arch(ctx, 634, 80);
    for (const [x, y, r] of [
      [128, 414, 36],
      [204, 414, 36],
      [166, 354, 34],
      [596, 414, 36],
      [672, 414, 36],
    ]) {
      barrel(ctx, x, y, r);
    }
    // Crates.
    for (const [x, y, s] of [
      [318, 388, 60],
      [426, 402, 46],
    ]) {
      boards(ctx, x, y, s, s, 15, ['#5e3c22', '#523318'], x);
      ctx.strokeStyle = '#2a160a';
      ctx.lineWidth = 5;
      ctx.strokeRect(x, y, s, s);
      line(ctx, '#2a160a', 4, [
        [x, y],
        [x + s, y + s],
      ]);
    }
    // A barred window up at street level, midnight beyond it.
    fill(ctx, '#1a0c0a', 358, 78, 84, 58);
    fill(ctx, ramp(ctx, 82, 130, ['#04061a', '#141c4a']), 364, 82, 72, 48);
    stars(ctx, 4, 18, 368, 430, 86, 124, 1);
    dot(ctx, 418, 96, 8, '#eef0dc');
    dot(ctx, 414, 93, 7, '#070a20');
    for (let x = 376; x < 434; x += 15) fill(ctx, '#2c2c34', x, 80, 4, 52);
    // Copper pipes with their flanges.
    for (const [from, to] of [
      [
        [56, 108],
        [340, 108],
      ],
      [
        [460, 108],
        [744, 108],
      ],
      [
        [76, 108],
        [76, 448],
      ],
      [
        [724, 108],
        [724, 448],
      ],
    ] as const) {
      line(ctx, '#3a1c12', 13, [from, to]);
      line(ctx, '#a05c34', 8, [from, to]);
      line(ctx, 'rgba(255, 206, 160, 0.45)', 2, [from, to]);
    }
    for (const [x, y] of [
      [180, 108],
      [620, 108],
      [76, 260],
      [724, 260],
    ]) {
      dot(ctx, x, y, 9, '#7a4426');
      dot(ctx, x, y, 3, '#d49a6c');
    }
    web(ctx, 58, 118, 1);
    web(ctx, 742, 118, -1);
    fill(ctx, '#241008', 0, 444, 800, 42);
  },

  live(ctx, t) {
    for (const x of LANTERNS) {
      const a = Math.sin(t * 1.3 + x) * 0.09;
      const lx = x + Math.sin(a) * 110;
      const ly = 74 + Math.cos(a) * 110;
      line(ctx, '#171015', 2.5, [
        [x, 66],
        [lx, ly - 18],
      ]);
      const f = 0.8 + Math.sin(t * 13 + x) * 0.09 + Math.sin(t * 31 + x) * 0.06;
      glow(ctx, lx, ly, 112, '255, 150, 60', f * 0.62);
      poly(ctx, '#1c1218', [
        [lx - 15, ly - 18],
        [lx + 15, ly - 18],
        [lx + 8, ly - 26],
        [lx - 8, ly - 26],
      ]);
      fill(ctx, '#ffca6a', lx - 10, ly - 17, 20, 30);
      dot(ctx, lx, ly - 1, 6 * f, '#fff2c4');
      for (const dx of [-11, -1.5, 8]) {
        fill(ctx, '#1c1218', lx + dx, ly - 18, 3, 32);
      }
      fill(ctx, '#1c1218', lx - 15, ly + 12, 30, 6);
    }
    // Drips from the pipe and dust in the lamplight.
    const drip = (t * 0.55) % 1;
    dot(ctx, 620, 116 + drip * drip * 320, 2.2, 'rgba(170, 206, 230, 0.6)');
    for (let i = 0; i < 16; i++) {
      const x = 220 + ((i * 137) % 370) + Math.sin(t * 0.4 + i) * 14;
      const y = 140 + ((i * 89 + t * 6) % 240);
      fill(ctx, 'rgba(255, 210, 150, 0.3)', x, y, 1.6, 1.6);
    }
  },

  flat(ctx, y, depth) {
    const h = 26 - depth * 2;
    masonry(
      ctx,
      56,
      y,
      688,
      h,
      34,
      h / 2,
      depth === 3 ? ['#5c342a', '#6a3c30'] : ['#74423a', '#804a38'],
      '#2a1412',
      depth * 7
    );
    fill(ctx, '#8a6a52', 56, y - 4, 688, 5);
    fill(ctx, 'rgba(255, 196, 130, 0.5)', 56, y - 4, 688, 1.5);
  },
};
