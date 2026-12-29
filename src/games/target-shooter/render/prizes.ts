// Prizes strung down the sides of the booth, outside where the sights can go.
// The pinwheels turn with the wind.

import { dot, line, poly } from './places/shared';
import { BRASS, BRASS_HI, CREAM, INK, starPath, type Ctx } from './kit';

const COLORS = ['#c2495a', '#f0b429', '#4fa3a0', '#8a6cc0'] as const;

function pinwheel(ctx: Ctx, x: number, y: number, turn: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  for (let i = 0; i < 4; i++) {
    ctx.rotate(Math.PI / 2);
    poly(ctx, COLORS[i], [
      [0, 0],
      [17, -3],
      [9, 12],
    ]);
  }
  ctx.restore();
  dot(ctx, x, y, 3.5, BRASS_HI);
}

function rosette(ctx: Ctx, x: number, y: number, color: string): void {
  poly(ctx, color, [
    [x - 5, y + 6],
    [x - 10, y + 28],
    [x - 3, y + 22],
    [x + 1, y + 29],
    [x + 2, y + 6],
  ]);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    dot(ctx, x + Math.cos(a) * 9, y + Math.sin(a) * 9, 4, color);
  }
  dot(ctx, x, y, 8, CREAM);
  ctx.fillStyle = BRASS;
  starPath(ctx, x, y, 6);
  ctx.fill();
}

/** A tin drum: the sort of prize nobody ever wins. */
function drum(ctx: Ctx, x: number, y: number): void {
  ctx.fillStyle = '#8c2c39';
  ctx.fillRect(x - 13, y - 10, 26, 22);
  ctx.fillStyle = BRASS;
  ctx.fillRect(x - 15, y - 12, 30, 5);
  ctx.fillRect(x - 15, y + 10, 30, 5);
  for (let i = -13; i < 12; i += 9) {
    line(ctx, CREAM, 1.2, [
      [x + i, y - 7],
      [x + i + 4.5, y + 10],
      [x + i + 9, y - 7],
    ]);
  }
}

export function drawPrizes(ctx: Ctx, t: number, wind: number): void {
  const lean = wind * 3;
  for (const [x, side] of [
    [30, 0],
    [770, 1],
  ]) {
    const sway = Math.sin(t * 1.5 + side * 2) * 2 + lean;
    line(ctx, INK, 1.5, [
      [x, 62],
      [x + sway * 0.5, 190],
    ]);
    pinwheel(
      ctx,
      x + sway * 0.3,
      126,
      (side ? -1 : 1) * t * (1.4 + Math.abs(wind) * 3)
    );
    if (side) drum(ctx, x + sway * 0.5, 202);
    else rosette(ctx, x + sway * 0.5, 196, COLORS[2]);
    line(ctx, INK, 1.5, [
      [x, 214],
      [x + sway, 330],
    ]);
    rosette(ctx, x + sway * 0.8, 304, COLORS[side ? 3 : 0]);
    pinwheel(
      ctx,
      x + sway,
      356,
      (side ? 1 : -1) * t * (1.1 + Math.abs(wind) * 3) + 0.6
    );
  }
}
