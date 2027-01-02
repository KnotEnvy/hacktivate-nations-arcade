// ===== src/games/snake/systems/Playfield.ts =====
//
// Paints everything inside the terrarium bed for one frame: the apple,
// coins, power-up tokens, pickups still on their way into the mouth, the
// shed skin of a lost life, the snake, and the state's own marks (the
// respawn countdown and turn hints, the hit flash, the red of a death).
// It reads a view of the game and never changes it.

import {
  idleTime,
  mark,
  MARK_COLORS,
  screenFlash,
} from '@/games/shared/fx/comfort';
import { UI, roundRectPath, withAlpha } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import {
  BOARD_H,
  BOARD_RADIUS,
  BOARD_W,
  BOARD_X,
  BOARD_Y,
  CELL,
  COLS,
  MAGNET_RANGE,
  DEATH_POP_TIME,
  HIT_STOP,
  PAL,
  RESPAWN_WAIT,
  ROWS,
} from '../constants';
import { COIN_R, drawCoin, type Coin } from '../entities/Coin';
import { APPLE_R, drawApple, type Food } from '../entities/Food';
import { drawPowerUpIcon } from '../entities/icons';
import { POWERUP_CONFIGS, type PowerUp } from '../entities/PowerUp';
import { boardVignette, tintBoard } from './BoardRenderer';
import { standUp } from './Layout';
import type { Cell } from './Respawn';
import { drawShed, drawSnake, headPixel } from './SnakeRenderer';
import { DIRS, DIR_VEC, Dir, OPPOSITE } from './TurnQueue';

export interface MorselView {
  kind: 'apple' | 'coin' | 'powerup';
  x: number;
  y: number;
  fromX: number;
  fromY: number;
  type: PowerUp['type'] | null;
  left: number;
  total: number;
}

export interface PlayfieldView {
  state: string;
  stateTime: number;
  time: number;
  snake: readonly Cell[];
  prevTail: Cell;
  t: number;
  bulges: readonly number[];
  heading: Dir;
  /** Turns pressed but not yet taken, in order. */
  queued: readonly Dir[];
  food: Food;
  coins: readonly Coin[];
  powerUps: readonly PowerUp[];
  morsels: readonly MorselView[];
  hunger: number;
  flash: boolean;
  /** Just hatched and unharmable, where a blink is not wanted. */
  shielded?: boolean;
  rainbow: number;
  squash: number;
  hatch: number;
  popped: number;
  hitCell: Cell | null;
  shed: readonly Cell[];
  shedAge: number;
  boardFlash: number;
  /** Power-ups in effect, for their in-board tells. */
  powers: readonly PowerUp['type'][];
  /** The run is over: draw the body as a shed skin under a dim. */
  ended: boolean;
  /** Drawn on the upright board, a quarter turn round. */
  turned?: boolean;
}

export function drawPlayfield(
  ctx: CanvasRenderingContext2D,
  v: PlayfieldView
): void {
  // High contrast: the moss, clover and pebbles sink back under everything
  // that matters.
  if (getPlayerSettings().highContrast) tintBoard(ctx, '#020d0e', 0.34);
  tintBoard(ctx, PAL.tide, screenFlash(v.boardFlash) * 0.16);
  if (!v.ended) drawModeTells(ctx, v);
  if (!v.ended && !v.powers.includes('wrap')) drawDeadlyWalls(ctx);
  if (!v.ended) drawWallHint(ctx, v);

  const time = v.time;
  const turned = v.turned === true;
  v.food.render(ctx, BOARD_X, BOARD_Y, time, v.hunger, turned);
  for (const c of v.coins) c.render(ctx, BOARD_X, BOARD_Y, time, turned);
  for (const p of v.powerUps) p.render(ctx, BOARD_X, BOARD_Y, time, turned);
  for (const m of v.morsels) drawMorsel(ctx, m, time, turned);

  if (v.ended) {
    drawShed(ctx, v.snake, 1);
    tintBoard(ctx, UI.bad, 0.08);
    tintBoard(ctx, '#020d0e', 0.55);
    return;
  }

  const shedAlpha = 1 - v.shedAge / 0.8;
  if (shedAlpha > 0) drawShed(ctx, v.shed, shedAlpha);

  const moving = v.state === 'playing';
  const head = headPixel(v.snake, v.prevTail, v.t);
  const foodPx = {
    x: BOARD_X + (v.food.x + 0.5) * CELL,
    y: BOARD_Y + (v.food.y + 0.5) * CELL,
  };
  const hitK = v.state === 'hit' ? v.stateTime / HIT_STOP : 1;
  // With flashes off the struck cell stays lit instead of strobing.
  const flashOn =
    v.state === 'hit' &&
    (!getPlayerSettings().flashes || Math.floor(v.stateTime * 14) % 2 === 0);
  if (flashOn && v.hitCell) drawHitCell(ctx, v.hitCell);
  drawSnake(ctx, {
    cells: v.snake,
    prevTail: v.prevTail,
    t: v.t,
    bulges: v.bulges,
    time,
    flash: v.flash,
    rainbow: v.rainbow,
    squash: v.squash,
    hatch: v.state === 'respawn' || moving ? 0.35 + 0.65 * easeOut(v.hatch) : 1,
    nose: v.state === 'hit' ? Math.sin(Math.min(1, hitK * 1.6) * Math.PI) : 0,
    popped: v.popped,
    ghost: v.powers.includes('ghost'),
    stripe: v.powers.includes('double')
      ? POWERUP_CONFIGS.double.color
      : undefined,
    lookAt: v.hunger > 0 && v.food.isPlaced() ? foodPx : null,
    tongue:
      v.state === 'hit' || v.state === 'dying' ? 0 : tongue(idleTime(time)),
    mouth: moving ? gape(v, head, foodPx) : 0,
    turned,
  });
  if (v.shielded) drawShield(ctx, head);
  mark(ctx, 'player', head.x, head.y, CELL * 0.68);

  if (moving) drawQueuedTurns(ctx, v.snake[0], v.queued);
  if (v.state === 'respawn') drawRespawnHints(ctx, head, v);
  if (v.state === 'hit' && v.hitCell) {
    drawHitRing(ctx, v.hitCell, v.stateTime, flashOn);
  }
  // With flashes off the ring and the lit cell say it; the bed stays as it is.
  if (v.state === 'hit') {
    boardVignette(ctx, UI.bad, screenFlash(1 - hitK * 0.7));
  }
  if (v.state === 'dying') {
    const k = screenFlash(Math.min(1, v.stateTime / DEATH_POP_TIME));
    tintBoard(ctx, UI.bad, 0.22 * k);
    boardVignette(ctx, UI.bad, 0.6 * k);
    if (!getPlayerSettings().flashes && v.hitCell) {
      drawHitCell(ctx, v.hitCell);
      drawHitRing(ctx, v.hitCell, v.stateTime, true);
    }
  }
}

/** High contrast: the glass edge is a wall unless WRAP has opened it. */
function drawDeadlyWalls(ctx: CanvasRenderingContext2D): void {
  if (!getPlayerSettings().highContrast) return;
  ctx.save();
  ctx.strokeStyle = MARK_COLORS.danger;
  ctx.lineWidth = 4;
  roundRectPath(ctx, BOARD_X, BOARD_Y, BOARD_W, BOARD_H, BOARD_RADIUS);
  ctx.stroke();
  ctx.restore();
}

/**
 * A hint, never a rule: the stretch of wall the head is about to meet warms
 * when it is one or two steps from crashing into it. A turn already pressed
 * counts, so steering away puts it out at once. With flashes off it is a
 * plain steady line instead of a light that comes and goes.
 */
function drawWallHint(ctx: CanvasRenderingContext2D, v: PlayfieldView): void {
  if (v.state !== 'playing' || v.powers.includes('wrap')) return;
  const head = v.snake[0];
  if (!head) return;
  const dir = v.queued[0] ?? v.heading;
  const vec = DIR_VEC[dir];
  // Steps left, counting the one that would crash.
  const steps =
    vec.x > 0
      ? COLS - head.x
      : vec.x < 0
        ? head.x + 1
        : vec.y > 0
          ? ROWS - head.y
          : head.y + 1;
  if (steps > 2) return;
  // Where on the wall, and which way the wall runs.
  const along = vec.x !== 0;
  const wx =
    vec.x > 0
      ? BOARD_X + BOARD_W
      : vec.x < 0
        ? BOARD_X
        : BOARD_X + (head.x + 0.5) * CELL;
  const wy =
    vec.y > 0
      ? BOARD_Y + BOARD_H
      : vec.y < 0
        ? BOARD_Y
        : BOARD_Y + (head.y + 0.5) * CELL;
  const reach = CELL * 3;
  // Only the part that lies on the bed is painted, so nothing needs a clip.
  const x0 = Math.max(BOARD_X, wx - reach);
  const x1 = Math.min(BOARD_X + BOARD_W, wx + reach);
  const y0 = Math.max(BOARD_Y, wy - reach);
  const y1 = Math.min(BOARD_Y + BOARD_H, wy + reach);
  if (!getPlayerSettings().flashes) {
    const half = CELL * 1.5;
    ctx.fillStyle = withAlpha(UI.bad, 0.7);
    if (along) {
      const top = Math.max(y0, wy - half);
      const foot = Math.min(y1, wy + half);
      ctx.fillRect(vec.x > 0 ? wx - 4 : wx, top, 4, foot - top);
    } else {
      const left = Math.max(x0, wx - half);
      const right = Math.min(x1, wx + half);
      ctx.fillRect(left, vec.y > 0 ? wy - 4 : wy, right - left, 4);
    }
    return;
  }
  // It warms as the head closes: a third lit two steps out, full at one.
  const near = Math.max(0, Math.min(1, (3 - steps + v.t) / 3));
  // A round light, squashed flat against the wall.
  const sx = along ? 0.5 : 1;
  const sy = along ? 1 : 0.5;
  ctx.save();
  ctx.translate(wx, wy);
  ctx.scale(sx, sy);
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, reach);
  glow.addColorStop(0, withAlpha(UI.bad, 0.78 * near));
  glow.addColorStop(0.5, withAlpha(UI.bad, 0.3 * near));
  glow.addColorStop(1, withAlpha(UI.bad, 0));
  ctx.fillStyle = glow;
  ctx.fillRect((x0 - wx) / sx, (y0 - wy) / sy, (x1 - x0) / sx, (y1 - y0) / sy);
  ctx.restore();
}

/** A steady dashed ring round a hatchling that cannot be hurt yet. */
function drawShield(
  ctx: CanvasRenderingContext2D,
  head: { x: number; y: number }
): void {
  ctx.save();
  ctx.setLineDash([6, 5]);
  ctx.strokeStyle = PAL.bone;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(head.x, head.y, CELL * 0.95, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/**
 * What an active power-up looks like on the board, so the player does not
 * have to read the pods: SLOW frosts the bed, WRAP lights the glass edges
 * violet (they are open), MAGNET rings the head with its reach. GHOST and
 * DOUBLE show on the snake itself.
 */
function drawModeTells(ctx: CanvasRenderingContext2D, v: PlayfieldView): void {
  const time = idleTime(v.time);
  const pulse = 0.5 + 0.5 * Math.sin(time * 4);
  if (v.powers.includes('slow')) {
    tintBoard(ctx, POWERUP_CONFIGS.slow.color, 0.05 + pulse * 0.02);
  }
  if (v.powers.includes('wrap')) {
    const c = POWERUP_CONFIGS.wrap.color;
    ctx.save();
    for (const [w, a] of [
      [12, 0.1],
      [4, 0.35 + pulse * 0.25],
    ] as const) {
      ctx.strokeStyle = withAlpha(c, a);
      ctx.lineWidth = w;
      roundRectPath(ctx, BOARD_X, BOARD_Y, BOARD_W, BOARD_H, BOARD_RADIUS);
      ctx.stroke();
    }
    ctx.restore();
  }
  if (v.powers.includes('magnet') && v.snake.length > 0) {
    const head = headPixel(v.snake, v.prevTail, v.t);
    const c = POWERUP_CONFIGS.magnet.color;
    ctx.save();
    ctx.lineWidth = 1.5;
    for (let k = 0; k < 2; k++) {
      const phase = (time * 0.7 + k * 0.5) % 1;
      ctx.strokeStyle = withAlpha(c, 0.3 * (1 - phase));
      ctx.beginPath();
      ctx.arc(
        head.x,
        head.y,
        CELL * MAGNET_RANGE * (1 - phase * 0.7),
        0,
        Math.PI * 2
      );
      ctx.stroke();
    }
    ctx.restore();
  }
}

/**
 * How wide the jaws are: they open as the apple comes within two squares
 * dead ahead, and stay open on a bite until the mouth has closed over it.
 */
function gape(
  v: PlayfieldView,
  head: { x: number; y: number },
  food: { x: number; y: number }
): number {
  if (v.morsels.some(m => m.kind === 'apple')) return 1;
  if (!v.food.isPlaced()) return 0;
  const dir = DIR_VEC[v.heading];
  const dx = food.x - head.x;
  const dy = food.y - head.y;
  const ahead = dx * dir.x + dy * dir.y;
  const aside = Math.abs(dx * dir.y - dy * dir.x);
  if (ahead <= 0 || aside > CELL * 0.5) return 0;
  return Math.max(0, Math.min(1, (CELL * 2.4 - ahead) / (CELL * 1.2)));
}

/** Two quick flicks every few seconds. */
function tongue(time: number): number {
  const period = 2.7;
  const phase = time % period;
  if (phase > 0.4) return 0;
  const s = Math.sin((phase / 0.4) * Math.PI * 2);
  return s * s;
}

function easeOut(k: number): number {
  const c = Math.max(0, Math.min(1, k));
  return 1 - Math.pow(1 - c, 3);
}

/** A pickup the rules took but the head has not reached: it shrinks in. */
function drawMorsel(
  ctx: CanvasRenderingContext2D,
  m: MorselView,
  time: number,
  turned: boolean
): void {
  const k = Math.max(0, Math.min(1, 1 - m.left / m.total));
  const slide = 1 - Math.pow(1 - k, 2);
  const gx = m.fromX + (m.x - m.fromX) * slide;
  const gy = m.fromY + (m.y - m.fromY) * slide;
  const cx = BOARD_X + (gx + 0.5) * CELL;
  const cy = BOARD_Y + (gy + 0.5) * CELL;
  const shrink = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
  if (shrink <= 0.02) return;
  ctx.save();
  if (turned) standUp(ctx, cx, cy);
  if (m.kind === 'apple') {
    drawApple(ctx, cx, cy, APPLE_R * shrink);
  } else if (m.kind === 'coin') {
    drawCoin(ctx, cx, cy, COIN_R * shrink, idleTime(time) * 4);
  } else if (m.type) {
    const color = POWERUP_CONFIGS[m.type].color;
    drawPowerUpIcon(ctx, m.type, cx, cy, (CELL / 2 - 3) * shrink, color);
  }
  ctx.restore();
}

/**
 * A chevron in each cell the queued turns will lead to, so a quick corner can
 * be seen to have registered. The next to happen is the brightest.
 */
export function drawQueuedTurns(
  ctx: CanvasRenderingContext2D,
  from: Cell,
  queued: readonly Dir[]
): void {
  let x = from.x;
  let y = from.y;
  queued.forEach((dir, i) => {
    const v = DIR_VEC[dir];
    x += v.x;
    y += v.y;
    ctx.save();
    ctx.translate(BOARD_X + (x + 0.5) * CELL, BOARD_Y + (y + 0.5) * CELL);
    ctx.rotate(Math.atan2(v.y, v.x));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, -7);
    ctx.lineTo(4, 0);
    ctx.lineTo(-4, 7);
    ctx.strokeStyle = withAlpha(PAL.case, 0.8);
    ctx.lineWidth = 6;
    ctx.stroke();
    ctx.strokeStyle = withAlpha(PAL.bone, i === 0 ? 0.95 : 0.6);
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.restore();
  });
}

/** The wait after hatching: a draining ring and the three ways out. */
function drawRespawnHints(
  ctx: CanvasRenderingContext2D,
  head: { x: number; y: number },
  v: PlayfieldView
): void {
  const left = Math.max(0, 1 - v.stateTime / RESPAWN_WAIT);
  ctx.save();
  ctx.strokeStyle = withAlpha(PAL.sprout, 0.85);
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(
    head.x,
    head.y,
    CELL * 0.95,
    -Math.PI / 2,
    -Math.PI / 2 + Math.PI * 2 * left
  );
  ctx.stroke();

  const beat = Math.sin(idleTime(v.time) * 7);
  const pulse = getPlayerSettings().reducedMotion ? 0.85 : 0.45 + 0.4 * beat;
  ctx.strokeStyle = withAlpha(PAL.bone, pulse);
  ctx.lineWidth = 2.2;
  for (const d of DIRS) {
    if (d === OPPOSITE[v.heading]) continue;
    const dv = DIR_VEC[d];
    const reach = CELL * (1.45 + 0.12 * beat);
    const px = head.x + dv.x * reach;
    const py = head.y + dv.y * reach;
    const a = Math.atan2(dv.y, dv.x);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(a);
    ctx.beginPath();
    ctx.moveTo(-3, -5);
    ctx.lineTo(3, 0);
    ctx.lineTo(-3, 5);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/** The cell the snake ran into, lit under the snake on flash frames. */
function drawHitCell(ctx: CanvasRenderingContext2D, cell: Cell): void {
  ctx.save();
  ctx.fillStyle = withAlpha(UI.bad, 0.35);
  ctx.fillRect(BOARD_X + cell.x * CELL, BOARD_Y + cell.y * CELL, CELL, CELL);
  ctx.restore();
}

/** A ring spreading from the collision, flashing with the cell. */
function drawHitRing(
  ctx: CanvasRenderingContext2D,
  cell: Cell,
  stateTime: number,
  on: boolean
): void {
  const cx = BOARD_X + (cell.x + 0.5) * CELL;
  const cy = BOARD_Y + (cell.y + 0.5) * CELL;
  ctx.save();
  ctx.strokeStyle = withAlpha(UI.bad, on ? 0.95 : 0.4);
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  const spread = getPlayerSettings().reducedMotion ? 0.2 : stateTime;
  ctx.arc(cx, cy, CELL * (0.7 + spread * 0.6), 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}
