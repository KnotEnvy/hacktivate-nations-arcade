// Floodlight's chrome: a broadcast scorebug across the top band, a serve
// card, lower-third banners for the beats, and the full-frame washes (hit
// vignette, last-brick flash, game-over dim).
//
// House style: every panel is a '/'-leaning parallelogram, numerals are
// Orbitron with dim leading zeros like a stadium board, labels are tracked
// Inter caps, values are JetBrains Mono. Amber appears only on the coin
// count; red only on the last serve and the OUT / MATCH OVER banners.

import {
  coinGlyph,
  displayFont,
  edgeVignette,
  ease,
  eyebrow,
  monoFont,
  sansFont,
  UI,
} from '@/games/shared/hud/canvasUi';
import { blink, idleTime } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import {
  CATCH_TIME,
  COURT,
  HUD_BAND,
  SLOW_TIME,
  STREAK_COLORS,
  VIEW_H,
  VIEW_W,
  WIDEN_TIME,
} from '../constants';
import type { PowerType } from '../entities/types';
import type { ActivePowers } from './powerups';
import { POWER_DEFS } from './powerups';
import { powerIcon, servePip, slantPath } from './icons';
import { rgba } from './color';

export interface HudState {
  score: number;
  best: number;
  coins: number;
  level: number;
  ballsInPlay: number;
  lives: number;
  maxLives: number;
  streak: number;
  streakMult: 1 | 2 | 3;
  streakPulse: number;
  powers: ActivePowers;
  time: number;
  /** Phone layout: fewer cells, type of 20px and up. */
  compact?: boolean;
  /** False holds the warning blinks steady (the flashes setting). */
  blink?: boolean;
}

/** How to word and size the prompts. */
export interface PromptStyle {
  compact: boolean;
  touch: boolean;
}

const DESK: PromptStyle = { compact: false, touch: false };

export interface BannerState {
  title: string;
  sub: string;
  accent: string;
  t: number;
  dur: number;
}

/** The band's small caps: bright enough to read against the cells. */
const LABEL = '#b6bdd0';

const SKEW = 8;
const CELL_Y = 6;
const CELL_H = 40;

/** Scorebug cells, left to right. */
export const CELLS = {
  flag: { x: 8, w: 6 },
  score: { x: 20, w: 214 },
  set: { x: 242, w: 118 },
  power: { x: 368, w: 204 },
  serves: { x: 580, w: 108 },
  streak: { x: 696, w: 92 },
} as const;

/** The phone band: score, set, power, serves and streak, in large type. */
export const COMPACT_CELLS = {
  flag: { x: 8, w: 6 },
  score: { x: 20, w: 180 },
  set: { x: 208, w: 84 },
  power: { x: 300, w: 288 },
  serves: { x: 596, w: 112 },
  streak: { x: 716, w: 72 },
} as const;

/** Where a paying brick's coin flies to. */
export const COIN_TARGET = { x: CELLS.score.x + 146, y: 39 };

const POWER_ORDER: PowerType[] = ['widen', 'slow', 'catch', 'blast'];
const POWER_TIME: Partial<Record<PowerType, number>> = {
  widen: WIDEN_TIME,
  slow: SLOW_TIME,
  catch: CATCH_TIME,
};

function cell(ctx: CanvasRenderingContext2D, x: number, w: number): void {
  slantPath(ctx, x, CELL_Y, w, CELL_H, SKEW);
  const g = ctx.createLinearGradient(0, CELL_Y, 0, CELL_Y + CELL_H);
  g.addColorStop(0, '#151a42');
  g.addColorStop(1, '#0b0e27');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = UI.line;
  ctx.lineWidth = 1;
  ctx.stroke();
}

/** A stadium-board number: zero-padded, the padding dimmed. */
function boardNumber(
  ctx: CanvasRenderingContext2D,
  value: number,
  digits: number,
  x: number,
  y: number,
  size: number,
  color: string = UI.ink
): void {
  const s = String(Math.max(0, Math.floor(value)));
  const pad = s.length < digits ? '0'.repeat(digits - s.length) : '';
  ctx.font = displayFont(size);
  ctx.textAlign = 'left';
  ctx.fillStyle = rgba('#8c93b8', 0.13);
  ctx.fillText(pad, x, y);
  ctx.fillStyle = color;
  ctx.fillText(s, x + ctx.measureText(pad).width, y);
}

function keycap(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string | 'left' | 'right'
): number {
  ctx.font = sansFont(9, 700);
  const arrow = label === 'left' || label === 'right';
  const w = arrow ? 17 : Math.max(17, ctx.measureText(label).width + 12);
  slantPath(ctx, x, y, w, 16, 3);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = UI.ink;
  if (arrow) {
    const cx = x + w / 2 + 1.5;
    const d = label === 'left' ? -1 : 1;
    ctx.beginPath();
    ctx.moveTo(cx + d * 4, y + 8);
    ctx.lineTo(cx - d * 2, y + 4);
    ctx.lineTo(cx - d * 2, y + 12);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.textAlign = 'center';
    ctx.fillText(label, x + w / 2 + 1.5, y + 11.5);
    ctx.textAlign = 'left';
  }
  return w;
}

/** The four power-tag slots in the POWER cell. */
const POWER_SLOTS = [
  { x: CELLS.power.x + 12, y: 10 },
  { x: CELLS.power.x + 108, y: 10 },
  { x: CELLS.power.x + 6, y: 29 },
  { x: CELLS.power.x + 102, y: 29 },
];

/** Everything in the band that never changes: ground, flag, cells. */
function paintBandChrome(
  ctx: CanvasRenderingContext2D,
  cells: typeof CELLS | typeof COMPACT_CELLS = CELLS
): void {
  ctx.fillStyle = COURT.void;
  ctx.fillRect(0, 0, VIEW_W, HUD_BAND);
  ctx.fillStyle = UI.line;
  ctx.fillRect(0, HUD_BAND - 1, VIEW_W, 1);

  // House flag.
  slantPath(ctx, cells.flag.x, CELL_Y, cells.flag.w, CELL_H, SKEW);
  ctx.fillStyle = COURT.mint;
  ctx.fill();

  for (const c of [
    cells.score,
    cells.set,
    cells.power,
    cells.serves,
    cells.streak,
  ]) {
    cell(ctx, c.x, c.w);
  }
}

export class HudRenderer {
  private chrome: HTMLCanvasElement | null = null;

  /** Paint the band's static chrome once. */
  build(compact = false): void {
    if (typeof document === 'undefined') return;
    const c = document.createElement('canvas');
    c.width = VIEW_W;
    c.height = HUD_BAND;
    const g = c.getContext('2d');
    if (!g) return;
    paintBandChrome(g, compact ? COMPACT_CELLS : CELLS);
    this.chrome = c;
  }

  // =========================================================== band ====

  band(ctx: CanvasRenderingContext2D, s: HudState): void {
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    if (this.chrome) ctx.drawImage(this.chrome, 0, 0);
    else paintBandChrome(ctx, s.compact ? COMPACT_CELLS : CELLS);
    if (s.compact) {
      this.compactBand(ctx, s);
      ctx.restore();
      return;
    }

    this.scoreCell(ctx, s);
    this.setCell(ctx, s);
    this.powerCell(ctx, s);
    this.servesCell(ctx, s);
    this.streakCell(ctx, s);
    ctx.restore();
  }

  private compactBand(ctx: CanvasRenderingContext2D, s: HudState): void {
    const C = COMPACT_CELLS;
    const label = (text: string, x: number): void => {
      ctx.font = sansFont(20, 700);
      ctx.textAlign = 'left';
      ctx.fillStyle = UI.inkMuted;
      ctx.fillText(text, x, 24);
    };
    label('SCORE', C.score.x + 16);
    boardNumber(ctx, s.score, 6, C.score.x + 14, 46, 22);
    label('SET', C.set.x + 18);
    boardNumber(ctx, s.level, 2, C.set.x + 18, 46, 22);

    const live = POWER_ORDER.filter(t =>
      t === 'blast' ? s.powers.blast : (s.powers[t as 'widen'] ?? 0) > 0
    );
    if (live.length === 0) {
      label('POWER', C.power.x + 16);
      ctx.fillStyle = UI.inkMuted;
      ctx.font = sansFont(20, 600);
      ctx.fillText('Catch a capsule', C.power.x + 14, 46);
    }
    live.forEach((type, i) => {
      const x = C.power.x + 14 + (i % 2) * 136 - Math.floor(i / 2) * 4;
      const y = i < 2 ? 24 : 45;
      const def = POWER_DEFS[type];
      const left = type === 'blast' ? 0 : (s.powers[type as 'widen'] ?? 0);
      ctx.save();
      // Fading in the last two seconds.
      if (type !== 'blast' && left < 2 && s.blink !== false) {
        ctx.globalAlpha = 0.55 + 0.45 * Math.sin(s.time * 16);
      }
      powerIcon(ctx, type, x + 9, y - 7, 15, def.color);
      ctx.font = sansFont(20, 700);
      ctx.textAlign = 'left';
      ctx.fillStyle = def.color;
      const time = type === 'blast' ? '' : ` ${Math.ceil(left)}`;
      ctx.fillText(`${def.label}${time}`, x + 22, y);
      ctx.restore();
    });

    // The ball on the court is the one in play; these are the ones behind it.
    label('SPARES', C.serves.x + 14);
    if (s.lives === 1) {
      ctx.save();
      if (s.blink !== false) {
        ctx.globalAlpha = 0.55 + 0.45 * Math.abs(Math.sin(s.time * 5));
      }
      ctx.font = sansFont(20, 800);
      ctx.fillStyle = UI.bad;
      ctx.fillText('LAST', C.serves.x + 14, 46);
      ctx.restore();
    }
    for (let i = 0; s.lives > 1 && i < s.maxLives - 1; i++) {
      servePip(
        ctx,
        C.serves.x + 13 + i * 18,
        32,
        14,
        12,
        i < s.lives - 1,
        COURT.mint,
        'rgba(255, 255, 255, 0.16)'
      );
    }

    ctx.font = displayFont(28);
    ctx.textAlign = 'center';
    ctx.fillStyle =
      s.streak > 0 ? STREAK_COLORS[s.streakMult - 1] : UI.inkFaint;
    ctx.fillText(`x${s.streakMult}`, C.streak.x + C.streak.w / 2, 37);
  }

  private scoreCell(ctx: CanvasRenderingContext2D, s: HudState): void {
    const x = CELLS.score.x;
    eyebrow(ctx, 'SCORE', x + 16, 19, 'left', LABEL);
    boardNumber(ctx, s.score, 6, x + 14, 42, 22);

    const bx = x + 140;
    eyebrow(ctx, 'BEST', bx, 19, 'left', LABEL);
    ctx.font = monoFont(13, 700);
    ctx.textAlign = 'left';
    ctx.fillStyle = UI.ink;
    ctx.fillText(String(s.best), bx, 32);
    // Currency is always amber and nothing else is.
    coinGlyph(ctx, COIN_TARGET.x, COIN_TARGET.y, 4.5);
    ctx.font = monoFont(12, 700);
    ctx.fillStyle = UI.coin;
    ctx.fillText(String(s.coins), bx + 13, 43.5);
  }

  private setCell(ctx: CanvasRenderingContext2D, s: HudState): void {
    const x = CELLS.set.x;
    eyebrow(ctx, 'SET', x + 16, 19, 'left', LABEL);
    boardNumber(ctx, s.level, 2, x + 14, 42, 22);
    eyebrow(ctx, 'BALLS', x + 62, 19, 'left', LABEL);
    // Six sockets, one lit for every ball on the court.
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    for (let i = 0; i < Math.min(6, s.ballsInPlay); i++) {
      const cx = x + 66.5 + (i % 3) * 12;
      const cy = 29 + Math.floor(i / 3) * 10;
      ctx.moveTo(cx + 4, cy);
      ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = Math.max(0, s.ballsInPlay); i < 6; i++) {
      const cx = x + 66.5 + (i % 3) * 12;
      const cy = 29 + Math.floor(i / 3) * 10;
      ctx.moveTo(cx + 3.4, cy);
      ctx.arc(cx, cy, 3.4, 0, Math.PI * 2);
    }
    ctx.stroke();
  }

  private powerCell(ctx: CanvasRenderingContext2D, s: HudState): void {
    const live = POWER_ORDER.filter(t =>
      t === 'blast' ? s.powers.blast : (s.powers[t as 'widen'] ?? 0) > 0
    );
    if (live.length === 0) {
      // Nothing running: say what the cell is for, quietly, like the other
      // cells, rather than leaving an empty panel.
      const x = CELLS.power.x;
      eyebrow(ctx, 'POWER', x + 16, 19, 'left', LABEL);
      // An empty socket the shape of a capsule, with the way in marked.
      const sx = x + 14;
      const sw = 36;
      slantPath(ctx, sx, 25, sw, 15, 3);
      ctx.fillStyle = 'rgba(3, 4, 18, 0.75)';
      ctx.fill();
      ctx.setLineDash([3, 2.5]);
      ctx.strokeStyle = rgba(COURT.mint, 0.8);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(sx + sw / 2 - 2.5, 29.5);
      ctx.lineTo(sx + sw / 2 + 1.5, 33.5);
      ctx.lineTo(sx + sw / 2 + 5.5, 29.5);
      ctx.strokeStyle = rgba(COURT.mint, 0.95);
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.font = sansFont(11, 600);
      ctx.textAlign = 'left';
      ctx.fillStyle = UI.inkMuted;
      ctx.fillText('Catch a falling capsule', sx + sw + 9, 36.5);
      return;
    }
    live.forEach((type, i) => {
      const slot = POWER_SLOTS[i];
      if (slot) this.powerTag(ctx, slot.x, slot.y, type, s);
    });
  }

  private powerTag(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    type: PowerType,
    s: HudState
  ): void {
    const def = POWER_DEFS[type];
    const w = 88;
    const h = 14;
    const total = POWER_TIME[type];
    const left = type === 'blast' ? 1 : (s.powers[type as 'widen'] ?? 0);
    const frac = total ? left / total : 1;
    // Warn in the last two seconds by blinking.
    const beat =
      total && left < 2 && s.blink !== false
        ? 0.55 + 0.45 * Math.sin(s.time * 16)
        : 1;

    ctx.save();
    ctx.globalAlpha = beat;
    slantPath(ctx, x, y, w, h, 3);
    ctx.fillStyle = rgba(def.color, 0.16);
    ctx.fill();
    ctx.strokeStyle = rgba(def.color, 0.6);
    ctx.lineWidth = 1;
    ctx.stroke();
    powerIcon(ctx, type, x + 11, y + 7, 9, def.color);
    ctx.font = sansFont(9, 700);
    ctx.textAlign = 'left';
    ctx.fillStyle = UI.ink;
    ctx.fillText(def.label, x + 21, y + 10.5);
    ctx.font = monoFont(9, 700);
    ctx.textAlign = 'right';
    ctx.fillStyle = UI.inkMuted;
    ctx.fillText(
      type === 'blast' ? 'ARMED' : left.toFixed(1),
      x + w - 2,
      y + 10.5
    );
    ctx.fillStyle = def.color;
    ctx.fillRect(x + 1, y + h - 2, (w - 2) * Math.max(0, Math.min(1, frac)), 2);
    ctx.restore();
  }

  private servesCell(ctx: CanvasRenderingContext2D, s: HudState): void {
    const x = CELLS.serves.x;
    eyebrow(ctx, 'SPARES', x + 16, 19, 'left', LABEL);
    if (s.lives === 1) {
      ctx.save();
      if (s.blink !== false) {
        ctx.globalAlpha = 0.55 + 0.45 * Math.abs(Math.sin(s.time * 5));
      }
      ctx.font = sansFont(13, 800);
      ctx.textAlign = 'left';
      ctx.fillStyle = '#ff8a8a';
      ctx.fillText('LAST BALL', x + 14, 39);
      ctx.restore();
      return;
    }
    for (let i = 0; i < s.maxLives - 1; i++) {
      servePip(
        ctx,
        x + 13 + i * 18,
        30,
        14,
        5,
        i < s.lives - 1,
        COURT.mint,
        'rgba(255, 255, 255, 0.16)'
      );
    }
  }

  private streakCell(ctx: CanvasRenderingContext2D, s: HudState): void {
    const x = CELLS.streak.x;
    const live = s.streak > 0;
    eyebrow(ctx, 'STREAK', x + 16, 19, 'left', LABEL);
    const color = live ? STREAK_COLORS[s.streakMult - 1] : UI.inkMuted;
    const calm = getPlayerSettings().reducedMotion;
    const pop = calm ? 1 : 1 + ease.outCubic(s.streakPulse / 0.35) * 0.35;
    ctx.save();
    ctx.translate(x + 14, 42);
    ctx.scale(pop, pop);
    ctx.font = displayFont(21);
    ctx.textAlign = 'left';
    ctx.fillStyle = color;
    ctx.fillText(`x${s.streakMult}`, 0, 0);
    ctx.restore();

    // Six segments: the first three light toward x2 (violet), the next
    // three toward x3 (magenta).
    for (let i = 0; i < 6; i++) {
      const sx = x + 50 + i * 6;
      slantPath(ctx, sx, 29, 4.2, 12, 2.4);
      if (i < s.streak) {
        ctx.fillStyle = STREAK_COLORS[i < 3 ? 1 : 2];
        if (s.streakMult === 3) {
          ctx.globalAlpha = blink(0.7 + 0.3 * Math.sin(idleTime(s.time) * 12));
        }
        ctx.fill();
        ctx.globalAlpha = 1;
      } else {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.fill();
      }
    }
    ctx.font = monoFont(11, 700);
    ctx.textAlign = 'right';
    ctx.fillStyle = live ? UI.ink : UI.inkMuted;
    ctx.fillText(String(s.streak), x + CELLS.streak.w - 3, 19.5);
  }

  // ====================================================== serve card ====

  /** The first serve of a run: what the controls are. */
  serveCard(
    ctx: CanvasRenderingContext2D,
    alpha: number,
    level: number,
    style: PromptStyle = DESK
  ): void {
    if (alpha <= 0) return;
    if (style.compact) {
      this.compactServeCard(ctx, alpha, level, style.touch);
      return;
    }
    const w = 488;
    const h = 78;
    const x = VIEW_W / 2 - w / 2;
    const y = 352;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textBaseline = 'alphabetic';
    slantPath(ctx, x, y, w, h, 10);
    ctx.fillStyle = 'rgba(8, 10, 30, 0.9)';
    ctx.fill();
    ctx.strokeStyle = UI.lineStrong;
    ctx.lineWidth = 1;
    ctx.stroke();
    slantPath(ctx, x + 6, y + 8, 7, h - 16, 8);
    ctx.fillStyle = COURT.mint;
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = UI.ink;
    ctx.font = displayFont(24);
    ctx.fillText('SERVE', x + 28, y + 44);
    eyebrow(
      ctx,
      `SET ${String(level).padStart(2, '0')} · BREAK EVERY TILE`,
      x + 30,
      y + 62,
      'left',
      UI.inkMuted
    );

    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(x + 206, y + 14, 1, h - 28);

    let cx = x + 222;
    const r1 = y + 20;
    cx += keycap(ctx, cx, r1, 'left') + 4;
    cx += keycap(ctx, cx, r1, 'right') + 6;
    ctx.font = sansFont(11, 600);
    ctx.fillStyle = UI.inkFaint;
    ctx.fillText('/', cx, r1 + 12);
    cx += 10;
    cx += keycap(ctx, cx, r1, 'A') + 4;
    cx += keycap(ctx, cx, r1, 'D') + 8;
    ctx.font = sansFont(11, 600);
    ctx.fillStyle = UI.inkMuted;
    ctx.fillText(
      style.touch ? 'drag to move' : 'mouse or drag to move',
      cx,
      r1 + 12
    );

    cx = x + 218;
    const r2 = y + 44;
    cx += keycap(ctx, cx, r2, 'SPACE') + 8;
    ctx.font = sansFont(11, 600);
    ctx.fillStyle = UI.inkMuted;
    ctx.fillText(
      style.touch ? 'or tap to launch' : 'click or tap to launch',
      cx,
      r2 + 12
    );
    ctx.restore();
  }

  private compactServeCard(
    ctx: CanvasRenderingContext2D,
    alpha: number,
    level: number,
    touch: boolean
  ): void {
    const w = 540;
    const h = 156;
    const x = VIEW_W / 2 - w / 2;
    const y = 330;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textBaseline = 'alphabetic';
    slantPath(ctx, x, y, w, h, 14);
    ctx.fillStyle = 'rgba(8, 10, 30, 0.92)';
    ctx.fill();
    ctx.strokeStyle = UI.lineStrong;
    ctx.lineWidth = 1;
    ctx.stroke();
    slantPath(ctx, x + 8, y + 10, 10, h - 20, 10);
    ctx.fillStyle = COURT.mint;
    ctx.fill();

    ctx.textAlign = 'left';
    ctx.fillStyle = UI.ink;
    ctx.font = displayFont(40);
    ctx.fillText('SERVE', x + 38, y + 56);
    ctx.font = sansFont(20, 700);
    ctx.fillStyle = UI.inkMuted;
    ctx.fillText(`SET ${String(level).padStart(2, '0')}`, x + 250, y + 52);
    ctx.fillStyle = UI.ink;
    ctx.font = sansFont(26, 600);
    ctx.fillText(
      touch ? 'Drag to move the paddle' : 'Mouse or arrows move the paddle',
      x + 40,
      y + 100
    );
    ctx.fillText(
      touch ? 'Tap to serve' : 'Click or Space to serve',
      x + 40,
      y + 136
    );
    ctx.restore();
  }

  /** Every later serve: one quiet line under the paddle. */
  servePrompt(
    ctx: CanvasRenderingContext2D,
    cx: number,
    y: number,
    alpha: number,
    verb = 'SERVE',
    style: PromptStyle = DESK
  ): void {
    if (alpha <= 0) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = sansFont(style.compact ? 22 : 10, 700);
    ctx.textAlign = 'center';
    ctx.fillStyle = UI.inkMuted;
    const x = Math.max(120, Math.min(VIEW_W - 120, cx));
    const how = style.touch ? 'TAP' : 'SPACE OR CLICK';
    ctx.fillText(`${verb}  ·  ${how}`, x, y);
    ctx.restore();
  }

  // ========================================================= banners ====

  /** A lower-third strip that wipes in from the left and out to the right. */
  banner(
    ctx: CanvasRenderingContext2D,
    b: BannerState,
    compact = false,
    tall = false
  ): void {
    const inT = Math.min(1, b.t / 0.24);
    const outT = Math.max(0, (b.t - (b.dur - 0.22)) / 0.22);
    if (outT >= 1) return;
    ctx.save();
    ctx.textBaseline = 'alphabetic';
    const titleSize = tall ? 56 : compact ? 42 : 26;
    const subSize = tall ? 30 : compact ? 21 : 11;
    ctx.font = displayFont(titleSize);
    const tw = ctx.measureText(b.title).width;
    ctx.font = monoFont(subSize, 700);
    const sw = ctx.measureText(b.sub).width;
    const w = Math.max(compact ? 480 : 360, Math.max(tw, sw) + 96);
    const h = tall ? 132 : compact ? 104 : 64;
    const x0 = VIEW_W / 2 - w / 2;
    const y = compact ? 300 : 318;
    const { flashes, reducedMotion: calm } = getPlayerSettings();
    // With Reduce motion the strip fades in and out where it stands.
    const x = calm
      ? x0
      : x0 -
        (1 - ease.outCubic(inT)) * (x0 + w + 20) +
        ease.inOutSine(outT) * (VIEW_W - x0 + 20);
    if (calm) ctx.globalAlpha = inT * (1 - outT);

    slantPath(ctx, x, y, w, h, 12);
    ctx.fillStyle = 'rgba(6, 8, 26, 0.94)';
    ctx.fill();
    ctx.strokeStyle = UI.lineStrong;
    ctx.lineWidth = 1;
    ctx.stroke();
    slantPath(ctx, x + 8, y + 8, 10, h - 16, 10);
    ctx.fillStyle = b.accent;
    ctx.fill();

    // One light sweep across the strip as it lands.
    const sweep = Math.min(1, b.t / 0.6);
    if (sweep < 1 && flashes && !calm) {
      ctx.save();
      slantPath(ctx, x, y, w, h, 12);
      ctx.clip();
      const sx = x + sweep * (w + 120) - 60;
      const g = ctx.createLinearGradient(sx - 50, 0, sx + 50, 0);
      g.addColorStop(0, 'rgba(255, 255, 255, 0)');
      g.addColorStop(0.5, 'rgba(255, 255, 255, 0.18)');
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(sx - 50, y, 100, h);
      ctx.restore();
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = UI.ink;
    ctx.font = displayFont(titleSize);
    ctx.fillText(b.title, x + 36, y + (tall ? 68 : compact ? 52 : 35));
    ctx.font = monoFont(subSize, 700);
    ctx.fillStyle = UI.inkMuted;
    ctx.fillText(b.sub, x + 38, y + (tall ? 112 : compact ? 86 : 53));
    ctx.restore();
  }

  // ======================================================== overlays ====

  /** Washes over the court, under the band. */
  overlays(
    ctx: CanvasRenderingContext2D,
    o: { hurt: number; flash: number; slowmo: number; dim: number }
  ): void {
    if (o.slowmo > 0)
      edgeVignette(ctx, VIEW_W, VIEW_H, COURT.mintBright, o.slowmo * 0.7);
    if (o.hurt > 0) edgeVignette(ctx, VIEW_W, VIEW_H, UI.bad, o.hurt);
    if (o.flash > 0) {
      // Brighten, do not fog: the flash is added light.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = `rgba(150, 255, 230, ${Math.min(0.4, o.flash * 0.4)})`;
      ctx.fillRect(0, HUD_BAND, VIEW_W, VIEW_H - HUD_BAND);
      ctx.restore();
    }
    if (o.dim > 0) {
      ctx.save();
      ctx.fillStyle = `rgba(2, 3, 10, ${Math.min(0.55, o.dim * 0.55)})`;
      ctx.fillRect(0, HUD_BAND, VIEW_W, VIEW_H - HUD_BAND);
      ctx.restore();
    }
  }
}
