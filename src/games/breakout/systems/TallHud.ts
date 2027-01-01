// Floodlight on an upright phone: a two-row scorebug above the court, the
// thumb deck below it, the first-serve card and the end card. The canvas
// shows at 0.4 to 0.49 of its size there, so nothing is lettered under 28
// units (11 css px), and nothing on the shrunk end picture under 42.
//
// The panels and the deck never change, so they are painted once, at the
// screen's own scale, and stamped; the numbers and words go on top.

import {
  coinGlyph,
  displayFont,
  monoFont,
  roundRectPath,
  sansFont,
  UI,
} from '@/games/shared/hud/canvasUi';
import { COURT, STREAK_COLORS, VIEW_W } from '../constants';
import type { PowerType } from '../entities/types';
import { POWER_DEFS } from './powerups';
import { powerIcon, servePip, slantPath } from './icons';
import { rgba } from './color';
import type { HudState } from './HudRenderer';
import { drawStamp, makeStamp, realMatrix, stampScale } from './stamp';
import { courtToCanvas, type TallCourt } from './upright';

const POWERS: PowerType[] = ['widen', 'slow', 'catch', 'blast'];

/** Where the coin glyph sits, and a paying brick's coin flies to. */
export function tallCoinTarget(t: TallCourt): { x: number; y: number } {
  return { x: 688, y: t.hudY + 78 };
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
  g.addColorStop(0, '#171c48');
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

/** Art painted once per screen scale and copied after that. */
class Plate {
  private art: HTMLCanvasElement | null = null;
  private key = '';

  draw(
    ctx: CanvasRenderingContext2D,
    key: string,
    y: number,
    h: number,
    paint: (g: CanvasRenderingContext2D) => void
  ): void {
    const real = realMatrix(ctx);
    if (!real) {
      ctx.save();
      ctx.translate(0, y);
      paint(ctx);
      ctx.restore();
      return;
    }
    const scale = stampScale(real);
    const full = `${key}|${scale}`;
    if (full !== this.key) {
      this.key = full;
      this.art = makeStamp(0, 0, VIEW_W, h, scale, paint);
    }
    if (this.art) drawStamp(ctx, real, this.art, 0, y);
  }
}

const bandPlate = new Plate();
const deckPlate = new Plate();

function paintBand(g: CanvasRenderingContext2D, h: number): void {
  g.fillStyle = COURT.void;
  g.fillRect(0, 0, VIEW_W, h);
  cell(g, 14, 6, 372, 100);
  cell(g, 400, 6, 122, 100);
  cell(g, 536, 6, 104, 100);
  cell(g, 654, 6, 126, 100);
  cell(g, 14, 114, 766, 56);
}

/** Two rows: score, set, streak and coins; then spares and what is running. */
export function drawTallBand(
  ctx: CanvasRenderingContext2D,
  s: HudState,
  t: TallCourt
): void {
  const y = t.hudY;
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  bandPlate.draw(ctx, 'band', y, t.courtY - y, g => paintBand(g, t.courtY - y));
  label(ctx, 'SCORE', 40, y + 40);
  ctx.font = displayFont(54);
  ctx.fillStyle = UI.ink;
  ctx.fillText(String(Math.floor(s.score)), 40, y + 94);
  label(ctx, 'SET', 424, y + 40);
  ctx.font = displayFont(50);
  ctx.fillStyle = UI.ink;
  ctx.fillText(String(s.level), 424, y + 94);
  // The streak is its own colour and needs no word.
  ctx.textAlign = 'center';
  ctx.font = displayFont(50);
  ctx.fillStyle = s.streak > 0 ? STREAK_COLORS[s.streakMult - 1] : UI.inkFaint;
  ctx.fillText(`x${s.streakMult}`, 593, y + 76);
  // Currency is always amber and nothing else is.
  label(ctx, 'COINS', 676, y + 40);
  const coin = tallCoinTarget(t);
  coinGlyph(ctx, coin.x, coin.y, 12);
  ctx.font = monoFont(s.coins > 999 ? 30 : 38, 700);
  ctx.fillStyle = UI.coin;
  ctx.textAlign = 'left';
  ctx.fillText(String(s.coins), coin.x + 20, y + 92);

  label(ctx, 'SPARES', 40, y + 152);
  if (s.lives === 1) {
    ctx.save();
    if (s.blink !== false) {
      ctx.globalAlpha = 0.55 + 0.45 * Math.abs(Math.sin(s.time * 5));
    }
    label(ctx, 'LAST BALL', 170, y + 153, UI.bad, 30);
    ctx.restore();
  }
  // The ball on the court is the one in play; these are the ones behind it.
  for (let i = 0; s.lives > 1 && i < s.maxLives - 1; i++) {
    servePip(
      ctx,
      170 + i * 44,
      y + 130,
      34,
      24,
      i < s.lives - 1,
      COURT.mint,
      'rgba(255, 255, 255, 0.22)'
    );
  }

  // What is running, in the room beside the spares; the best score if nothing.
  const live = POWERS.filter(p =>
    p === 'blast' ? s.powers.blast : (s.powers[p as 'widen'] ?? 0) > 0
  );
  if (live.length === 0) {
    label(ctx, 'BEST', 548, y + 152);
    ctx.textAlign = 'right';
    ctx.font = monoFont(30, 700);
    ctx.fillStyle = UI.ink;
    ctx.fillText(String(s.best), 764, y + 153);
  }
  // Two fit with their names; more than that and the icon speaks.
  const named = live.length <= 2;
  const step = named ? 186 : 96;
  const x0 = 770 - live.length * step;
  live.forEach((type, i) => {
    const x = x0 + i * step;
    const def = POWER_DEFS[type];
    const left = type === 'blast' ? 0 : (s.powers[type as 'widen'] ?? 0);
    ctx.save();
    // Fading in the last two seconds.
    if (type !== 'blast' && left < 2 && s.blink !== false) {
      ctx.globalAlpha = 0.55 + 0.45 * Math.sin(s.time * 16);
    }
    powerIcon(ctx, type, x + 14, y + 142, 28, def.color);
    const time = type === 'blast' ? '' : String(Math.ceil(left));
    const words = named ? `${def.label} ${time}`.trim() : time;
    label(ctx, words, x + 36, y + 152, def.color);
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
  /** 0..1 of the first-serve card, which stands on the court. */
  card: number;
  /** 0..1 of the line that says where to drag; gone once it has been read. */
  hint: number;
  level: number;
  touch: boolean;
}

/** The deck itself: a panel, a track for the paddle's marker, and arrows. */
function paintDeck(g: CanvasRenderingContext2D, h: number): void {
  const bg = g.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#0e1238');
  bg.addColorStop(0.6, '#06071c');
  bg.addColorStop(1, COURT.void);
  g.fillStyle = bg;
  g.fillRect(0, 0, VIEW_W, h);

  // The line a ball is lost at: the court ends here.
  g.fillStyle = rgba(COURT.violet, 0.55);
  g.fillRect(0, 0, VIEW_W, 3);
  g.save();
  g.beginPath();
  g.rect(0, 3, VIEW_W, 9);
  g.clip();
  g.strokeStyle = rgba(COURT.violet, 0.28);
  g.lineWidth = 4;
  g.beginPath();
  for (let x = -12; x < VIEW_W + 12; x += 16) {
    g.moveTo(x, 12);
    g.lineTo(x + 9, 3);
  }
  g.stroke();
  g.restore();

  // The panel a thumb rests on.
  const top = 24;
  const ph = h - top - 16;
  slantPath(g, 16, top, 758, ph, 12);
  const panel = g.createLinearGradient(0, top, 0, top + ph);
  panel.addColorStop(0, '#141a4a');
  panel.addColorStop(1, '#090c26');
  g.fillStyle = panel;
  g.fill();
  g.strokeStyle = UI.lineStrong;
  g.lineWidth = 1.5;
  g.stroke();
  g.save();
  g.clip();
  g.fillStyle = 'rgba(255, 255, 255, 0.07)';
  for (let y = top + 80; y < top + ph - 10; y += 30) {
    for (let x = 134; x < 680; x += 30) g.fillRect(x, y, 3, 3);
  }
  g.restore();

  // The track the marker runs in, with a tick under every column of tiles.
  roundRectPath(g, 52, top + 18, 696, 22, 11);
  g.fillStyle = '#03041a';
  g.fill();
  g.strokeStyle = rgba(COURT.mint, 0.4);
  g.lineWidth = 1.5;
  g.stroke();
  g.fillStyle = 'rgba(255, 255, 255, 0.22)';
  for (let i = 0; i < 10; i++) {
    g.fillRect(67.8 + i * 75.6 - 1, top + 46, 2, 8);
  }

  // Arrows out of both sides: it slides.
  const mid = top + 40 + (ph - 40) / 2;
  const reach = Math.min(34, (ph - 70) / 2);
  g.lineWidth = 6;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      const x = VIEW_W / 2 + side * (296 + i * 26);
      g.strokeStyle = rgba(COURT.mint, 0.6 - i * 0.18);
      g.beginPath();
      g.moveTo(x, mid - reach);
      g.lineTo(x + side * reach * 0.62, mid);
      g.lineTo(x, mid + reach);
      g.stroke();
    }
  }
}

/** The room under the court: a track that follows the paddle, and the words. */
export function drawThumbPad(
  ctx: CanvasRenderingContext2D,
  t: TallCourt,
  v: PadView
): void {
  const y = t.thumbY;
  const h = t.height - y;
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  deckPlate.draw(ctx, `deck|${h}`, y, h, g => paintDeck(g, h));

  // The paddle's marker.
  const mw = Math.max(40, v.paddleW * 0.86);
  const mx = Math.max(56, Math.min(744 - mw, v.paddleX - mw / 2));
  roundRectPath(ctx, mx, y + 45, mw, 16, 8);
  ctx.fillStyle = COURT.mint;
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.fillRect(mx + 10, y + 49, mw - 20, 3);

  ctx.textAlign = 'center';
  const words = Math.min(v.hint, 1 - v.card);
  const mid = y + 64 + (h - 80) / 2;
  if (words > 0) {
    ctx.globalAlpha = words;
    ctx.font = sansFont(30, 700);
    ctx.fillStyle = UI.ink;
    ctx.fillText('DRAG ANYWHERE DOWN HERE', 400, v.verb ? mid - 14 : mid + 10);
  }
  if (v.verb && v.card < 1) {
    ctx.globalAlpha = 1 - v.card;
    ctx.font = displayFont(words > 0 ? 40 : 44);
    ctx.fillStyle = COURT.mint;
    ctx.fillText(
      `${v.touch ? 'TAP' : 'SPACE'} TO ${v.verb}`,
      400,
      words > 0 ? mid + 40 : mid + 16
    );
  }
  ctx.restore();
}

/** The first serve of a run, upright: what the controls are, on the court. */
export function drawTallCard(
  ctx: CanvasRenderingContext2D,
  t: TallCourt,
  v: PadView
): void {
  if (v.card <= 0) return;
  const y = Math.round(courtToCanvas(t, 360)) - 116;
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.globalAlpha = v.card;
  slantPath(ctx, 50, y, 700, 232, 16);
  ctx.fillStyle = 'rgba(8, 10, 30, 0.96)';
  ctx.fill();
  ctx.strokeStyle = UI.lineStrong;
  ctx.lineWidth = 2;
  ctx.stroke();
  slantPath(ctx, 66, y + 16, 12, 200, 12);
  ctx.fillStyle = COURT.mint;
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.font = displayFont(56);
  ctx.fillStyle = UI.ink;
  ctx.fillText('SERVE', 108, y + 74);
  label(ctx, `SET ${String(v.level).padStart(2, '0')}`, 420, y + 72);
  label(ctx, 'Drag to move the paddle', 108, y + 138, UI.ink, 34);
  label(
    ctx,
    v.touch ? 'Tap to serve' : 'Click or Space to serve',
    108,
    y + 192,
    UI.ink,
    34
  );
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
