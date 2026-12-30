// Floodlight on an upright phone: the scorebug stacked above the court, the
// thumb pad below it, and the end card. The canvas shows at 0.4 to 0.49 of
// its size there, so nothing is lettered under 28 units (11 css px), and
// nothing on the shrunk end picture under 42.

import {
  coinGlyph,
  displayFont,
  monoFont,
  sansFont,
  UI,
} from '@/games/shared/hud/canvasUi';
import { COURT, STREAK_COLORS, VIEW_W } from '../constants';
import type { PowerType } from '../entities/types';
import { POWER_DEFS } from './powerups';
import { powerIcon, servePip, slantPath } from './icons';
import type { HudState } from './HudRenderer';
import { TALL_HUD_H, type TallCourt } from './upright';

const POWERS: PowerType[] = ['widen', 'slow', 'catch', 'blast'];

/** Where the coin glyph sits, and a paying brick's coin flies to. */
export function tallCoinTarget(t: TallCourt): { x: number; y: number } {
  return { x: 610, y: t.hudY + 80 };
}

function cell(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  slantPath(ctx, x, y, w, h, 10);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#151a42');
  g.addColorStop(1, '#0b0e27');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = UI.line;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function label(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string = UI.inkMuted,
  size = 28
): void {
  ctx.font = sansFont(size, 700);
  ctx.textAlign = 'left';
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

/** Three rows: score, set and coins; spares, streak and best; power-ups. */
export function drawTallBand(
  ctx: CanvasRenderingContext2D,
  s: HudState,
  t: TallCourt
): void {
  const y = t.hudY;
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = COURT.void;
  ctx.fillRect(0, 0, VIEW_W, t.courtY);
  // The rows spread over the block and no further.
  cell(ctx, 16, y + 6, 390, 104);
  cell(ctx, 422, y + 6, 134, 104);
  cell(ctx, 572, y + 6, 212, 104);
  label(ctx, 'SCORE', 40, y + 42);
  ctx.font = displayFont(56);
  ctx.fillStyle = UI.ink;
  ctx.fillText(String(Math.floor(s.score)), 40, y + 96);
  label(ctx, 'SET', 446, y + 42);
  ctx.font = displayFont(52);
  ctx.fillStyle = UI.ink;
  ctx.fillText(String(s.level), 446, y + 96);
  // Currency is always amber and nothing else is.
  label(ctx, 'COINS', 596, y + 42);
  const coin = tallCoinTarget(t);
  coinGlyph(ctx, coin.x, coin.y, 13);
  ctx.font = monoFont(42, 700);
  ctx.fillStyle = UI.coin;
  ctx.textAlign = 'left';
  ctx.fillText(String(s.coins), coin.x + 24, y + 94);

  cell(ctx, 16, y + 120, 390, 80);
  cell(ctx, 422, y + 120, 134, 80);
  cell(ctx, 572, y + 120, 212, 80);
  label(ctx, 'SPARES', 40, y + 170);
  if (s.lives === 1) {
    ctx.save();
    if (s.blink !== false) {
      ctx.globalAlpha = 0.55 + 0.45 * Math.abs(Math.sin(s.time * 5));
    }
    label(ctx, 'LAST BALL', 186, y + 171, UI.bad, 32);
    ctx.restore();
  }
  // The ball on the court is the one in play; these are the ones behind it.
  for (let i = 0; s.lives > 1 && i < s.maxLives - 1; i++) {
    servePip(
      ctx,
      182 + i * 48,
      y + 146,
      36,
      28,
      i < s.lives - 1,
      COURT.mint,
      'rgba(255, 255, 255, 0.16)'
    );
  }
  ctx.textAlign = 'center';
  ctx.font = displayFont(44);
  ctx.fillStyle = s.streak > 0 ? STREAK_COLORS[s.streakMult - 1] : UI.inkFaint;
  ctx.fillText(`x${s.streakMult}`, 489, y + 176);
  label(ctx, 'BEST', 596, y + 170);
  ctx.textAlign = 'right';
  ctx.font = monoFont(30, 700);
  ctx.fillStyle = UI.ink;
  ctx.fillText(String(s.best), 764, y + 171);

  cell(ctx, 16, y + 214, 768, TALL_HUD_H - 220);
  const live = POWERS.filter(p =>
    p === 'blast' ? s.powers.blast : (s.powers[p as 'widen'] ?? 0) > 0
  );
  if (live.length === 0) {
    ctx.textAlign = 'center';
    ctx.font = sansFont(28, 600);
    ctx.fillStyle = UI.inkMuted;
    ctx.fillText('Catch a falling capsule for a power-up', 400, y + 264);
  }
  live.forEach((type, i) => {
    const x = 36 + i * 188;
    const def = POWER_DEFS[type];
    const left = type === 'blast' ? 0 : (s.powers[type as 'widen'] ?? 0);
    ctx.save();
    // Fading in the last two seconds.
    if (type !== 'blast' && left < 2 && s.blink !== false) {
      ctx.globalAlpha = 0.55 + 0.45 * Math.sin(s.time * 16);
    }
    powerIcon(ctx, type, x + 14, y + 254, 28, def.color);
    const time = type === 'blast' ? '' : ` ${Math.ceil(left)}`;
    label(ctx, `${def.label}${time}`, x + 34, y + 264, def.color);
    ctx.restore();
  });
  ctx.restore();
}

export interface PadView {
  /** The paddle's centre, marked on the track above the thumb. */
  paddleX: number;
  paddleW: number;
  /** What a tap does now, or null while nothing rides the paddle. */
  verb: string | null;
  /** 0..1 of the first-serve card, which takes the pad's place. */
  card: number;
  level: number;
  touch: boolean;
}

/** The room under the court: a track that follows the paddle, and the words. */
export function drawThumbPad(
  ctx: CanvasRenderingContext2D,
  t: TallCourt,
  v: PadView
): void {
  const y = t.thumbY;
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  const g = ctx.createLinearGradient(0, y, 0, t.height);
  g.addColorStop(0, '#0b0e27');
  g.addColorStop(1, COURT.void);
  ctx.fillStyle = g;
  ctx.fillRect(0, y, VIEW_W, t.height - y);

  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.fillRect(40, y + 31, VIEW_W - 80, 4);
  ctx.fillStyle = COURT.mint;
  ctx.fillRect(v.paddleX - v.paddleW / 2, y + 27, v.paddleW, 12);

  ctx.textAlign = 'center';
  if (v.card < 1) {
    ctx.globalAlpha = 1 - v.card;
    ctx.font = sansFont(30, 700);
    ctx.fillStyle = UI.inkMuted;
    ctx.fillText('‹  DRAG ANYWHERE DOWN HERE  ›', 400, y + 104);
    if (v.verb) {
      ctx.font = displayFont(44);
      ctx.fillStyle = COURT.mint;
      ctx.fillText(`${v.touch ? 'TAP' : 'SPACE'} TO ${v.verb}`, 400, y + 180);
    }
  }
  if (v.card > 0) {
    ctx.globalAlpha = v.card;
    slantPath(ctx, 50, y + 58, 700, 232, 16);
    ctx.fillStyle = 'rgba(8, 10, 30, 0.96)';
    ctx.fill();
    ctx.strokeStyle = UI.lineStrong;
    ctx.lineWidth = 2;
    ctx.stroke();
    slantPath(ctx, 66, y + 74, 12, 200, 12);
    ctx.fillStyle = COURT.mint;
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.font = displayFont(56);
    ctx.fillStyle = UI.ink;
    ctx.fillText('SERVE', 108, y + 132);
    label(ctx, `SET ${String(v.level).padStart(2, '0')}`, 420, y + 130);
    label(ctx, 'Drag to move the paddle', 108, y + 196, UI.ink, 34);
    label(
      ctx,
      v.touch ? 'Tap to serve' : 'Click or Space to serve',
      108,
      y + 250,
      UI.ink,
      34
    );
  }
  ctx.restore();
}

/**
 * The end, upright: the shell shrinks this picture, so the scorebug goes and
 * one card says how far the match got, at 42 units and up.
 */
export function drawTallEnd(
  ctx: CanvasRenderingContext2D,
  middle: number,
  level: number,
  bricks: number
): void {
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  slantPath(ctx, 90, middle - 150, 620, 300, 18);
  ctx.fillStyle = 'rgba(6, 8, 26, 0.95)';
  ctx.fill();
  ctx.strokeStyle = UI.lineStrong;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = displayFont(58);
  ctx.fillStyle = UI.ink;
  ctx.fillText('MATCH OVER', 400, middle - 50);
  ctx.font = sansFont(46, 700);
  ctx.fillStyle = UI.inkMuted;
  ctx.fillText(`Reached set ${level}`, 400, middle + 38);
  ctx.fillText(
    `${bricks} ${bricks === 1 ? 'tile' : 'tiles'} broken`,
    400,
    middle + 108
  );
  ctx.restore();
}
