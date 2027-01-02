// The loud bits: the ribbon that calls out a chain, a phase or the end of a
// drill, the rays behind something won, and the card that closes the night.

import { displayFont } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import {
  board,
  BRASS,
  BRASS_HI,
  CREAM,
  CREAM_DIM,
  formatScore,
  INK,
  medal,
  rrect,
  starPath,
  text,
  type Ctx,
} from './kit';

export interface Call {
  text: string;
  /** A small line over the words: what kind of news this is. */
  kicker?: string;
  color: string;
  left: number;
  life: number;
  /** Worth rays behind it. */
  grand?: boolean;
}

export const call = (
  value: string,
  life: number,
  color: string,
  kicker?: string,
  grand = false
): Call => ({ text: value, kicker, color, left: life, life, grand });

/** Wedges of light turning slowly behind a prize. Nothing with flashes off. */
export function rays(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  time: number,
  rgb = '255, 214, 120',
  alpha = 0.2
): void {
  const settings = getPlayerSettings();
  if (!settings.flashes) return;
  const turn = settings.reducedMotion ? 0 : time * 0.35;
  ctx.fillStyle = `rgba(${rgb}, ${alpha})`;
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = turn + (i / 12) * Math.PI * 2;
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a - 0.1) * r, y + Math.sin(a - 0.1) * r);
    ctx.lineTo(x + Math.cos(a + 0.1) * r, y + Math.sin(a + 0.1) * r);
    ctx.closePath();
  }
  ctx.fill();
}

/** The ribbon, centred on `y`. `big` is the upright phone's lettering. */
export function drawCall(
  ctx: Ctx,
  c: Call,
  y: number,
  big: boolean,
  time: number
): void {
  const still = getPlayerSettings().reducedMotion;
  const age = c.life - c.left;
  const pop = still ? 1 : 1 + Math.max(0, 0.16 - age) * 1.8;
  const size = big ? 54 : 34;
  const small = big ? 30 : 20;
  const h = (c.kicker ? small + 8 : 0) + size + (big ? 30 : 14);
  ctx.save();
  ctx.globalAlpha = Math.min(1, c.left * 3);
  ctx.translate(400, y);
  ctx.scale(pop, pop);
  if (c.grand) rays(ctx, 0, 0, big ? 270 : 150, time, '255, 214, 120', 0.16);
  ctx.font = displayFont(size, 700);
  const w = Math.min(
    760,
    Math.max(big ? 440 : 290, ctx.measureText(c.text).width + (big ? 176 : 124))
  );
  // A ribbon with notched tails.
  ctx.fillStyle = 'rgba(24, 8, 24, 0.92)';
  ctx.beginPath();
  ctx.moveTo(-w / 2, -h / 2);
  ctx.lineTo(w / 2, -h / 2);
  ctx.lineTo(w / 2 - 20, 0);
  ctx.lineTo(w / 2, h / 2);
  ctx.lineTo(-w / 2, h / 2);
  ctx.lineTo(-w / 2 + 20, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = BRASS;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = c.color;
  for (const side of [-1, 1]) {
    starPath(ctx, side * (w / 2 - 36), 0, big ? 14 : 9);
    ctx.fill();
  }
  if (c.kicker) {
    text(ctx, c.kicker, 0, -h / 2 + small / 2 + (big ? 10 : 5), {
      size: small,
      color: CREAM_DIM,
      maxWidth: w - 100,
    });
  }
  text(ctx, c.text, 0, c.kicker ? h / 2 - size / 2 - (big ? 10 : 4) : 1, {
    size,
    display: true,
    color: c.color,
    outline: true,
    maxWidth: w - (big ? 136 : 100),
  });
  ctx.restore();
}

export interface Night {
  banked: number;
  /** New medals won on this visit. */
  fresh: number;
  medals: number;
  golds: number;
}

/**
 * The run is over: what the night came to. The shell shrinks the picture to
 * make room for its own results, so everything here is lettered large.
 */
export function drawClosing(
  ctx: Ctx,
  height: number,
  night: Night,
  time: number
): void {
  ctx.fillStyle = 'rgba(12, 4, 18, 0.72)';
  ctx.fillRect(0, 0, 800, height);
  const h = 500;
  const top = Math.round((height - h) / 2);
  rays(ctx, 400, top + 230, 420, time, '255, 196, 110', 0.1);
  board(ctx, 70, top, 660, h, { radius: 26 });
  text(ctx, 'CLOSING TIME', 400, top + 74, {
    size: 64,
    display: true,
    color: BRASS_HI,
    maxWidth: 600,
  });
  ctx.fillStyle = INK;
  rrect(ctx, 110, top + 128, 580, 190, 18);
  ctx.fill();
  text(ctx, 'Banked tonight', 400, top + 166, { size: 42, color: CREAM_DIM });
  text(ctx, formatScore(night.banked), 400, top + 254, {
    size: 108,
    display: true,
    color: CREAM,
    maxWidth: 560,
  });
  text(
    ctx,
    night.fresh === 1
      ? '1 new medal won'
      : night.fresh > 1
        ? `${night.fresh} new medals won`
        : 'No new medals this time',
    400,
    top + 366,
    { size: 42, maxWidth: 600 }
  );
  medal(ctx, 178, top + 436, 34, night.golds ? 3 : night.medals ? 2 : 0);
  text(ctx, `${night.medals} of 90 medals`, 430, top + 438, {
    size: 42,
    color: CREAM_DIM,
    maxWidth: 420,
  });
}
