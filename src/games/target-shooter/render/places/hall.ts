// Pendulum Hall at nine: tall windows, longcase clocks and one enormous dial
// filling the end wall.

import type { Ctx } from '../kit';
import {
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

const DIAL = { x: 400, y: 266, r: 152 };

function arched(ctx: Ctx, x: number, moon: boolean): void {
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(x - 46, 356);
    ctx.lineTo(x - 46, 172);
    ctx.quadraticCurveTo(x - 46, 120, x, 100);
    ctx.quadraticCurveTo(x + 46, 120, x + 46, 172);
    ctx.lineTo(x + 46, 356);
    ctx.closePath();
  };
  path();
  ctx.fillStyle = ramp(ctx, 100, 356, ['#0b1140', '#243a84', '#41599c']);
  ctx.fill();
  stars(ctx, x, 26, x - 40, x + 40, 130, 300, 0.9);
  if (moon) {
    glow(ctx, x + 6, 172, 46, '220, 232, 255', 0.8);
    dot(ctx, x + 6, 172, 17, '#f0f2e4');
    dot(ctx, x + 1, 168, 4, '#cfd4cc');
    dot(ctx, x + 12, 178, 3, '#cfd4cc');
  }
  line(ctx, '#12102c', 5, [
    [x, 102],
    [x, 356],
  ]);
  for (const y of [190, 272]) {
    line(ctx, '#12102c', 5, [
      [x - 46, y],
      [x + 46, y],
    ]);
  }
  path();
  ctx.strokeStyle = '#5a5480';
  ctx.lineWidth = 8;
  ctx.stroke();
}

function dial(ctx: Ctx): void {
  const { x, y, r } = DIAL;
  dot(ctx, x, y, r + 16, '#0d0b22');
  dot(ctx, x, y, r + 9, '#6e5424');
  dot(ctx, x, y, r, '#26224e');
  dot(ctx, x, y, r - 34, '#1f1c42');
  ctx.strokeStyle = '#8a6c30';
  ctx.lineWidth = 2;
  for (const k of [r - 8, r - 34, r - 82]) {
    ctx.beginPath();
    ctx.arc(x, y, k, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    const long = i % 5 === 0;
    const from = r - (long ? 30 : 16);
    line(ctx, long ? '#a98a46' : '#5d4c2c', long ? 6 : 2, [
      [x + Math.cos(a) * from, y + Math.sin(a) * from],
      [x + Math.cos(a) * (r - 11), y + Math.sin(a) * (r - 11)],
    ]);
  }
}

const CASES = [92, 708] as const;

export const HALL: Place = {
  crowd: {
    back: '#2c2658',
    front: '#110d28',
    rim: 'rgba(184, 176, 255, 0.38)',
  },

  paint(ctx) {
    masonry(
      ctx,
      0,
      56,
      800,
      372,
      62,
      30,
      ['#242248', '#28264e', '#201e42'],
      '#151430',
      17
    );
    fill(
      ctx,
      ramp(ctx, 56, 428, [
        'rgba(6, 4, 22, 0.75)',
        'rgba(6, 4, 22, 0)',
        'rgba(6, 4, 22, 0.4)',
      ]),
      0,
      56,
      800,
      372
    );
    arched(ctx, 178, false);
    arched(ctx, 622, true);
    dial(ctx);

    // Longcase clocks against the walls.
    for (const x of CASES) {
      fill(ctx, '#140e24', x - 30, 196, 60, 252);
      poly(ctx, '#140e24', [
        [x - 36, 200],
        [x, 164],
        [x + 36, 200],
      ]);
      fill(ctx, '#3a2440', x - 24, 254, 48, 140);
      dot(ctx, x, 222, 20, '#b8a77e');
      line(ctx, '#241424', 2.5, [
        [x, 209],
        [x, 222],
        [x + 10, 226],
      ]);
      fill(ctx, '#6e5424', x - 32, 246, 64, 5);
      fill(ctx, '#6e5424', x - 32, 398, 64, 5);
    }

    // A chequered floor running away from us.
    fill(ctx, '#1a1636', 0, 424, 800, 62);
    for (let row = 0; row < 3; row++) {
      const y = 424 + row * 21;
      const w = 44 + row * 14;
      for (let i = -12; i < 12; i++) {
        if ((i + row) % 2) continue;
        fill(ctx, '#2e2a5a', 400 + i * w, y, w, 21);
      }
    }
  },

  live(ctx, t) {
    const { x, y } = DIAL;
    const minute = -Math.PI / 2 + t * 0.05;
    const hour = Math.PI + t * 0.004;
    ctx.lineCap = 'round';
    line(ctx, '#7c6232', 9, [
      [x, y],
      [x + Math.cos(hour) * 74, y + Math.sin(hour) * 74],
    ]);
    line(ctx, '#8e7440', 5, [
      [x, y],
      [x + Math.cos(minute) * 112, y + Math.sin(minute) * 112],
    ]);
    ctx.lineCap = 'butt';
    dot(ctx, x, y, 12, '#8e7440');

    for (const cx of CASES) {
      const a = Math.sin(t * 2.4 + cx) * 0.3;
      const bx = cx + Math.sin(a) * 88;
      const by = 270 + Math.cos(a) * 88;
      line(ctx, '#8a6c30', 2.5, [
        [cx, 270],
        [bx, by],
      ]);
      dot(ctx, bx, by, 11, '#b08a3c');
      dot(ctx, bx - 3, by - 3, 4, '#e0c070');
    }

    // Wheels of the works turning up in the dark.
    for (const [gx, gy, r, dir] of [
      [278, 116, 34, 1],
      [327, 98, 20, -1.7],
      [520, 108, 28, -1.2],
    ]) {
      ctx.save();
      ctx.translate(gx, gy);
      ctx.rotate(t * 0.25 * dir);
      ctx.fillStyle = '#4a3a22';
      for (let i = 0; i < 10; i++) {
        ctx.rotate(Math.PI / 5);
        ctx.fillRect(-4, -r - 6, 8, 9);
      }
      ctx.strokeStyle = '#4a3a22';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(0, 0, r - 2, 0, Math.PI * 2);
      ctx.moveTo(-r, 0);
      ctx.lineTo(r, 0);
      ctx.moveTo(0, -r);
      ctx.lineTo(0, r);
      ctx.stroke();
      ctx.restore();
    }

    // Moonlight lying across the floor.
    poly(ctx, 'rgba(170, 190, 255, 0.05)', [
      [580, 180],
      [668, 180],
      [540, 448],
      [380, 448],
    ]);
  },

  flat(ctx, y, depth, t) {
    const h = 26 - depth * 2;
    const metal = depth === 3 ? '#5c4a2a' : '#766034';
    for (let i = 0, x = 74; x < 740; i++, x += 42) {
      ctx.save();
      ctx.translate(x, y + 7);
      ctx.rotate((i % 2 ? -1 : 1) * t * 0.6);
      ctx.fillStyle = metal;
      for (let k = 0; k < 8; k++) {
        ctx.rotate(Math.PI / 4);
        ctx.fillRect(-3.5, -15, 7, 7);
      }
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      dot(ctx, x, y + 7, 3.5, '#1a1630');
    }
    fill(ctx, '#221c3c', 56, y + 9, 688, h - 9);
    fill(ctx, metal, 56, y + 8, 688, 3);
    fill(ctx, metal, 56, y + h - 2, 688, 2);
  },
};
