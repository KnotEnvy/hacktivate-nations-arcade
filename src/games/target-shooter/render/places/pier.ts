// Gust Pier late at night: open water, a full moon behind running cloud, a
// lighthouse and everything loose streaming in the wind.

import { createRng } from '@/games/shared/fx/juice';
import { dot, fill, glow, line, poly, ramp, stars, type Place } from './shared';

const HORIZON = 272;
const POSTS = [112, 262, 538, 688] as const;
const LAMPS = [
  [188, 236],
  [612, 236],
] as const;

export const PIER: Place = {
  crowd: {
    back: '#182c48',
    front: '#060c18',
    rim: 'rgba(156, 206, 255, 0.4)',
  },

  paint(ctx) {
    fill(
      ctx,
      ramp(ctx, 50, HORIZON, ['#03081e', '#0f2448', '#27547a']),
      0,
      0,
      800,
      HORIZON
    );
    stars(ctx, 13, 110, 40, 760, 60, 240, 0.85);
    glow(ctx, 604, 136, 86, '206, 226, 255', 0.75);
    dot(ctx, 604, 136, 30, '#eef1e2');
    for (const [x, y, r] of [
      [594, 126, 7],
      [614, 144, 5],
      [602, 150, 3],
    ]) {
      dot(ctx, x, y, r, '#d2d8cc');
    }
    // A headland with the light on it.
    poly(ctx, '#071224', [
      [0, HORIZON],
      [0, 238],
      [78, 222],
      [150, 250],
      [222, HORIZON],
    ]);
    poly(ctx, '#b9b4ae', [
      [104, 232],
      [110, 184],
      [124, 184],
      [130, 238],
    ]);
    fill(ctx, '#8c2c39', 108, 200, 18, 9);
    fill(ctx, '#ffe7a3', 110, 174, 14, 10);
    poly(ctx, '#16101c', [
      [106, 174],
      [117, 162],
      [128, 174],
    ]);

    fill(
      ctx,
      ramp(ctx, HORIZON, 486, ['#153456', '#0a1c34', '#040a16']),
      0,
      HORIZON,
      800,
      486 - HORIZON
    );
    fill(ctx, 'rgba(180, 214, 255, 0.35)', 0, HORIZON, 800, 1.5);
    // A boat riding far out.
    poly(ctx, '#050c18', [
      [486, 280],
      [530, 280],
      [522, 289],
      [494, 289],
    ]);
    line(ctx, '#050c18', 2, [
      [508, 280],
      [508, 254],
    ]);
    poly(ctx, '#0a1626', [
      [510, 256],
      [524, 276],
      [510, 276],
    ]);
    dot(ctx, 508, 252, 2, '#ffd98a');

    // Pier posts, rope rail and lamp standards.
    for (const x of POSTS) {
      fill(ctx, '#1b1a22', x - 8, 368, 16, 118);
      fill(ctx, 'rgba(150, 200, 255, 0.3)', x - 8, 368, 3, 118);
      fill(ctx, '#2a2832', x - 11, 362, 22, 9);
    }
    const spans = [56, ...POSTS, 744];
    for (let i = 0; i + 1 < spans.length; i++) {
      ctx.strokeStyle = '#6a5a44';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(spans[i], 376);
      ctx.quadraticCurveTo(
        (spans[i] + spans[i + 1]) / 2,
        402,
        spans[i + 1],
        376
      );
      ctx.stroke();
    }
    for (const [x, y] of LAMPS) {
      line(ctx, '#0c0e18', 7, [
        [x, 448],
        [x, y - 8],
      ]);
      line(ctx, '#0c0e18', 4, [
        [x, y - 8],
        [x + (x < 400 ? 24 : -24), y - 8],
      ]);
    }
  },

  live(ctx, t) {
    // Cloud running fast over the moon.
    const rng = createRng(5);
    for (let i = 0; i < 6; i++) {
      const w = 90 + rng() * 120;
      const speed = 16 + rng() * 26;
      const x = ((rng() * 1000 + t * speed) % 1100) - 150;
      const y = 92 + rng() * 120;
      ctx.fillStyle = 'rgba(60, 86, 128, 0.3)';
      ctx.beginPath();
      ctx.ellipse(x, y, w * 0.62, 11, 0, 0, Math.PI * 2);
      ctx.ellipse(x + w * 0.25, y - 7, w * 0.34, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // The beam sweeps round.
    const sweep = Math.sin(t * 0.7);
    const reach = 420 * sweep;
    poly(ctx, `rgba(255, 236, 170, ${0.1 * Math.abs(sweep)})`, [
      [117, 178],
      [117 + reach, 138],
      [117 + reach, 208],
    ]);
    glow(ctx, 117, 178, 26, '255, 232, 160', 0.5 + 0.5 * Math.abs(sweep));
    // Moon on the water.
    for (let i = 0; i < 26; i++) {
      const y = HORIZON + 5 + i * 6.5;
      const spread = 8 + i * 2.6;
      const x = 604 + Math.sin(t * 2.3 + i * 2.1) * spread;
      const w = 6 + ((i * 7) % 19) + Math.sin(t * 3 + i) * 4;
      fill(ctx, `rgba(214, 232, 255, ${0.5 - i * 0.015})`, x - w / 2, y, w, 2);
    }
    // Swell.
    ctx.strokeStyle = 'rgba(120, 170, 220, 0.2)';
    ctx.lineWidth = 1.5;
    for (let row = 0; row < 6; row++) {
      const y = 292 + row * 25;
      const drift = (t * (14 + row * 5)) % 70;
      ctx.beginPath();
      for (let x = -70 + drift; x < 820; x += 70) {
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(x + 18, y - 5 - row * 0.6, x + 36, y);
      }
      ctx.stroke();
    }
    for (const [x, y] of LAMPS) {
      const hx = x + (x < 400 ? 24 : -24);
      const a = Math.sin(t * 2.6 + x) * 0.28 + 0.2;
      const lx = hx + Math.sin(a) * 18;
      const ly = y - 8 + Math.cos(a) * 18;
      line(ctx, '#0c0e18', 2, [
        [hx, y - 8],
        [lx, ly],
      ]);
      glow(ctx, lx, ly + 8, 56, '255, 190, 100', 0.6);
      fill(ctx, '#ffd98a', lx - 6, ly, 12, 16);
      fill(ctx, '#1a1420', lx - 8, ly - 3, 16, 4);
      fill(ctx, '#1a1420', lx - 8, ly + 15, 16, 4);
    }
    // Pennants streaming from the lamp standards.
    for (const [x, y] of LAMPS) {
      for (let i = 0; i < 2; i++) {
        const top = y - 26 + i * 40;
        const flap = Math.sin(t * 9 + i * 2 + x) * 6;
        poly(ctx, i ? '#8c2c39' : '#b9a27e', [
          [x, top],
          [x + 26, top + 3 + flap * 0.5],
          [x + 52, top + 6 + flap],
          [x, top + 15],
        ]);
      }
    }
  },

  flat(ctx, y, depth, t) {
    const h = 26 - depth * 2;
    // Painted tin waves, the oldest trick in a gallery.
    for (let row = 0; row < 2; row++) {
      const shift = Math.sin(t * 1.3 + depth + row * 2.4) * 9;
      const top = y + row * 8 - 3;
      ctx.fillStyle = row
        ? depth === 3
          ? '#1d4666'
          : '#245a7a'
        : depth === 3
          ? '#2c5c78'
          : '#367691';
      ctx.beginPath();
      ctx.moveTo(56, y + h);
      ctx.lineTo(56, top + 5);
      for (let x = 56; x < 744; x += 32) {
        const k = Math.max(56, Math.min(744, x + shift + row * 16));
        ctx.quadraticCurveTo(k + 8, top - 7, Math.min(744, k + 16), top + 3);
        ctx.quadraticCurveTo(
          Math.min(744, k + 24),
          top + 9,
          Math.min(744, k + 32),
          top + 5
        );
      }
      ctx.lineTo(744, y + h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(214, 236, 255, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const shift = Math.sin(t * 1.3 + depth) * 9;
    for (let x = 72; x < 716; x += 32) {
      ctx.moveTo(x + shift, y);
      ctx.quadraticCurveTo(x + shift + 8, y - 9, x + shift + 16, y + 1);
    }
    ctx.stroke();
  },
};
