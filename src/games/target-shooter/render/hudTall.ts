// The plaques and counter gear on an upright phone: the same figures as the
// booth's, lettered for a narrow screen, with the gear down by the thumbs.

import { STRIKES } from '../content/rules';
import { comboPay } from '../core/drill';
import { cartridge, type HudView } from './hud';
import {
  bar,
  board,
  BRASS_HI,
  BRASS_STOPS,
  CREAM,
  CREAM_DIM,
  DECOY_RED,
  formatScore,
  formatTime,
  GOOD,
  INK,
  rrect,
  text,
  type Ctx,
} from './kit';
import type { Stage } from './layout';

/** The next chain worth calling out. */
export const nextChain = (combo: number): number =>
  Math.floor(combo / 5) * 5 + 5;

const lit = (pulse: number) =>
  pulse > 0 ? { rim: '#fff3c4', fill: 'rgba(104, 52, 40, 0.97)' } : {};

function chain(ctx: Ctx, view: HudView): void {
  const { run } = view;
  board(ctx, 14, 122, 772, 78, lit(view.chainPulse));
  const on = run.combo > 1;
  text(ctx, `x${comboPay(run.combo).toFixed(2)}`, 34, 152, {
    size: 44,
    display: true,
    align: 'left',
    color: on ? '#ffcf4a' : CREAM_DIM,
    maxWidth: 150,
  });
  text(ctx, on ? `${run.combo} chain` : 'no chain', 34, 185, {
    size: 28,
    align: 'left',
    color: CREAM_DIM,
  });
  // How far to the next call-out: five pips that fill.
  const full = run.combo % 5;
  for (let i = 0; i < 5; i++) {
    const x = 208 + i * 40;
    ctx.fillStyle = i < full ? '#ffcf4a' : 'rgba(246, 231, 200, 0.16)';
    rrect(ctx, x, 144, 32, 34, 8);
    ctx.fill();
  }
  if (view.showStrikes) {
    // Decoys hit, out of the three that end the drill.
    for (let i = 0; i < STRIKES; i++) {
      const x = 436 + i * 40;
      const used = i < run.strikes;
      ctx.fillStyle = used ? DECOY_RED : INK;
      ctx.beginPath();
      ctx.arc(x, 161, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = used ? '#ffffff' : CREAM_DIM;
      ctx.lineWidth = used ? 4 : 2.5;
      ctx.beginPath();
      ctx.moveTo(x - 7, 154);
      ctx.lineTo(x + 7, 168);
      ctx.moveTo(x + 7, 154);
      ctx.lineTo(x - 7, 168);
      ctx.stroke();
    }
  }
  text(ctx, `BANKED ${formatScore(view.banked)}`, 766, 162, {
    size: 30,
    align: 'right',
    color: CREAM_DIM,
    maxWidth: view.showStrikes ? 220 : 340,
  });
}

export function drawTallPlaques(ctx: Ctx, view: HudView): void {
  board(ctx, 14, 12, 250, 100);
  text(ctx, formatScore(view.score), 139, 52, {
    size: 52,
    display: true,
    maxWidth: 226,
  });
  text(ctx, 'ROUND', 139, 93, { size: 28, color: CREAM_DIM });

  board(ctx, 278, 12, 244, 100, lit(view.goalPulse));
  text(ctx, view.goal, 400, 50, { size: 50, display: true, maxWidth: 220 });
  text(ctx, view.goalLabel, 400, 88, {
    size: 28,
    color: CREAM_DIM,
    maxWidth: 220,
  });
  ctx.fillStyle = INK;
  ctx.fillRect(298, 103, 204, 10);
  bar(ctx, 300, 104, Math.max(8, 200 * view.progress), 8, BRASS_STOPS, 3);

  board(ctx, 536, 12, 250, 100);
  const low = view.clock < 10;
  text(ctx, formatTime(view.clock), 661, 52, {
    size: 52,
    display: true,
    color: low ? '#ff8a90' : CREAM,
    maxWidth: 226,
  });
  text(
    ctx,
    view.par > 0 ? `PAR ${formatTime(view.par)}` : 'LEFT',
    661,
    93,
    { size: 28, color: CREAM_DIM }
  );
  chain(ctx, view);
}

export function drawTallGear(ctx: Ctx, view: HudView, stage: Stage): void {
  const { rifle } = view.run;
  const y = stage.height - 326;
  const mag = rifle.load.mag;
  const step = Math.min(32, 250 / mag);
  ctx.save();
  ctx.translate(32, y);
  ctx.scale(1.65, 1.65);
  for (let i = 0; i < mag; i++) {
    cartridge(ctx, (i * step) / 1.65, 0, i < rifle.inMag);
  }
  ctx.restore();
  const low = rifle.shells <= mag;
  const shells = rifle.shells > 999 ? '--' : String(rifle.shells);
  text(ctx, 'SHELLS', 32, y + 100, {
    size: 30,
    color: CREAM_DIM,
    align: 'left',
    outline: true,
  });
  text(ctx, shells, 168, y + 100, {
    size: 44,
    display: true,
    align: 'left',
    color: low ? '#ff8a90' : CREAM,
    outline: true,
  });

  const gasping = rifle.gasp > 0;
  const color = gasping ? DECOY_RED : rifle.holding ? GOOD : BRASS_HI;
  text(ctx, gasping ? 'GASP' : 'BREATH', 768, y + 24, {
    size: 30,
    align: 'right',
    color: CREAM_DIM,
    outline: true,
  });
  ctx.fillStyle = INK;
  rrect(ctx, 530, y + 48, 240, 30, 13);
  ctx.fill();
  if (rifle.breath > 0.02) {
    ctx.fillStyle = color;
    rrect(ctx, 534, y + 52, 232 * rifle.breath, 22, 9);
    ctx.fill();
  }
  ctx.fillStyle = INK;
  for (let i = 1; i < 5; i++) ctx.fillRect(534 + (232 / 5) * i, y + 52, 3, 22);

  // Wind, under the breath gauge.
  const strength = Math.abs(view.run.wind);
  if (!view.run.def.wind && strength < 0.25) return;
  const base = stage.height - 223;
  text(ctx, strength < 0.25 ? 'CALM' : 'WIND', 690, base + 1, {
    size: 30,
    align: 'right',
    color: CREAM_DIM,
    outline: true,
  });
  if (strength < 0.25) return;
  const dir = view.run.wind > 0 ? 1 : -1;
  const arrows = Math.max(1, Math.min(3, Math.round(strength)));
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = 0; i < arrows; i++) {
    const cx = 714 + i * 24;
    ctx.beginPath();
    ctx.moveTo(cx - 8 * dir, base - 12);
    ctx.lineTo(cx + 8 * dir, base);
    ctx.lineTo(cx - 8 * dir, base + 12);
    ctx.stroke();
  }
}
