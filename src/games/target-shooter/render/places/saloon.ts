// Inside the Jack-Box Saloon after nightfall: gas lamps, a gilt steamer over
// the bar, swing doors onto a blue street.

import type { Ctx } from '../kit';
import {
  boards,
  dot,
  fill,
  glow,
  line,
  poly,
  ramp,
  stars,
  type Place,
} from './shared';

function wallpaper(ctx: Ctx): void {
  fill(
    ctx,
    ramp(ctx, 60, 340, ['#2a0f18', '#4c1f2a', '#451b25']),
    0,
    0,
    800,
    486
  );
  for (let x = 60; x < 760; x += 46) {
    fill(ctx, 'rgba(255, 196, 140, 0.05)', x, 60, 18, 280);
    for (let y = 108; y < 320; y += 46) {
      poly(ctx, 'rgba(230, 170, 110, 0.11)', [
        [x + 9, y - 9],
        [x + 14, y],
        [x + 9, y + 9],
        [x + 4, y],
      ]);
    }
  }
}

/** A doorway onto the street: the night outside, past the doors. */
function doorway(ctx: Ctx, x: number): void {
  ctx.fillStyle = ramp(ctx, 190, 440, ['#101c4a', '#2c3c74', '#1a1f3c']);
  ctx.beginPath();
  ctx.moveTo(x - 56, 446);
  ctx.lineTo(x - 56, 240);
  ctx.arc(x, 240, 56, Math.PI, 0);
  ctx.lineTo(x + 56, 446);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#2a140c';
  ctx.lineWidth = 13;
  ctx.stroke();
  ctx.strokeStyle = '#8a5a2c';
  ctx.lineWidth = 3;
  ctx.stroke();
  stars(ctx, x, 16, x - 46, x + 46, 196, 262, 0.8);
  // Houses across the way, windows lit.
  poly(ctx, '#0c1028', [
    [x - 56, 360],
    [x - 56, 306],
    [x - 26, 286],
    [x + 2, 306],
    [x + 2, 290],
    [x + 56, 290],
    [x + 56, 360],
  ]);
  for (const [wx, wy] of [
    [x - 38, 316],
    [x - 18, 334],
    [x + 16, 304],
    [x + 34, 326],
  ]) {
    fill(ctx, '#e8b060', wx, wy, 8, 11);
  }
}

function steamerPainting(ctx: Ctx): void {
  fill(ctx, '#1c0c08', 292, 130, 216, 148);
  fill(ctx, '#8a6428', 297, 135, 206, 138);
  fill(ctx, '#c9973d', 301, 139, 198, 130);
  fill(
    ctx,
    ramp(ctx, 148, 262, ['#27305c', '#a4566a', '#d98a58']),
    309,
    147,
    182,
    114
  );
  fill(ctx, '#2c3862', 309, 224, 182, 37);
  // Hull, deck houses, funnels and the wheel.
  poly(ctx, '#2a1a24', [
    [338, 220],
    [456, 220],
    [444, 236],
    [350, 236],
  ]);
  fill(ctx, '#9c8468', 356, 204, 74, 16);
  fill(ctx, '#86705a', 368, 192, 44, 12);
  fill(ctx, '#3a2030', 378, 170, 9, 22);
  fill(ctx, '#3a2030', 396, 170, 9, 22);
  ctx.strokeStyle = '#8c2c39';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(442, 228, 13, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    fill(
      ctx,
      'rgba(240, 190, 130, 0.35)',
      326 + i * 38,
      242 + (i % 2) * 8,
      24,
      2
    );
  }
  // Years of smoke: it must not compete with what pops up in front.
  fill(ctx, 'rgba(30, 10, 10, 0.42)', 301, 139, 198, 130);
}

const LAMPS = [
  [236, 196],
  [564, 196],
] as const;

export const SALOON: Place = {
  crowd: {
    back: '#3a1a20',
    front: '#190a0e',
    rim: 'rgba(255, 186, 104, 0.4)',
  },

  paint(ctx) {
    wallpaper(ctx);
    // Ceiling beams.
    boards(ctx, 0, 56, 800, 34, 90, ['#2c170e', '#341c11'], 5);
    fill(ctx, '#1c0d07', 0, 88, 800, 7);

    steamerPainting(ctx);
    doorway(ctx, 136);
    doorway(ctx, 664);

    // Wainscot and chair rail.
    boards(ctx, 198, 326, 404, 160, 34, ['#3a2015', '#44281a', '#361c12'], 9);
    fill(ctx, '#a2702f', 198, 320, 404, 7);
    fill(ctx, 'rgba(255, 226, 160, 0.6)', 198, 320, 404, 2);

    // The piano in the corner and the stair rail opposite.
    fill(ctx, '#1d0c0a', 214, 350, 108, 98);
    fill(ctx, '#2e1610', 220, 356, 96, 26);
    fill(ctx, '#b8a888', 220, 390, 96, 13);
    for (let x = 226; x < 316; x += 11) fill(ctx, '#180c0c', x, 390, 5, 8);
    for (let i = 0; i < 7; i++) {
      const x = 470 + i * 21;
      line(ctx, '#2a140d', 7, [
        [x, 448],
        [x, 396 - i * 9],
      ]);
      dot(ctx, x, 412 - i * 6, 6, '#2a140d');
    }
    line(ctx, '#7a4a26', 9, [
      [462, 398],
      [600, 339],
    ]);

    // Lamp brackets.
    for (const [x, y] of LAMPS) {
      line(ctx, '#8a6428', 4, [
        [x, y + 34],
        [x, y + 14],
      ]);
      dot(ctx, x, y + 36, 8, '#8a6428');
      poly(ctx, '#b8883a', [
        [x - 11, y + 14],
        [x + 11, y + 14],
        [x + 6, y + 6],
        [x - 6, y + 6],
      ]);
    }
  },

  live(ctx, t) {
    for (const [x, y] of LAMPS) {
      const f = 0.82 + Math.sin(t * 9 + x) * 0.08 + Math.sin(t * 23 + x) * 0.05;
      glow(ctx, x, y - 4, 74, '255, 172, 80', f * 0.7);
      ctx.fillStyle = 'rgba(255, 236, 190, 0.95)';
      ctx.beginPath();
      ctx.ellipse(x, y - 2, 5, 9 * f, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    // A wheel of candles, turning a little on its chain.
    const sway = Math.sin(t * 0.9) * 5;
    line(ctx, '#241008', 2, [
      [400, 94],
      [400 + sway, 116],
    ]);
    ctx.strokeStyle = '#6e4a1c';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.ellipse(400 + sway, 118, 52, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = -2; i <= 2; i++) {
      const x = 400 + sway + i * 24;
      const y = 118 - (i % 2 === 0 ? 7 : 3);
      fill(ctx, '#c9b494', x - 2, y - 9, 4, 9);
      glow(
        ctx,
        x,
        y - 12,
        14,
        '255, 190, 100',
        0.7 + Math.sin(t * 11 + i) * 0.2
      );
      dot(ctx, x, y - 12, 2.2, '#fff2c0');
    }
    // Swing doors still rocking from whoever came in last.
    for (const x of [136, 664]) {
      for (const side of [-1, 1]) {
        const open = Math.sin(t * 2.1 + x) * 0.12 + 0.12;
        const hinge = x + side * 50;
        const w = 46 * (1 - open);
        const left = side < 0 ? hinge : hinge - w;
        boards(ctx, left, 336, w, 62, 11, ['#6a3c20', '#5a321a'], 3);
        fill(ctx, '#3a1f10', left, 336, w, 5);
        fill(ctx, '#3a1f10', left, 393, w, 5);
      }
    }
  },

  flat(ctx, y, depth) {
    const h = 26 - depth * 2;
    fill(ctx, 'rgba(24, 8, 10, 0.9)', 56, y + 3, 688, h - 3);
    const wood = depth === 3 ? '#5e3422' : '#74422a';
    for (let x = 64; x < 740; x += 18) {
      fill(ctx, wood, x, y + 2, 7, h - 4);
      dot(ctx, x + 3.5, y + h * 0.55, 5, wood);
    }
    fill(ctx, wood, 56, y - 4, 688, 7);
    fill(ctx, 'rgba(255, 214, 150, 0.5)', 56, y - 4, 688, 1.5);
    fill(ctx, wood, 56, y + h - 4, 688, 4);
  },
};
