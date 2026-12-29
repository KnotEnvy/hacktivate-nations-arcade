// The parts of a sheet that move: belts, fans, sliding rulers and the toy box.

import { colOf, rowOf, solidTerrain, type Layout } from '../sim/board';
import { C, CELL, box, cellX, cellY, disc, frame, ring } from './kit';

type Ctx = CanvasRenderingContext2D;

const BELT_TURN: Record<string, number> = {
  beltR: 0,
  beltD: Math.PI / 2,
  beltL: Math.PI,
  beltU: -Math.PI / 2,
};

export function drawBelts(ctx: Ctx, layout: Layout, time: number): void {
  ctx.strokeStyle = '#e8c46a';
  ctx.lineWidth = 3;
  layout.terrain.forEach((t, cell) => {
    const turn = BELT_TURN[t];
    if (turn === undefined) return;
    ctx.save();
    ctx.translate(cellX(colOf(cell)) + CELL / 2, cellY(rowOf(cell)) + CELL / 2);
    ctx.rotate(turn);
    const slide = (time * 34) % (CELL / 2);
    for (let i = 0; i < 2; i++) {
      const x = -CELL / 2 + slide + (i * CELL) / 2;
      ctx.beginPath();
      ctx.moveTo(x - 5, -9);
      ctx.lineTo(x + 3, 0);
      ctx.lineTo(x - 5, 9);
      ctx.stroke();
    }
    ctx.restore();
  });
}

export function drawFans(ctx: Ctx, layout: Layout, time: number): void {
  layout.terrain.forEach((t, cell) => {
    if (t !== 'fan') return;
    const x = cellX(colOf(cell)) + CELL / 2;
    const y = cellY(rowOf(cell)) + CELL / 2;
    ctx.fillStyle = 'rgba(222,236,255,0.8)';
    for (let i = 0; i < 3; i++) {
      const a = time * 11 + (i * Math.PI * 2) / 3;
      ctx.beginPath();
      ctx.ellipse(
        x + Math.cos(a) * 8,
        y + Math.sin(a) * 8,
        9,
        4,
        a,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    disc(ctx, x, y, 3.5, C.brass);
    // Breeze: flyers slow down inside it.
    const k = (time * 0.6) % 1;
    ctx.globalAlpha = 0.35 * (1 - k);
    ring(ctx, x, y, 18 + k * CELL * 1.7, C.pencil, 2);
    ctx.globalAlpha = 1;
  });
}

export function drawRulers(ctx: Ctx, layout: Layout, phase: 0 | 1): void {
  if (!layout.hasRulers) return;
  layout.terrain.forEach((t, cell) => {
    if (t !== 'rulerA' && t !== 'rulerB') return;
    if (!solidTerrain(t, phase)) return;
    const x = cellX(colOf(cell));
    const y = cellY(rowOf(cell));
    ctx.fillStyle = 'rgba(5,12,30,0.35)';
    ctx.fillRect(x + 5, y + 7, CELL - 4, CELL - 8);
    box(ctx, x + 1, y + 3, CELL - 2, CELL - 8, 3, '#e8cf7a');
    frame(ctx, x + 1, y + 3, CELL - 2, CELL - 8, 3, '#7d6425', 1.5);
    ctx.strokeStyle = '#6a521c';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 1; i < 8; i++) {
      const tx = x + 1 + (i * (CELL - 2)) / 8;
      ctx.moveTo(tx, y + 4);
      ctx.lineTo(tx, y + (i % 2 ? 11 : 16));
    }
    ctx.stroke();
    disc(ctx, x + CELL / 2, y + CELL - 13, 4, '#7d6425');
  });
}

/** The box of finished toys the raiders are after. */
export function drawKeep(
  ctx: Ctx,
  layout: Layout,
  time: number,
  hurt: number,
  share: number
): void {
  const x = cellX(colOf(layout.keep)) + CELL / 2;
  const y = cellY(rowOf(layout.keep)) + CELL / 2;
  const pulse = hurt > 0 ? Math.sin(hurt * 40) * 3 * hurt : 0;
  ctx.save();
  ctx.translate(x + pulse, y);
  ctx.fillStyle = 'rgba(5,12,30,0.45)';
  ctx.fillRect(-20, -12, 46, 36);
  // Open lid.
  box(ctx, -23, -30, 46, 14, 4, '#8a4a2a');
  box(ctx, -20, -28, 40, 9, 3, '#a8623a');
  // Toys peeping out; fewer as the box is raided.
  if (share > 0.66) {
    disc(ctx, -12, -13, 7, '#4668a8');
    ring(ctx, -12, -13, 7, C.ink, 1.2);
  }
  if (share > 0.33) {
    box(ctx, 2, -22, 13, 13, 2, '#f0b429');
    frame(ctx, 2, -22, 13, 13, 2, C.ink, 1.2);
  }
  disc(ctx, -1, -13 + Math.sin(time * 3) * 1.5, 6, '#d8503f');
  box(ctx, -23, -13, 46, 34, 5, '#c0603a');
  box(ctx, -23, -13, 46, 9, 3, '#d9774c');
  frame(ctx, -23, -13, 46, 34, 5, C.ink, 2);
  ctx.fillStyle = C.brass;
  ctx.fillRect(-19, -13, 4, 34);
  ctx.fillRect(15, -13, 4, 34);
  box(ctx, -5, -6, 10, 12, 2, C.brass);
  disc(ctx, 0, 0, 2, C.ink);
  if (hurt > 0) {
    ctx.globalAlpha = Math.min(1, hurt * 2);
    frame(ctx, -26, -33, 52, 57, 8, C.bad, 4);
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}
