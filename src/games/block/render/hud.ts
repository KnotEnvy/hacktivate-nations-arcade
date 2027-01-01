// Glass plaques in two columns either side of the well. Nothing here ever
// reaches into the playfield.

import {
  displayFont,
  monoFont,
  roundRectPath,
  sansFont,
  withAlpha,
} from '@/games/shared/hud/canvasUi';
import { blink, idleTime } from '@/games/shared/fx/comfort';
import { LINES_PER_LEVEL, MODES, type ModeId } from '../logic/modes';
import type { Kind } from '../logic/pieces';
import type { Round } from '../logic/round';
import { AFTERGLOW_BONUS } from '../logic/scoring';
import type { BlockSave } from '../state/save';
import { layer } from './cache';
import type { Tall } from './layout';
import { INK, LEFT, MOODS, MUTED, PEWTER, RIGHT } from './theme';
import type { Tiles } from './tiles';

type Ctx = CanvasRenderingContext2D;

const AMBER = '#ffd1a1';
/** Small words a phone still has to read: brighter than MUTED. */
const SOFT = '#ddd7e6';
/** What a lit afterglow is worth, read from the scoring rule. */
const GLOW_GIVES = `BIG CLEARS x${AFTERGLOW_BONUS}`;

let pool: HTMLCanvasElement | null = null;

/**
 * A soft pool of amber light behind the afterglow words. It breathes slowly;
 * with Reduce motion on, or flashes off, it holds still.
 */
function amberPool(
  ctx: Ctx,
  cx: number,
  cy: number,
  w: number,
  h: number,
  seconds: number
): void {
  if (typeof document === 'undefined') return;
  pool ??= layer(
    128,
    64,
    g => {
      g.scale(1, 0.5);
      const light = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      light.addColorStop(0, 'rgba(255, 190, 120, 0.5)');
      light.addColorStop(0.55, 'rgba(255, 170, 110, 0.17)');
      light.addColorStop(1, 'rgba(255, 170, 110, 0)');
      g.fillStyle = light;
      g.fillRect(0, 0, 128, 128);
    },
    1
  );
  ctx.globalAlpha = blink(
    0.78 + 0.22 * Math.sin(idleTime(seconds) * 2.2),
    0.78
  );
  ctx.drawImage(pool, cx - w / 2, cy - h / 2, w, h);
  ctx.globalAlpha = 1;
}

export function plaque(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  edge = PEWTER
): void {
  ctx.fillStyle = 'rgba(10, 8, 16, 0.82)';
  roundRectPath(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = withAlpha(edge, 0.55);
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
  roundRectPath(ctx, x + 2, y + 2, w - 4, 16, 9);
  ctx.fill();
}

export function label(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  color = MUTED,
  size = 19
): void {
  ctx.font = sansFont(size, 700);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

export const clock = (seconds: number): string => {
  const whole = Math.max(0, seconds);
  const m = Math.floor(whole / 60);
  return `${m}:${(whole % 60).toFixed(1).padStart(4, '0')}`;
};

export interface HudModel {
  round: Round;
  mode: ModeId;
  seconds: number;
  timeLeft: number | null;
  save: BlockSave;
  touch: boolean;
  /** 0..1 flash on the score when it jumps. */
  scorePulse: number;
}

export function bestLine(mode: ModeId, save: BlockSave, today: number): string {
  if (mode === 'sprint')
    return save.bestSprint ? clock(save.bestSprint) : 'none yet';
  const best =
    mode === 'climb'
      ? save.bestClimb
      : mode === 'dash'
        ? save.bestDash
        : save.dailyKey === today
          ? save.dailyBest
          : 0;
  return best ? best.toLocaleString('en-US') : 'none yet';
}

const COLUMN_TOP = 16;
const COLUMN_END = 584;
const GAP = 14;
const HINT_LINE = 26;

interface Span {
  y: number;
  h: number;
}

/**
 * The left column, top to bottom: hold, the lessons still to learn right under
 * it, the level, then rows and time. It always fills the column: as the
 * lessons go, the plaques share out the room they leave.
 */
export function leftColumn(lessons: number): {
  hold: Span;
  hints: Span | null;
  level: Span;
  stats: Span;
} {
  const hintsH = lessons ? 12 + lessons * HINT_LINE : 0;
  const spare =
    COLUMN_END -
    COLUMN_TOP -
    2 * GAP -
    118 -
    166 -
    112 -
    (lessons ? hintsH + GAP : 0);
  const hold = { y: COLUMN_TOP, h: 118 + Math.round(spare * 0.25) };
  let y = hold.y + hold.h + GAP;
  const hints = lessons ? { y, h: hintsH } : null;
  if (hints) y += hintsH + GAP;
  const level = { y, h: 166 + Math.round(spare * 0.35) };
  y += level.h + GAP;
  return { hold, hints, level, stats: { y, h: COLUMN_END - y } };
}

function holdPlaque(
  ctx: Ctx,
  tiles: Tiles,
  round: Round,
  touch: boolean,
  at: Span
): void {
  const { x, w } = LEFT;
  plaque(ctx, x, at.y, w, at.h);
  label(ctx, 'HOLD', x + 16, at.y + 26);
  ctx.textAlign = 'right';
  label(ctx, touch ? 'swipe up' : 'C', x + w - 16, at.y + 26, MUTED, 17);
  ctx.textAlign = 'left';
  if (round.held) {
    ctx.globalAlpha = round.holdUsed ? 0.35 : 1;
    tiles.piece(ctx, round.held, x + w / 2, at.y + 26 + at.h / 2 - 11, 26);
    ctx.globalAlpha = 1;
  }
}

function levelPlaque(ctx: Ctx, model: HudModel, at: Span): void {
  const { x, w } = LEFT;
  const { round, mode } = model;
  const mood = MOODS[(round.level - 1) % MOODS.length];
  // Room past the smallest plaque goes to the number and the air around it.
  const more = at.h - 166;
  plaque(ctx, x, at.y, w, at.h, mood.lamp);
  label(ctx, MODES[mode].name, x + 16, at.y + 28, mood.lamp, 22);
  const row = at.y + 58 + Math.round(more * 0.2);
  label(ctx, 'LEVEL', x + 16, row);
  ctx.font = displayFont(52 + Math.round(more * 0.25), 800);
  ctx.fillStyle = INK;
  ctx.fillText(
    String(round.level),
    x + 14,
    at.y + 114 + Math.round(more * 0.62)
  );
  ctx.textAlign = 'right';
  label(ctx, mood.name, x + w - 16, row, MUTED, 17);
  ctx.textAlign = 'left';
  // Ten little lamps fill toward the next level.
  const lit = round.lines % LINES_PER_LEVEL;
  const lampY = at.y + at.h - 24;
  for (let i = 0; i < LINES_PER_LEVEL; i++) {
    const cx = x + 22 + i * 18;
    ctx.fillStyle = i < lit ? mood.lamp : 'rgba(255, 255, 255, 0.13)';
    ctx.beginPath();
    ctx.arc(cx, lampY, i < lit ? 6 : 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function statsPlaque(ctx: Ctx, model: HudModel, at: Span): void {
  const { x, w } = LEFT;
  const { round, mode, seconds, timeLeft } = model;
  plaque(ctx, x, at.y, w, at.h);
  // Two rows, each in the middle of its half; a taller plaque sets them larger.
  const more = Math.min(6, Math.round((at.h - 112) / 10));
  const rows = at.y + at.h * 0.25 + 9;
  const time = at.y + at.h * 0.75 + 7;
  if (at.h > 130) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.fillRect(x + 16, Math.round(at.y + at.h / 2), w - 32, 1);
  }
  const goal = MODES[mode].lineGoal;
  label(ctx, goal ? 'ROWS LEFT' : 'ROWS', x + 16, rows);
  ctx.textAlign = 'right';
  ctx.font = displayFont(28 + more, 700);
  ctx.fillStyle = INK;
  ctx.fillText(
    String(goal ? Math.max(0, goal - round.lines) : round.lines),
    x + w - 16,
    rows + 4
  );
  ctx.textAlign = 'left';
  label(ctx, timeLeft === null ? 'TIME' : 'LEFT', x + 16, time);
  ctx.textAlign = 'right';
  const urgent = timeLeft !== null && timeLeft < 15;
  ctx.font = monoFont(26 + more, 700);
  ctx.fillStyle = urgent ? '#ff6b6f' : INK;
  ctx.fillText(clock(timeLeft ?? seconds), x + w - 16, time + 4);
  ctx.textAlign = 'left';
}

function scorePlaque(ctx: Ctx, model: HudModel, today: number): void {
  const { x, w } = RIGHT;
  plaque(ctx, x, 16, w, 118);
  label(ctx, 'SCORE', x + 16, 42);
  const text = model.round.score.toLocaleString('en-US');
  ctx.font = displayFont(text.length > 9 ? 26 : 34, 800);
  ctx.fillStyle = model.scorePulse > 0.05 ? '#ffffff' : INK;
  ctx.textAlign = 'right';
  ctx.fillText(text, x + w - 16, 86);
  ctx.font = sansFont(17, 600);
  ctx.fillStyle = MUTED;
  ctx.fillText(
    `${model.mode === 'sprint' ? 'Best time' : 'Best'} ${bestLine(model.mode, model.save, today)}`,
    x + w - 16,
    118
  );
  ctx.textAlign = 'left';
}

function nextPlaque(ctx: Ctx, tiles: Tiles, round: Round): void {
  const { x, w } = RIGHT;
  plaque(ctx, x, 148, w, 316);
  label(ctx, 'NEXT', x + 16, 176);
  const queue = round.queue(5);
  tiles.piece(ctx, queue[0], x + w / 2, 218, 26);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.1)';
  ctx.fillRect(x + 24, 256, w - 48, 1);
  ctx.globalAlpha = 0.9;
  for (let i = 1; i < queue.length; i++) {
    tiles.piece(ctx, queue[i], x + w / 2, 236 + i * 52, 19);
  }
  ctx.globalAlpha = 1;
}

function streakPlaque(ctx: Ctx, model: HudModel): void {
  const { x, w } = RIGHT;
  const { combo, afterglow } = model.round.scorer;
  const hot = afterglow > 0;
  plaque(ctx, x, 478, w, 106, hot ? AMBER : PEWTER);
  label(ctx, 'COMBO', x + 16, 508);
  ctx.textAlign = 'right';
  ctx.font = displayFont(24, 800);
  ctx.fillStyle = combo > 1 ? INK : '#6f6a80';
  ctx.fillText(combo > 1 ? `x${combo}` : '-', x + w - 16, 512);
  ctx.textAlign = 'left';
  if (hot) amberPool(ctx, x + w / 2, 550, w - 8, 62, model.seconds);
  label(ctx, 'AFTERGLOW', x + 16, 546, hot ? AMBER : MUTED);
  // Unlit, how to light it; lit, what it is worth.
  label(
    ctx,
    hot ? GLOW_GIVES : 'four rows or a twist',
    x + 16,
    570,
    hot ? INK : MUTED,
    16
  );
  // A lamp that stays lit while four-row and twist clears keep coming.
  const cx = x + w - 30;
  ctx.fillStyle = hot
    ? 'rgba(255, 209, 161, 0.25)'
    : 'rgba(255, 255, 255, 0.07)';
  ctx.beginPath();
  ctx.arc(cx, 540, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = hot ? AMBER : '#4a4658';
  ctx.beginPath();
  ctx.arc(cx, 540, 7, 0, Math.PI * 2);
  ctx.fill();
}

const HINTS: {
  key: keyof BlockSave['learned'];
  keys: string;
  touch: string;
}[] = [
  { key: 'move', keys: 'Arrows move', touch: 'Drag to slide' },
  { key: 'turn', keys: 'Up turns, Z back', touch: 'Tap to turn' },
  { key: 'drop', keys: 'Space drops', touch: 'Flick down' },
  { key: 'hold', keys: 'C holds', touch: 'Swipe up: hold' },
];

/** Teaches by doing: each line goes once the player has done it. */
function hints(ctx: Ctx, model: HudModel, left: typeof HINTS, at: Span): void {
  const { x, w } = LEFT;
  plaque(ctx, x, at.y, w, at.h);
  left.forEach((hint, i) => {
    label(
      ctx,
      model.touch ? hint.touch : hint.keys,
      x + 16,
      at.y + 26 + i * HINT_LINE,
      INK,
      18
    );
  });
}

export function drawHud(
  ctx: Ctx,
  tiles: Tiles,
  model: HudModel,
  today: number
): void {
  ctx.textAlign = 'left';
  const lessons = HINTS.filter(h => !model.save.learned[h.key]);
  const column = leftColumn(lessons.length);
  holdPlaque(ctx, tiles, model.round, model.touch, column.hold);
  if (column.hints) hints(ctx, model, lessons, column.hints);
  levelPlaque(ctx, model, column.level);
  statsPlaque(ctx, model, column.stats);
  scorePlaque(ctx, model, today);
  nextPlaque(ctx, tiles, model.round);
  streakPlaque(ctx, model);
}

function tallInfo(ctx: Ctx, model: HudModel, tall: Tall, today: number): void {
  const { x, y, w, h } = tall.info;
  const { round, mode, seconds, timeLeft } = model;
  const mood = MOODS[(round.level - 1) % MOODS.length];
  const { combo, afterglow } = round.scorer;
  plaque(ctx, x, y, w, h, afterglow > 0 ? AMBER : mood.lamp);
  ctx.textAlign = 'left';
  label(ctx, MODES[mode].name, x + 22, y + 40, mood.lamp, 32);
  ctx.textAlign = 'right';
  label(
    ctx,
    `Best ${bestLine(mode, model.save, today)}`,
    x + w - 18,
    y + 39,
    SOFT,
    29
  );
  ctx.textAlign = 'center';
  ctx.font = displayFont(58, 800);
  ctx.fillStyle = model.scorePulse > 0.05 ? '#ffffff' : INK;
  ctx.fillText(round.score.toLocaleString('en-US'), x + w / 2, y + 104);

  // Sprint counts its rows down; the other modes show the level.
  const goal = MODES[mode].lineGoal;
  ctx.textAlign = 'left';
  label(
    ctx,
    goal ? `${Math.max(0, goal - round.lines)} TO GO` : `LEVEL ${round.level}`,
    x + 22,
    y + 152,
    INK,
    32
  );
  ctx.textAlign = 'right';
  ctx.font = monoFont(32, 700);
  ctx.fillStyle = timeLeft !== null && timeLeft < 15 ? '#ff6b6f' : INK;
  ctx.fillText(clock(timeLeft ?? seconds), x + w - 22, y + 152);
  ctx.textAlign = 'center';

  // The bottom line shows a running streak, or the lamps to the next level.
  if (combo > 1 || afterglow > 0) {
    const text = [
      combo > 1 ? `COMBO x${combo}` : '',
      afterglow > 0 ? 'AFTERGLOW' : '',
    ]
      .filter(Boolean)
      .join('   ');
    if (afterglow > 0) {
      amberPool(ctx, x + w / 2, y + 178, w - 12, 58, seconds);
    }
    ctx.font = sansFont(30, 700);
    ctx.fillStyle = afterglow > 0 ? AMBER : INK;
    ctx.fillText(text, x + w / 2, y + 189, w - 40);
  } else {
    const lit = round.lines % LINES_PER_LEVEL;
    for (let i = 0; i < LINES_PER_LEVEL; i++) {
      ctx.fillStyle = i < lit ? mood.lamp : 'rgba(255, 255, 255, 0.13)';
      ctx.beginPath();
      ctx.arc(x + 45 + i * 34, y + 180, i < lit ? 9 : 7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.textAlign = 'left';
}

/** One row of numbers over the glass: mode and level, the score, the clock. */
function flankInfo(ctx: Ctx, model: HudModel, tall: Tall, today: number): void {
  const { x, y, w, h } = tall.info;
  const { round, mode, seconds, timeLeft } = model;
  const mood = MOODS[(round.level - 1) % MOODS.length];
  const { combo, afterglow } = round.scorer;
  plaque(ctx, x, y, w, h, afterglow > 0 ? AMBER : mood.lamp);
  ctx.textAlign = 'left';
  label(ctx, MODES[mode].name, x + 20, y + 38, mood.lamp, 30);
  const goal = MODES[mode].lineGoal;
  label(
    ctx,
    goal ? `${Math.max(0, goal - round.lines)} TO GO` : `LEVEL ${round.level}`,
    x + 20,
    y + 76,
    INK,
    30
  );
  ctx.textAlign = 'center';
  ctx.font = displayFont(54, 800);
  ctx.fillStyle = model.scorePulse > 0.05 ? '#ffffff' : INK;
  ctx.fillText(round.score.toLocaleString('en-US'), x + w / 2, y + 66, 330);
  ctx.textAlign = 'right';
  ctx.font = monoFont(30, 700);
  ctx.fillStyle = timeLeft !== null && timeLeft < 15 ? '#ff6b6f' : INK;
  ctx.fillText(clock(timeLeft ?? seconds), x + w - 20, y + 38);
  // Under the clock: a running streak, or the score to beat.
  const streak =
    afterglow > 0 ? 'AFTERGLOW' : combo > 1 ? `COMBO x${combo}` : '';
  if (afterglow > 0) amberPool(ctx, x + w - 112, y + 66, 230, 50, seconds);
  label(
    ctx,
    streak || `Best ${bestLine(mode, model.save, today)}`,
    x + w - 20,
    y + 76,
    afterglow > 0 ? AMBER : streak ? INK : SOFT,
    29
  );
  ctx.textAlign = 'left';
}

/**
 * Under the glass: what a lit afterglow is worth, or else the one lesson still
 * to learn.
 */
function underGlass(ctx: Ctx, model: HudModel, tall: Tall): void {
  ctx.textAlign = 'center';
  if (model.round.scorer.afterglow > 0) {
    const name = 'AFTERGLOW  ';
    ctx.font = sansFont(34, 800);
    const a = ctx.measureText(name).width;
    const b = ctx.measureText(GLOW_GIVES).width;
    const from = 400 - (a + b) / 2;
    amberPool(ctx, 400, tall.hintY - 12, a + b + 150, 84, model.seconds);
    ctx.textAlign = 'left';
    ctx.fillStyle = AMBER;
    ctx.fillText(name, from, tall.hintY);
    ctx.fillStyle = INK;
    ctx.fillText(GLOW_GIVES, from + a, tall.hintY);
    return;
  }
  const hint = HINTS.find(h => !model.save.learned[h.key]);
  if (hint) label(ctx, hint.touch, 400, tall.hintY, INK, 36);
}

/** A short phone: hold and next stand in the bands beside the glass. */
function drawFlankHud(
  ctx: Ctx,
  tiles: Tiles,
  model: HudModel,
  today: number,
  tall: Tall
): void {
  const { round } = model;
  const { hold, next, lamps } = tall;
  const mood = MOODS[(round.level - 1) % MOODS.length];
  flankInfo(ctx, model, tall, today);

  ctx.textAlign = 'center';
  // As large as the band allows: the long bar is four wide, the rest three.
  const fit = (kind: Kind, most: number): number =>
    Math.min(most, Math.floor((hold.w - 12) / (kind === 'I' ? 4 : 3)));
  const hx = hold.x + hold.w / 2;
  plaque(ctx, hold.x, hold.y, hold.w, hold.h);
  label(ctx, 'HOLD', hx, hold.y + 38, MUTED, 28);
  if (round.held) {
    ctx.globalAlpha = round.holdUsed ? 0.35 : 1;
    tiles.piece(ctx, round.held, hx, hold.y + 104, fit(round.held, 28));
    ctx.globalAlpha = 1;
  }

  // The lamps to the next level climb the band under the hold.
  plaque(ctx, lamps.x, lamps.y, lamps.w, lamps.h, mood.lamp);
  const lit = round.lines % LINES_PER_LEVEL;
  const step = (lamps.h - 40) / (LINES_PER_LEVEL - 1);
  for (let i = 0; i < LINES_PER_LEVEL; i++) {
    ctx.fillStyle = i < lit ? mood.lamp : 'rgba(255, 255, 255, 0.13)';
    ctx.beginPath();
    ctx.arc(hx, lamps.y + lamps.h - 20 - i * step, i < lit ? 10 : 7, 0, 7);
    ctx.fill();
  }

  const nx = next.x + next.w / 2;
  plaque(ctx, next.x, next.y, next.w, next.h);
  label(ctx, 'NEXT', nx, next.y + 38, MUTED, 28);
  const queue = round.queue(5);
  tiles.piece(ctx, queue[0], nx, next.y + 104, fit(queue[0], 28));
  ctx.globalAlpha = 0.85;
  const gap = (next.h - 176) / 4;
  for (let i = 1; i < queue.length; i++) {
    tiles.piece(ctx, queue[i], nx, next.y + 134 + i * gap, fit(queue[i], 21));
  }
  ctx.globalAlpha = 1;

  underGlass(ctx, model, tall);
  ctx.textAlign = 'left';
}

/** The upright cabinet: hold, the numbers and what is next, above the glass. */
export function drawTallHud(
  ctx: Ctx,
  tiles: Tiles,
  model: HudModel,
  today: number,
  tall: Tall
): void {
  if (tall.flank) {
    drawFlankHud(ctx, tiles, model, today, tall);
    return;
  }
  const { round } = model;
  const { hold, next } = tall;
  ctx.textAlign = 'center';

  plaque(ctx, hold.x, hold.y, hold.w, hold.h);
  label(ctx, 'HOLD', hold.x + hold.w / 2, hold.y + 40, MUTED, 32);
  if (round.held) {
    ctx.globalAlpha = round.holdUsed ? 0.35 : 1;
    const size = round.held === 'I' ? 34 : 36;
    tiles.piece(ctx, round.held, hold.x + hold.w / 2, hold.y + 122, size);
    ctx.globalAlpha = 1;
  }

  tallInfo(ctx, model, tall, today);

  ctx.textAlign = 'center';
  const cx = next.x + next.w / 2;
  plaque(ctx, next.x, next.y, next.w, next.h);
  label(ctx, 'NEXT', cx, next.y + 40, MUTED, 32);
  // The piece that comes next is the large one; the two after it stand
  // under it at a size that still shows which they are.
  const queue = round.queue(3);
  tiles.piece(ctx, queue[0], cx, next.y + 97, 42);
  tiles.piece(ctx, queue[1], cx - 52, next.y + 170, 24);
  tiles.piece(ctx, queue[2], cx + 52, next.y + 170, 24);

  // One lesson at a time, under the glass.
  underGlass(ctx, model, tall);
  ctx.textAlign = 'left';
}
