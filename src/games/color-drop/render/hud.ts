// The shop tickets beside the tray: cream card, plum ink, a stitched edge.

import {
  displayFont,
  roundRectPath,
  sansFont,
} from '@/games/shared/hud/canvasUi';
import type { Goal } from '../logic/levels';
import { drawDrop } from './art';
import { CREAM, FLAVOURS, HINT_BUTTON, INK, SIDE } from './layout';

type Ctx = CanvasRenderingContext2D;

export const RED = '#b80f36';
const FAINT = '#7a4a68';

export function ticket(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  roundRectPath(ctx, x + 2, y + 5, w, h, 14);
  ctx.fill();
  ctx.fillStyle = CREAM;
  roundRectPath(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(122, 74, 104, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 4]);
  roundRectPath(ctx, x + 5, y + 5, w - 10, h - 10, 10);
  ctx.stroke();
  ctx.setLineDash([]);
}

function caption(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  color = FAINT
): void {
  ctx.font = sansFont(19, 800);
  ctx.fillStyle = color;
  // Long goals ("COLLECT TRIANGLES") squeeze to stay on the card.
  ctx.fillText(text, x, y, SIDE.w - 26);
}

export const goalTitle = (goal: Goal): string =>
  goal.kind === 'score'
    ? 'Score points'
    : goal.kind === 'collect'
      ? `Collect ${FLAVOURS[goal.color].name}`
      : 'Break the sugar';

/** A small picture of what the level asks for. */
export function goalIcon(
  ctx: Ctx,
  goal: Goal,
  x: number,
  y: number,
  size = 1
): void {
  if (goal.kind === 'collect') {
    drawDrop(ctx, goal.color, 'none', x, y, size);
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  if (goal.kind === 'crust') {
    ctx.fillStyle = '#d99a55';
    roundRectPath(ctx, -22, -22, 44, 44, 9);
    ctx.fill();
    ctx.strokeStyle = '#8a4b1e';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-20, -6);
    ctx.lineTo(-4, -2);
    ctx.lineTo(2, -18);
    ctx.moveTo(-4, -2);
    ctx.lineTo(8, 8);
    ctx.lineTo(20, 4);
    ctx.moveTo(8, 8);
    ctx.lineTo(3, 20);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#e8456f';
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = i % 2 ? 13 : 25;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = CREAM;
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export const HEAT_WORDS: [
  combo: number,
  word: string,
  color: string,
  size: number,
][] = [
  [14, 'MOLTEN!', '#fff1f6', 78],
  [10, 'FLASHOVER', '#ffd9c2', 66],
  [7, 'ROLLING BOIL', '#ffc0cf', 56],
  [5, 'BOIL', '#ffb08a', 56],
  [3, 'SIMMER', '#ffcfa0', 44],
];

export interface HudModel {
  level: number;
  goal: Goal;
  have: number;
  moves: number;
  score: number;
  /** The chain of the swap on screen, and the run's longest. */
  chain: number;
  bestChain: number;
  best: number;
  time: number;
  hintReady: boolean;
}

function hintButton(ctx: Ctx, ready: boolean): void {
  const cx = HINT_BUTTON.x + HINT_BUTTON.w / 2;
  const cy = HINT_BUTTON.y + HINT_BUTTON.h / 2;
  ctx.fillStyle = ready ? '#8a2f55' : '#6b4b60';
  ctx.beginPath();
  ctx.arc(cx, cy, 23, 0, Math.PI * 2);
  ctx.fill();
  // A lamp: ask and it shows a move.
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy - 4, 8, 0.7 * Math.PI, 2.3 * Math.PI);
  ctx.moveTo(cx - 4, cy + 4);
  ctx.lineTo(cx - 3, cy + 9);
  ctx.lineTo(cx + 3, cy + 9);
  ctx.lineTo(cx + 4, cy + 4);
  ctx.moveTo(cx - 3, cy + 13);
  ctx.lineTo(cx + 3, cy + 13);
  ctx.stroke();
}

export function drawHud(ctx: Ctx, m: HudModel): void {
  const { x, w } = SIDE;
  ctx.textAlign = 'left';

  ticket(ctx, x, 40, w, 76);
  caption(ctx, 'LEVEL', x + 16, 66);
  ctx.font = displayFont(36, 800);
  ctx.fillStyle = INK;
  ctx.fillText(String(m.level), x + 16, 105);
  hintButton(ctx, m.hintReady);

  ticket(ctx, x, 128, w, 176);
  caption(ctx, goalTitle(m.goal).toUpperCase(), x + 16, 156, INK);
  goalIcon(ctx, m.goal, x + w / 2, 196);
  const done = m.have >= m.goal.need;
  ctx.textAlign = 'center';
  ctx.font = displayFont(30, 800);
  ctx.fillStyle = done ? '#10703a' : INK;
  const shown = Math.min(m.have, m.goal.need);
  ctx.fillText(
    `${shown.toLocaleString('en-US')}/${m.goal.need.toLocaleString('en-US')}`,
    x + w / 2,
    262,
    w - 24
  );
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(59, 20, 49, 0.14)';
  roundRectPath(ctx, x + 18, 275, w - 36, 14, 7);
  ctx.fill();
  const k = Math.min(1, m.have / m.goal.need);
  if (k > 0) {
    ctx.fillStyle = done
      ? '#1c9e55'
      : m.goal.kind === 'collect'
        ? FLAVOURS[m.goal.color].base
        : '#e8456f';
    roundRectPath(ctx, x + 18, 275, Math.max(14, (w - 36) * k), 14, 7);
    ctx.fill();
  }

  const low = m.moves <= 5 && !done;
  ticket(ctx, x, 316, w, 108);
  caption(ctx, 'MOVES', x + 16, 344, low ? RED : FAINT);
  if (low && m.moves > 0) caption(ctx, 'LAST FEW', x + 104, 344, RED);
  ctx.textAlign = 'center';
  const beat = low ? 1 + 0.06 * Math.max(0, Math.sin(m.time * 7)) : 1;
  ctx.font = displayFont(Math.round(58 * beat), 800);
  ctx.fillStyle = low ? RED : INK;
  ctx.fillText(String(m.moves), x + w / 2, 404);
  ctx.textAlign = 'left';

  ticket(ctx, x, 436, w, 74);
  caption(ctx, 'SCORE', x + 16, 462);
  if (m.best) {
    ctx.textAlign = 'right';
    ctx.font = sansFont(15, 700);
    ctx.fillStyle = FAINT;
    ctx.fillText(`best ${m.best.toLocaleString('en-US')}`, x + w - 14, 462);
    ctx.textAlign = 'left';
  }
  ctx.font = displayFont(28, 800);
  ctx.fillStyle = INK;
  ctx.fillText(m.score.toLocaleString('en-US'), x + 16, 497, w - 28);

  chainCard(ctx, m.chain, m.bestChain);
}

/** Ten pips: how far this swap got toward a chain of ten. */
function chainCard(ctx: Ctx, chain: number, best: number): void {
  const { x, w } = SIDE;
  ticket(ctx, x, 522, w, 62);
  caption(ctx, 'CHAIN', x + 16, 548);
  ctx.textAlign = 'right';
  ctx.font = displayFont(22, 800);
  ctx.fillStyle = chain > 1 ? '#8a2f55' : 'rgba(59, 20, 49, 0.35)';
  ctx.fillText(`x${Math.max(1, chain)}`, x + w - 16, 550);
  ctx.textAlign = 'left';
  const gap = (w - 32) / 10;
  for (let i = 0; i < 10; i++) {
    const cx = x + 16 + gap * (i + 0.5);
    ctx.beginPath();
    ctx.arc(cx, 567, i === 9 ? 7.5 : 6, 0, Math.PI * 2);
    ctx.fillStyle =
      i < chain ? (i >= 6 ? '#c2186b' : '#8a2f55') : 'rgba(59, 20, 49, 0.14)';
    ctx.fill();
    // The run's longest stays ringed.
    if (i === Math.min(10, best) - 1 && best > 1) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#c2186b';
      ctx.stroke();
    }
  }
}
