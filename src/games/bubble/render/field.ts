// The bubbles in the tank, in the air and on the way down, plus the aim preview.

import { blink, idleTime, mark } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { pointAt, type Trace } from '../core/aim';
import { isColor, type Board, type Placed, type Shot } from '../core/board';
import { cellX, cellY, key, lastSafeRow, LAUNCH_X, R } from '../core/geometry';
import type { BubbleRun } from '../core/run';
import { TINTS, type BubbleArt } from './bubbles';
import { disc, type Ctx } from './kit';

export interface Jolt {
  x: number;
  y: number;
  age: number;
}

export interface Preview {
  path: Trace;
  /** Where the shot would settle. */
  at: { x: number; y: number };
  pops: Placed[];
  drops: Placed[];
}

/** What the aimed shot would do, worked out on a copy of the board. */
export function preview(
  board: Board,
  shot: Shot,
  path: Trace,
  drop: number
): Preview {
  const { cell, struck } = path;
  const outcome = board.clone().land(shot, cell, struck);
  return {
    path,
    at: { x: cellX(cell.r, cell.c), y: cellY(cell.r, drop) },
    pops: outcome.popped.filter(
      b => key(b.r, b.c) !== key(cell.r, cell.c) && board.get(b.r, b.c)
    ),
    drops: outcome.dropped,
  };
}

export function drawBoard(
  ctx: Ctx,
  art: BubbleArt,
  run: BubbleRun,
  drop: number,
  time: number,
  jolt: Jolt | null
): void {
  const calm = getPlayerSettings().reducedMotion;
  const danger = run.tension > 0.7 || run.phase === 'over';
  const bottom = lastSafeRow(run.drop);
  for (const b of run.board.all()) {
    const phase = b.r * 1.7 + b.c * 0.9;
    let x = cellX(b.r, b.c);
    let y = cellY(b.r, drop);
    let squash = 0;
    if (!calm) {
      x += Math.sin(time * 1.3 + phase) * 0.6;
      y += Math.cos(time * 1.7 + phase) * 0.6;
      squash = Math.sin(time * 2.1 + phase) * 0.012;
      if (jolt && jolt.age < 0.5) {
        // A landing pushes its neighbours, which spring back.
        const dx = x - jolt.x;
        const dy = y - jolt.y;
        const d = Math.hypot(dx, dy);
        if (d > 1 && d < 110) {
          const push =
            Math.sin(jolt.age * 28) *
            Math.exp(-jolt.age * 9) *
            (1 - d / 110) *
            9;
          x += (dx / d) * push;
          y += (dy / d) * push;
          squash += push * 0.008;
        }
      }
      // The lowest bubbles tremble when the line is near.
      if (danger && b.r >= bottom - 1) x += Math.sin(time * 40 + phase) * 1.3;
    }
    art.draw(ctx, b.kind, x, y, {
      scaleX: 1 + squash,
      scaleY: 1 - squash,
      shimmer: idleTime(time) * 0.5 + phase,
    });
    if (danger && b.r >= bottom - 1) mark(ctx, 'danger', x, y, R);
    else if (!isColor(b.kind) && b.kind !== 'stone') {
      mark(ctx, 'pickup', x, y, R);
    }
    if (run.phase === 'over' && b.r > bottom) {
      const beat = blink(0.6 + Math.sin(time * 14) * 0.4);
      ctx.strokeStyle = `rgba(255, 90, 110, ${beat})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(x, y, R + 2, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
}

export function drawLoose(
  ctx: Ctx,
  art: BubbleArt,
  run: BubbleRun,
  time: number
): void {
  // Waiting to pop: swelling.
  for (const p of run.popping) {
    const swell = 1 + Math.max(0, 0.16 - p.delay) * 1.2;
    art.draw(ctx, p.kind, p.x, p.y, { scaleX: swell, scaleY: swell });
  }
  const calm = getPlayerSettings().reducedMotion;
  // A soapy streak behind anything falling fast, all filled in one go.
  if (!calm && run.falling.length) {
    ctx.fillStyle = 'rgba(190, 235, 255, 0.2)';
    ctx.beginPath();
    for (const f of run.falling) {
      if (f.vy <= 160) continue;
      const tail = Math.min(86, f.vy * 0.11);
      ctx.moveTo(f.x - R * 0.7, f.y);
      ctx.lineTo(f.x, f.y - R - tail);
      ctx.lineTo(f.x + R * 0.7, f.y);
    }
    ctx.fill();
  }
  for (const f of run.falling) {
    const stretch = calm ? 0 : Math.min(0.16, Math.abs(f.vy) / 4200);
    art.draw(ctx, f.kind, f.x, f.y, {
      scaleX: 1 - stretch * 0.5,
      scaleY: 1 + stretch,
      shimmer: idleTime(time) * 3 + f.x,
    });
  }
}

const dotColor = (shot: Shot): string =>
  isColor(shot) ? TINTS[shot].body : '#ffe2a0';

export function drawPreview(
  ctx: Ctx,
  art: BubbleArt,
  plan: Preview,
  shot: Shot,
  time: number
): void {
  const color = dotColor(shot);
  const { path, length } = plan.path;
  const spacing = 19;
  const offset = getPlayerSettings().reducedMotion ? 0 : (time * 40) % spacing;
  const dots: Array<{ x: number; y: number }> = [];
  for (let d = 44 + offset; d < length - 12; d += spacing) {
    dots.push(pointAt(path, d));
  }
  // Dark, white, colour: one of the three stands off anything behind it.
  for (const [radius, fill] of [
    [5.8, 'rgba(12, 14, 40, 0.85)'],
    [4.4, '#ffffff'],
    [3.1, color],
  ] as const) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    for (const p of dots) {
      ctx.moveTo(p.x + radius, p.y);
      ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
    }
    ctx.fill();
  }
  ctx.save();
  ctx.globalAlpha = 0.45;
  art.draw(ctx, shot, plan.at.x, plan.at.y);
  ctx.restore();
  ctx.beginPath();
  ctx.arc(plan.at.x, plan.at.y, R + 1, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(12, 14, 40, 0.85)';
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([7, 5]);
  ctx.lineDashOffset = -idleTime(time) * 20;
  ctx.stroke();
  ctx.setLineDash([]);
}

/**
 * Rings on what would pop. `showDrops` also tags what would fall with it, which
 * the first tanks use to teach the idea.
 */
export function drawForecast(
  ctx: Ctx,
  plan: Preview,
  drop: number,
  time: number,
  showDrops: boolean
): void {
  const beat = blink(0.7 + Math.sin(idleTime(time) * 9) * 0.3);
  ctx.strokeStyle = `rgba(255, 255, 255, ${beat})`;
  ctx.lineWidth = 3;
  for (const b of plan.pops) {
    ctx.beginPath();
    ctx.arc(cellX(b.r, b.c), cellY(b.r, drop), R - 2, 0, Math.PI * 2);
    ctx.stroke();
  }
  if (!showDrops) return;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = 'rgba(12, 14, 40, 0.9)';
  ctx.lineWidth = 2;
  for (const b of plan.drops) {
    // Hung under the bubble so it never covers the colour's mark.
    const x = cellX(b.r, b.c);
    const y = cellY(b.r, drop) + R * 0.72 + Math.sin(idleTime(time) * 9) * 2;
    ctx.beginPath();
    ctx.moveTo(x - 6, y - 3);
    ctx.lineTo(x + 6, y - 3);
    ctx.lineTo(x, y + 6);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
  }
}

/** The shot on its way, stretched along its path. */
export function drawFlight(ctx: Ctx, art: BubbleArt, run: BubbleRun): void {
  const flight = run.flight;
  const point = run.flightPoint;
  if (!flight || !point) return;
  const back = pointAt(flight.path.path, Math.max(0, flight.travelled - 30));
  const angle =
    flight.travelled > 1
      ? Math.atan2(point.y - back.y, point.x - back.x)
      : Math.atan2(point.y - back.y, point.x - LAUNCH_X);
  ctx.save();
  ctx.globalAlpha = 0.3;
  disc(ctx, back.x, back.y, R * 0.55, dotColor(flight.shot));
  ctx.restore();
  ctx.save();
  ctx.translate(point.x, point.y);
  ctx.rotate(angle);
  ctx.scale(1.12, 0.9);
  ctx.rotate(-angle);
  art.draw(ctx, flight.shot, 0, 0, { shimmer: flight.travelled * 0.02 });
  ctx.restore();
}
