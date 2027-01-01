// The upright soap works, for a phone held in one hand: the signs stack above a
// tank drawn as wide as the screen, and the swap dish moves to the far corner.
// The tank keeps its own coordinates, so shots fly exactly as they do sideways.

import { idleTime } from '@/games/shared/fx/comfort';
import { roundRectPath } from '@/games/shared/hud/canvasUi';
import { isColor } from '../core/board';
import { LAUNCH_Y, WALL_L, WALL_R } from '../core/geometry';
import {
  CHARGE_NEEDED,
  COMBO_TIME,
  comboMultiplier,
  FEVER_MULTIPLIERS,
  FEVER_NAMES,
  FEVER_STEPS,
  type BubbleRun,
} from '../core/run';
import { LEVELS } from '../content/levels';
import {
  BRASS_LO,
  CORAL,
  disc,
  MUTED,
  NAVY,
  plaque,
  starShape,
  text,
  type Ctx,
} from './kit';
import { meter } from './hud';
import { drawFeverGauge } from './party';

const SCALE = 1.6;
const MARGIN = (800 - (WALL_R - WALL_L) * SCALE) / 2;
/** Canvas height the signs take, above the tank. */
const SIGNS = 198;
const DISH_R = 70;

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Tall {
  height: number;
  /** Draws the tank's coordinates onto the tall canvas. */
  scale: number;
  dx: number;
  dy: number;
  /** The swap dish, in tank coordinates. */
  dish: { x: number; y: number; r: number };
  name: Box;
  score: Box;
  free: Box;
  combo: Box;
  press: Box;
  power: Box;
  /** The fever pipe above the tank, on screens tall enough to hold one. */
  gauge: Box | null;
}

export function tallLayout(height: number): Tall {
  const spare = height - 1200;
  const dx = MARGIN - WALL_L * SCALE;
  // Some of the extra height goes above the tank, the rest under the wand.
  const dy = SIGNS + Math.round(spare * 0.3);
  const dishY = dy + LAUNCH_Y * SCALE + 10 + Math.round(spare * 0.15);
  const dishX = 100;
  // The clear wall between the signs and the tank's frame.
  const band = dy - 6 - (SIGNS + 2);
  const gaugeH = Math.min(108, band);
  const gauge =
    band >= 72
      ? {
          x: 8,
          y: SIGNS + 2 + Math.round((band - gaugeH) / 2),
          w: 784,
          h: gaugeH,
        }
      : null;
  return {
    height,
    scale: SCALE,
    dx,
    dy,
    dish: {
      x: (dishX - dx) / SCALE,
      y: (dishY - dy) / SCALE,
      r: DISH_R / SCALE,
    },
    name: { x: 8, y: 8, w: 244, h: 90 },
    score: { x: 260, y: 8, w: 236, h: 90 },
    free: { x: 8, y: 104, w: 244, h: 90 },
    combo: { x: 260, y: 104, w: 236, h: 90 },
    press: { x: 504, y: 8, w: 288, h: 186 },
    // With the fever shown above, the corner card is the special alone.
    power: gauge
      ? { x: 596, y: dishY - 56, w: 196, h: 112 }
      : { x: 596, y: dishY - 80, w: 196, h: 160 },
    gauge,
  };
}

/** A canvas point in tank coordinates. */
export const toTank = (
  tall: Tall | null,
  p: { x: number; y: number }
): { x: number; y: number } =>
  tall
    ? { x: (p.x - tall.dx) / tall.scale, y: (p.y - tall.dy) / tall.scale }
    : p;

/** The tank map keeps its own shape, drawn larger and centred. */
export const MAP_SCALE = 1.5;
export const mapOffset = (tall: Tall) => ({
  x: 400 - 400 * MAP_SCALE,
  y: (tall.height - 600 * MAP_SCALE) / 2,
});
export const toMap = (
  tall: Tall | null,
  p: { x: number; y: number }
): { x: number; y: number } => {
  if (!tall) return p;
  const o = mapOffset(tall);
  return { x: (p.x - o.x) / MAP_SCALE, y: (p.y - o.y) / MAP_SCALE };
};

const label = (
  ctx: Ctx,
  value: string,
  x: number,
  y: number,
  color = MUTED,
  align: CanvasTextAlign = 'center',
  size = 28
) => text(ctx, value, x, y, { size, color, align });

const figure = (
  ctx: Ctx,
  value: string,
  x: number,
  y: number,
  size: number,
  color = NAVY,
  align: CanvasTextAlign = 'center'
) =>
  text(ctx, value, x, y, {
    size,
    color,
    align,
    display: true,
    weight: 800,
  });

const card = (ctx: Ctx, b: Box) => plaque(ctx, b.x, b.y, b.w, b.h);

export function drawTallHud(
  ctx: Ctx,
  run: BubbleRun,
  tall: Tall,
  shownScore: number,
  time: number,
  slipped: boolean
): void {
  const { name, score, free, combo } = tall;
  let mid = name.x + name.w / 2;
  card(ctx, name);
  label(
    ctx,
    run.levelIndex < LEVELS.length ? `TANK ${run.levelIndex + 1}` : 'ENDLESS',
    mid,
    name.y + 36
  );
  text(ctx, run.level.name, mid, name.y + 74, {
    size: 28,
    align: 'center',
    max: name.w - 16,
  });

  card(ctx, score);
  mid = score.x + score.w / 2;
  label(ctx, 'SCORE', mid, score.y + 36);
  figure(ctx, String(shownScore), mid, score.y + 78, 40);

  card(ctx, free);
  label(ctx, 'TO FREE', free.x + 18, free.y + 40, MUTED, 'left');
  figure(
    ctx,
    String(run.board.colored),
    free.x + free.w - 18,
    free.y + 42,
    38,
    NAVY,
    'right'
  );
  const stars =
    run.levelShots < run.par[0] ? 3 : run.levelShots < run.par[1] ? 2 : 1;
  for (let i = 0; i < 3; i++) {
    starShape(ctx, free.x + 32 + i * 34, free.y + 66, 16, i < stars);
  }
  // Shots used, of those that still earn this many stars.
  label(
    ctx,
    stars > 1
      ? `${run.levelShots} of ${run.par[3 - stars]}`
      : `${run.levelShots} shots`,
    free.x + free.w - 14,
    free.y + 77,
    MUTED,
    'right'
  );

  card(ctx, combo);
  const lost = slipped ? '#b3174a' : MUTED;
  label(
    ctx,
    slipped ? 'HALVED' : 'COMBO',
    combo.x + 18,
    combo.y + 40,
    lost,
    'left'
  );
  figure(
    ctx,
    run.combo > 0 ? `${run.combo}` : '-',
    combo.x + combo.w - 18,
    combo.y + 42,
    38,
    slipped ? '#b3174a' : run.combo >= 5 ? '#c2410c' : NAVY,
    'right'
  );
  label(
    ctx,
    `score ×${comboMultiplier(run.combo)}`,
    combo.x + combo.w / 2,
    combo.y + 74
  );
  if (run.combo > 0) {
    ctx.fillStyle = '#c2410c';
    const w = (combo.w - 36) * Math.max(0, run.comboLeft / COMBO_TIME);
    ctx.fillRect(combo.x + (combo.w - w) / 2, combo.y + 80, w, 5);
  }

  drawPress(ctx, run, tall.press, time);
  if (tall.gauge) {
    drawFeverGauge(ctx, run, tall.gauge);
    card(ctx, tall.power);
    drawSpecial(ctx, run, tall.power, tall.power.y + 44);
  } else drawPower(ctx, run, tall.power);
}

/** Misses left, and the seconds of waiting that would cost one of them. */
function drawPress(ctx: Ctx, run: BubbleRun, b: Box, time: number): void {
  const mid = b.x + b.w / 2;
  const left = run.level.patience - run.pressure;
  const urgent = left <= 1 && !run.frozen;
  const color = run.frozen ? '#1178b8' : urgent ? '#d6293f' : NAVY;
  card(ctx, b);
  label(ctx, run.frozen ? 'FROZEN' : 'PRESS IN', mid, b.y + 36);
  figure(
    ctx,
    String(run.frozen || left),
    mid - 14,
    b.y + 90,
    58,
    color,
    'right'
  );
  label(
    ctx,
    run.frozen ? 'shots' : left === 1 ? 'miss' : 'misses',
    mid - 2,
    b.y + 86,
    urgent ? '#d6293f' : MUTED,
    'left',
    30
  );
  if (run.frozen) {
    label(ctx, 'press held', mid, b.y + 132, '#1178b8');
    return;
  }
  const wait = Math.ceil(run.idleLeft);
  label(
    ctx,
    `or wait ${wait}s`,
    mid,
    b.y + 128,
    wait <= 5 ? '#d6293f' : NAVY,
    'center',
    30
  );
  const { creep } = run.level;
  if (creep) {
    const shots = creep - (run.levelShots % creep);
    label(
      ctx,
      `or ${shots} ${shots === 1 ? 'shot' : 'shots'}`,
      mid,
      b.y + 168,
      shots === 1 ? '#d6293f' : NAVY
    );
    return;
  }
  const n = run.level.patience;
  const step = (b.w - 40) / n;
  for (let i = 0; i < n; i++) {
    const used = i < run.pressure;
    const shake = urgent && used ? Math.sin(idleTime(time) * 30) * 2 : 0;
    disc(
      ctx,
      b.x + 20 + step * (i + 0.5) + shake,
      b.y + 158,
      Math.min(12, step / 2 - 3),
      used ? CORAL : 'rgba(27, 35, 80, 0.18)'
    );
  }
}

/** Fever and the charge towards the next special bubble. */
function drawPower(ctx: Ctx, run: BubbleRun, b: Box): void {
  const mid = b.x + b.w / 2;
  const fever = run.feverLevel;
  card(ctx, b);
  label(
    ctx,
    `${fever ? FEVER_NAMES[fever] : 'FEVER'} ×${FEVER_MULTIPLIERS[fever]}`,
    mid,
    b.y + 40,
    fever ? '#c2410c' : MUTED
  );
  const next = FEVER_STEPS[fever + 1];
  meter(
    ctx,
    b.x + 20,
    b.y + 54,
    b.w - 40,
    next ? (run.meter - FEVER_STEPS[fever]) / (next - FEVER_STEPS[fever]) : 1,
    '#ff8f2b'
  );
  drawSpecial(ctx, run, b, b.y + 110);
}

/** The charge towards the next special bubble, its name on `y`. */
function drawSpecial(ctx: Ctx, run: BubbleRun, b: Box, y: number): void {
  const ready = run.charge >= CHARGE_NEEDED || !isColor(run.next);
  label(ctx, ready ? 'SPECIAL!' : 'SPECIAL', b.x + b.w / 2, y);
  meter(
    ctx,
    b.x + 20,
    y + 16,
    b.w - 40,
    ready ? 1 : run.charge / CHARGE_NEEDED,
    '#a764ff'
  );
}

/**
 * The end-of-run slip. The shell shrinks the picture to fit its results below,
 * so the lettering is large.
 */
export function drawTallReport(
  ctx: Ctx,
  run: BubbleRun,
  best: number,
  newBest: boolean
): void {
  plaque(ctx, 12, 30, 776, 640);
  text(ctx, run.phase === 'over' ? 'THE PRESS WON' : 'TAPS OFF', 400, 112, {
    size: 56,
    align: 'center',
    display: true,
    weight: 900,
    color: run.phase === 'over' ? '#b3174a' : NAVY,
  });
  figure(ctx, String(run.score), 400, 226, 100);
  label(
    ctx,
    newBest ? 'NEW BEST' : `best ${best}`,
    400,
    284,
    newBest ? '#b35300' : MUTED,
    'center',
    42
  );
  const s = run.stats;
  const cells: Array<[string, string]> = [
    ['FREED', String(s.popped)],
    ['DROPPED', String(s.dropped)],
    ['CHAIN', `×${s.maxChain}`],
    ['AIM', `${s.shots ? Math.round((s.hits / s.shots) * 100) : 0}%`],
  ];
  cells.forEach(([title, value], i) => {
    const x = 210 + (i % 2) * 380;
    const y = 352 + Math.floor(i / 2) * 104;
    label(ctx, title, x, y, MUTED, 'center', 42);
    figure(ctx, value, x, y + 54, 52);
  });
  ctx.strokeStyle = BRASS_LO;
  ctx.lineWidth = 2;
  roundRectPath(ctx, 60, 530, 680, 2, 1);
  ctx.stroke();
  const tank =
    run.levelIndex < LEVELS.length
      ? `tank ${run.levelIndex + 1}`
      : 'open water';
  // "tanks" is left out past the last one, where the line would not fit.
  const cleared =
    run.levelIndex < LEVELS.length
      ? `${s.clears} ${s.clears === 1 ? 'tank' : 'tanks'}`
      : `${s.clears}`;
  label(
    ctx,
    `${cleared} cleared · stopped in ${tank}`,
    400,
    586,
    NAVY,
    'center',
    42
  );
  label(
    ctx,
    `Next: ${run.board.colored} left in ${run.level.name}`,
    400,
    640,
    '#1557b8',
    'center',
    42
  );
}
