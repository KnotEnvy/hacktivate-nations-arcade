// Tickets that come and go over the tray: what the level wants, that it is set,
// that the moves ran out, and the run's summary.

import {
  displayFont,
  roundRectPath,
  sansFont,
} from '@/games/shared/hud/canvasUi';
import type { LevelSpec } from '../logic/levels';
import { CREAM, INK, TRAY } from './layout';
import { faint, goalIcon, goalTitle, red, ticket } from './hud';

type Ctx = CanvasRenderingContext2D;

const CX = TRAY.x + TRAY.size / 2;

function heading(
  ctx: Ctx,
  text: string,
  y: number,
  color = INK,
  size = 34
): void {
  ctx.font = displayFont(size, 800);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.fillText(text, CX, y, TRAY.size - 90);
}

function line(ctx: Ctx, text: string, y: number, color = INK, size = 20): void {
  ctx.font = sansFont(size, 700);
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.fillText(text, CX, y, TRAY.size - 90);
}

const need = (spec: LevelSpec): string =>
  spec.goal.need.toLocaleString('en-US') +
  (spec.goal.kind === 'score'
    ? ' points'
    : spec.goal.kind === 'collect'
      ? ' to collect'
      : ' layers to break');

/** The next level's order. `slide` runs 0 to 1 as it arrives. */
export function drawOrder(
  ctx: Ctx,
  spec: LevelSpec,
  slide: number,
  prompt: string,
  promptSize = 18
): void {
  const y = 150 - (1 - slide) * (1 - slide) * 60;
  ctx.globalAlpha = Math.min(1, slide * 1.6);
  ticket(ctx, CX - 180, y, 360, 290);
  heading(ctx, `LEVEL ${spec.level}`, y + 56);
  goalIcon(ctx, spec.goal, CX, y + 112, 1.3);
  heading(ctx, goalTitle(spec.goal), y + 180, INK, 24);
  line(ctx, need(spec), y + 212);
  line(
    ctx,
    `in ${spec.moves} moves${spec.prism ? ', with a free prism' : ''}`,
    y + 240
  );
  line(ctx, prompt, y + 272, '#8a2f55', promptSize);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

/** The order filled. `stamp` runs 0 to 1 as the stamp comes down. */
export function drawBanner(
  ctx: Ctx,
  title: string,
  detail: string,
  slide: number,
  stamp: number
): void {
  ctx.globalAlpha = Math.min(1, slide * 1.6);
  const y = 202;
  ticket(ctx, CX - 190, y, 380, 188);
  heading(ctx, title, y + 130, INK, 34);
  line(ctx, detail, y + 166, '#8a2f55');
  ctx.save();
  ctx.translate(CX, y + 54);
  ctx.rotate(-0.07);
  const drop = 1 + (1 - stamp) * 1.3;
  ctx.scale(drop, drop);
  ctx.globalAlpha = Math.min(1, stamp * 1.5);
  ctx.strokeStyle = red();
  ctx.lineWidth = 6;
  roundRectPath(ctx, -158, -34, 316, 64, 12);
  ctx.stroke();
  ctx.font = displayFont(36, 800);
  ctx.fillStyle = red();
  ctx.fillText('ORDER FILLED', 0, 12, 292);
  ctx.restore();
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

/** The first-level nudge, under the top rim. */
export function drawCoach(ctx: Ctx, text: string): void {
  ticket(ctx, CX - 190, TRAY.y + 10, 380, 48);
  line(ctx, text, TRAY.y + 41);
  ctx.textAlign = 'left';
}

export function drawShortfall(
  ctx: Ctx,
  spec: LevelSpec,
  have: number,
  slide: number
): void {
  ctx.fillStyle = `rgba(20, 3, 16, ${0.45 * slide})`;
  ctx.fillRect(TRAY.x, TRAY.y, TRAY.size, TRAY.size);
  ctx.globalAlpha = Math.min(1, slide * 1.6);
  ticket(ctx, CX - 190, 200, 380, 200);
  heading(ctx, 'OUT OF MOVES', 258, red());
  goalIcon(ctx, spec.goal, CX - 110, 314);
  ctx.font = displayFont(28, 800);
  ctx.fillStyle = INK;
  ctx.textAlign = 'left';
  ctx.fillText(
    `${Math.max(0, spec.goal.need - have).toLocaleString('en-US')} short`,
    CX - 62,
    324
  );
  line(ctx, `${goalTitle(spec.goal)} on level ${spec.level}`, 378);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

export interface Summary {
  title: string;
  /** Red is kept for trouble. */
  failed: boolean;
  stats: [string, string][];
  next: string;
}

/**
 * The upright summary. The shell shrinks the whole picture to fit its results
 * below, so the lettering is large.
 */
export function drawTallSummary(
  ctx: Ctx,
  summary: Summary,
  height: number
): void {
  ctx.fillStyle = 'rgba(20, 3, 16, 0.55)';
  ctx.fillRect(0, 0, 800, height);
  ticket(ctx, 12, 40, 776, 600);
  ctx.textAlign = 'center';
  ctx.font = displayFont(68, 800);
  ctx.fillStyle = summary.failed ? red() : INK;
  ctx.fillText(summary.title, 400, 134, 720);
  summary.stats.forEach(([name, value], i) => {
    const x = 210 + (i % 2) * 380;
    const y = 204 + Math.floor(i / 2) * 118;
    ctx.font = sansFont(42, 800);
    ctx.fillStyle = faint();
    ctx.fillText(name, x, y, 360);
    ctx.font = displayFont(56, 800);
    ctx.fillStyle = INK;
    ctx.fillText(value, x, y + 58, 360);
  });
  ctx.fillStyle = INK;
  ctx.fillRect(40, 546, 720, 64);
  ctx.font = sansFont(42, 700);
  ctx.fillStyle = CREAM;
  ctx.fillText(summary.next, 400, 592, 700);
  ctx.textAlign = 'left';
}

/** Sits high; the shell's results card docks below it. */
export function drawSummary(ctx: Ctx, summary: Summary): void {
  ctx.fillStyle = 'rgba(20, 3, 16, 0.55)';
  ctx.fillRect(0, 0, 800, 600);
  ticket(ctx, 130, 40, 540, 270);
  ctx.textAlign = 'center';
  ctx.font = displayFont(36, 800);
  ctx.fillStyle = summary.failed ? red() : INK;
  ctx.fillText(summary.title, 400, 96, 500);
  summary.stats.forEach(([name, value], i) => {
    const x = 220 + (i % 3) * 180;
    const y = 132 + Math.floor(i / 3) * 68;
    ctx.font = sansFont(19, 800);
    ctx.fillStyle = faint();
    ctx.fillText(name, x, y);
    ctx.font = displayFont(28, 800);
    ctx.fillStyle = INK;
    ctx.fillText(value, x, y + 32, 165);
  });
  ctx.fillStyle = INK;
  ctx.fillRect(170, 262, 460, 34);
  ctx.font = sansFont(19, 700);
  ctx.fillStyle = CREAM;
  ctx.fillText(summary.next, 400, 285, 450);
  ctx.textAlign = 'left';
}
