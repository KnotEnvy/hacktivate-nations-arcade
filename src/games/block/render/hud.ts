// Glass plaques in two columns either side of the well. Nothing here ever
// reaches into the playfield.

import {
  displayFont,
  monoFont,
  roundRectPath,
  sansFont,
  withAlpha,
} from '@/games/shared/hud/canvasUi';
import { LINES_PER_LEVEL, MODES, type ModeId } from '../logic/modes';
import type { Round } from '../logic/round';
import type { BlockSave } from '../state/save';
import { INK, LEFT, MOODS, MUTED, PEWTER, RIGHT } from './theme';
import type { Tiles } from './tiles';

type Ctx = CanvasRenderingContext2D;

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
  size = 16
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

function holdPlaque(
  ctx: Ctx,
  tiles: Tiles,
  round: Round,
  touch: boolean
): void {
  const { x, w } = LEFT;
  plaque(ctx, x, 16, w, 118);
  label(ctx, 'HOLD', x + 16, 42);
  ctx.textAlign = 'right';
  label(ctx, touch ? 'swipe up' : 'C', x + w - 16, 42, '#8c86a0', 15);
  ctx.textAlign = 'left';
  if (round.held) {
    ctx.globalAlpha = round.holdUsed ? 0.35 : 1;
    tiles.piece(ctx, round.held, x + w / 2, 90, 26);
    ctx.globalAlpha = 1;
  }
}

function levelPlaque(ctx: Ctx, model: HudModel): void {
  const { x, w } = LEFT;
  const { round, mode } = model;
  const mood = MOODS[(round.level - 1) % MOODS.length];
  plaque(ctx, x, 148, w, 166, mood.lamp);
  label(ctx, MODES[mode].name, x + 16, 176, mood.lamp, 18);
  label(ctx, 'LEVEL', x + 16, 206);
  ctx.font = displayFont(52, 800);
  ctx.fillStyle = INK;
  ctx.fillText(String(round.level), x + 14, 262);
  ctx.textAlign = 'right';
  label(ctx, mood.name, x + w - 16, 206, MUTED, 15);
  ctx.textAlign = 'left';
  // Ten little lamps fill toward the next level.
  const lit = round.lines % LINES_PER_LEVEL;
  for (let i = 0; i < LINES_PER_LEVEL; i++) {
    const cx = x + 22 + i * 18;
    ctx.fillStyle = i < lit ? mood.lamp : 'rgba(255, 255, 255, 0.13)';
    ctx.beginPath();
    ctx.arc(cx, 290, i < lit ? 6 : 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function statsPlaque(ctx: Ctx, model: HudModel): void {
  const { x, w } = LEFT;
  const { round, mode, seconds, timeLeft } = model;
  plaque(ctx, x, 328, w, 112);
  const goal = MODES[mode].lineGoal;
  label(ctx, goal ? 'ROWS LEFT' : 'ROWS', x + 16, 356);
  ctx.textAlign = 'right';
  ctx.font = displayFont(28, 700);
  ctx.fillStyle = INK;
  ctx.fillText(
    String(goal ? Math.max(0, goal - round.lines) : round.lines),
    x + w - 16,
    364
  );
  ctx.textAlign = 'left';
  label(ctx, timeLeft === null ? 'TIME' : 'LEFT', x + 16, 414);
  ctx.textAlign = 'right';
  const urgent = timeLeft !== null && timeLeft < 15;
  ctx.font = monoFont(26, 700);
  ctx.fillStyle = urgent ? '#ff6b6f' : INK;
  ctx.fillText(clock(timeLeft ?? seconds), x + w - 16, 420);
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
  ctx.font = sansFont(15, 600);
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
  plaque(ctx, x, 478, w, 106, hot ? '#ffd1a1' : PEWTER);
  label(ctx, 'COMBO', x + 16, 512);
  ctx.textAlign = 'right';
  ctx.font = displayFont(24, 800);
  ctx.fillStyle = combo > 1 ? INK : '#6f6a80';
  ctx.fillText(combo > 1 ? `x${combo}` : '-', x + w - 16, 516);
  ctx.textAlign = 'left';
  label(ctx, 'AFTERGLOW', x + 16, 558, hot ? '#ffd1a1' : MUTED);
  // A lamp that stays lit while four-row and twist clears keep coming.
  const cx = x + w - 30;
  ctx.fillStyle = hot
    ? 'rgba(255, 209, 161, 0.25)'
    : 'rgba(255, 255, 255, 0.07)';
  ctx.beginPath();
  ctx.arc(cx, 552, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = hot ? '#ffd1a1' : '#4a4658';
  ctx.beginPath();
  ctx.arc(cx, 552, 7, 0, Math.PI * 2);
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
function hints(ctx: Ctx, model: HudModel): void {
  const { x, w } = LEFT;
  const left = HINTS.filter(h => !model.save.learned[h.key]);
  if (!left.length) return;
  const h = 16 + left.length * 28;
  const y = 584 - h;
  plaque(ctx, x, y, w, h);
  left.forEach((hint, i) => {
    label(
      ctx,
      model.touch ? hint.touch : hint.keys,
      x + 16,
      y + 30 + i * 28,
      INK,
      17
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
  holdPlaque(ctx, tiles, model.round, model.touch);
  levelPlaque(ctx, model);
  statsPlaque(ctx, model);
  hints(ctx, model);
  scorePlaque(ctx, model, today);
  nextPlaque(ctx, tiles, model.round);
  streakPlaque(ctx, model);
}
