// The side plaques, the tank map and the end-of-run slip.

import { idleTime } from '@/games/shared/fx/comfort';
import { roundRectPath } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { LEVELS } from '../content/levels';
import { isColor } from '../core/board';
import {
  CHARGE_NEEDED,
  COMBO_TIME,
  comboMultiplier,
  FEVER_MULTIPLIERS,
  FEVER_NAMES,
  FEVER_STEPS,
  type BubbleRun,
} from '../core/run';
import type { BubbleSave } from '../state/progress';
import {
  AQUA,
  BRASS,
  BRASS_LO,
  CORAL,
  disc,
  MUTED,
  NAVY,
  plaque,
  PORCELAIN,
  starShape,
  text,
  type Ctx,
} from './kit';

// Side text is at least 20px: an upright phone shows the canvas at half size.
const LEFT = { x: 4, w: 142 };
const RIGHT = { x: 654, w: 142 };

export function meter(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  k: number,
  color: string
): void {
  ctx.fillStyle = 'rgba(27, 35, 80, 0.15)';
  roundRectPath(ctx, x, y, w, 12, 6);
  ctx.fill();
  if (k <= 0.02) return;
  ctx.fillStyle = color;
  roundRectPath(ctx, x, y, Math.max(12, w * Math.min(1, k)), 12, 6);
  ctx.fill();
}

const heading = (
  ctx: Ctx,
  value: string,
  x: number,
  y: number,
  color = MUTED
) => text(ctx, value, x, y, { size: 20, color, align: 'center' });

const figure = (
  ctx: Ctx,
  value: string,
  x: number,
  y: number,
  size = 28,
  color = NAVY
) =>
  text(ctx, value, x, y, {
    size,
    color,
    align: 'center',
    display: true,
    weight: 800,
  });

export function drawHud(
  ctx: Ctx,
  run: BubbleRun,
  shownScore: number,
  time: number,
  /** Seconds since a miss last cost combo. */
  slipAge: number
): void {
  const l = LEFT.x + LEFT.w / 2;
  plaque(ctx, LEFT.x, 8, LEFT.w, 100);
  heading(
    ctx,
    run.levelIndex < LEVELS.length ? `TANK ${run.levelIndex + 1}` : 'ENDLESS',
    l,
    36
  );
  wrapCentered(ctx, run.level.name, l, 62, LEFT.w - 12, 20);

  plaque(ctx, LEFT.x, 116, LEFT.w, 78);
  heading(ctx, 'SCORE', l, 143);
  figure(ctx, String(shownScore), l, 178, shownScore > 99999 ? 22 : 27);

  plaque(ctx, LEFT.x, 202, LEFT.w, 100);
  heading(ctx, 'TO FREE', l, 229);
  figure(ctx, String(run.board.colored), l, 266, 34);
  meter(
    ctx,
    LEFT.x + 16,
    279,
    LEFT.w - 32,
    1 - run.board.colored / Math.max(1, run.startColored),
    '#27c872'
  );

  // Stars still on offer for this tank.
  plaque(ctx, LEFT.x, 310, LEFT.w, 108);
  const stars =
    run.levelShots < run.par[0] ? 3 : run.levelShots < run.par[1] ? 2 : 1;
  for (let i = 0; i < 3; i++) {
    starShape(ctx, l - 36 + i * 36, 338, 16, i < stars);
  }
  figure(ctx, String(run.levelShots), l, 380, 24);
  text(
    ctx,
    stars > 1 ? `${stars} stars by ${run.par[3 - stars]}` : 'shots used',
    l,
    408,
    { size: 20, color: MUTED, align: 'center' }
  );

  drawCeiling(ctx, run, time);
  drawCombo(ctx, run, slipAge);

  const r = RIGHT.x + RIGHT.w / 2;
  drawFever(ctx, run);

  plaque(ctx, RIGHT.x, 346, RIGHT.w, 80);
  const ready = run.charge >= CHARGE_NEEDED || !isColor(run.next);
  heading(ctx, ready ? 'SPECIAL!' : 'SPECIAL', r, 376);
  meter(
    ctx,
    RIGHT.x + 16,
    392,
    RIGHT.w - 32,
    ready ? 1 : run.charge / CHARGE_NEEDED,
    '#a764ff'
  );
}

/** Name on one line, multiplier on another: "INFERNO ×2.5" will not fit. */
function drawFever(ctx: Ctx, run: BubbleRun): void {
  const r = RIGHT.x + RIGHT.w / 2;
  const fever = run.feverLevel;
  plaque(ctx, RIGHT.x, 258, RIGHT.w, 80);
  heading(
    ctx,
    fever ? FEVER_NAMES[fever] : 'FEVER',
    r,
    284,
    fever ? '#c2410c' : MUTED
  );
  const next = FEVER_STEPS[fever + 1];
  meter(
    ctx,
    RIGHT.x + 16,
    294,
    RIGHT.w - 32,
    next ? (run.meter - FEVER_STEPS[fever]) / (next - FEVER_STEPS[fever]) : 1,
    '#ff8f2b'
  );
  text(ctx, `score ×${FEVER_MULTIPLIERS[fever]}`, r, 328, {
    size: 20,
    color: fever ? '#c2410c' : MUTED,
    align: 'center',
  });
}

/** How long the combo sign says what a miss took. */
const SLIP_SHOWN = 1.2;

function drawCombo(ctx: Ctx, run: BubbleRun, slipAge: number): void {
  const r = RIGHT.x + RIGHT.w / 2;
  const slipped = slipAge < SLIP_SHOWN;
  const calm = getPlayerSettings().reducedMotion;
  const shake =
    slipped && !calm ? Math.sin(slipAge * 45) * 4 * (1 - slipAge) : 0;
  plaque(ctx, RIGHT.x, 150, RIGHT.w, 100);
  heading(
    ctx,
    slipped ? 'HALVED' : 'COMBO',
    r + shake,
    178,
    slipped ? '#b3174a' : MUTED
  );
  figure(
    ctx,
    run.combo > 0 ? `${run.combo}` : '-',
    r + shake,
    213,
    30,
    slipped ? '#b3174a' : run.combo >= 5 ? '#c2410c' : NAVY
  );
  if (run.combo > 0) {
    // Time left to keep the combo.
    ctx.fillStyle = '#c2410c';
    const w = (RIGHT.w - 48) * Math.max(0, run.comboLeft / COMBO_TIME);
    ctx.fillRect(r - w / 2, 218, w, 4);
  }
  text(ctx, `score ×${comboMultiplier(run.combo)}`, r, 240, {
    size: 20,
    color: MUTED,
    align: 'center',
  });
}

/**
 * Pips count misses until the press moves. Waiting costs one too, so the
 * seconds left before it does are counted down under them.
 */
function drawCeiling(ctx: Ctx, run: BubbleRun, time: number): void {
  const r = RIGHT.x + RIGHT.w / 2;
  const left = run.level.patience - run.pressure;
  const urgent = left <= 1 && !run.frozen;
  plaque(ctx, RIGHT.x, 8, RIGHT.w, 134);
  heading(ctx, run.frozen ? 'FROZEN' : 'PRESS IN', r, 34);
  const word = run.frozen ? 'shots safe' : left === 1 ? 'miss' : 'misses';
  figure(
    ctx,
    String(run.frozen || left),
    run.frozen ? r : r - 30,
    66,
    30,
    run.frozen ? '#1178b8' : urgent ? '#d6293f' : NAVY
  );
  text(ctx, word, run.frozen ? r : r - 14, run.frozen ? 94 : 64, {
    size: 20,
    color: urgent ? '#d6293f' : MUTED,
    align: run.frozen ? 'center' : 'left',
  });
  if (!run.frozen) {
    const wait = Math.ceil(run.idleLeft);
    text(ctx, `or wait ${wait}s`, r, 94, {
      size: 20,
      color: wait <= 5 ? '#d6293f' : NAVY,
      align: 'center',
    });
  }
  const { creep } = run.level;
  if (creep && !run.frozen) {
    // Later tanks also press on a shot count, hit or miss.
    const shots = creep - (run.levelShots % creep);
    text(ctx, `or ${shots} ${shots === 1 ? 'shot' : 'shots'}`, r, 124, {
      size: 20,
      color: shots === 1 ? '#d6293f' : NAVY,
      align: 'center',
    });
    return;
  }
  const n = run.level.patience;
  const step = (RIGHT.w - 28) / n;
  for (let i = 0; i < n; i++) {
    const x = RIGHT.x + 14 + step * (i + 0.5);
    const used = i < run.pressure;
    const shake = urgent && used ? Math.sin(idleTime(time) * 30) * 1.5 : 0;
    disc(
      ctx,
      x + shake,
      119,
      Math.min(8, step / 2 - 1.5),
      used ? CORAL : 'rgba(27, 35, 80, 0.18)'
    );
  }
}

function wrapCentered(
  ctx: Ctx,
  value: string,
  x: number,
  y: number,
  max: number,
  size: number
): void {
  text(ctx, '', 0, 0, { size });
  const lines: string[] = [];
  for (const word of value.split(' ')) {
    const last = lines[lines.length - 1];
    if (last && ctx.measureText(`${last} ${word}`).width <= max) {
      lines[lines.length - 1] = `${last} ${word}`;
    } else lines.push(word);
  }
  const top = lines.length > 1 ? y - 2 : y + 8;
  lines.forEach((line, i) =>
    text(ctx, line, x, top + i * (size + 3), { size, align: 'center' })
  );
}

// ------------------------------------------------------------------- map ----

export const MAP_NODES = Array.from({ length: LEVELS.length + 1 }, (_, i) =>
  i < LEVELS.length
    ? { x: 190 + (i % 4) * 140, y: 154 + Math.floor(i / 4) * 102, r: 42 }
    : { x: 400, y: 476, r: 32 }
);

/** The endless button is a pill; the tanks are round. */
const PILL = { w: 150, h: 44 };

export function mapNodeAt(
  x: number,
  y: number,
  /** Half the height of the endless button's target. */
  pill = PILL.h / 2 + 6
): number | null {
  const i = MAP_NODES.findIndex((n, index) =>
    index === LEVELS.length
      ? Math.abs(x - n.x) <= PILL.w / 2 && Math.abs(y - n.y) <= pill
      : Math.hypot(x - n.x, y - n.y) <= n.r + 10
  );
  return i < 0 ? null : i;
}

export function drawMap(
  ctx: Ctx,
  save: BubbleSave,
  selected: number,
  time: number,
  coarse: boolean
): void {
  plaque(ctx, 220, 24, 360, 66);
  text(ctx, 'PICK A TANK', 400, 69, {
    size: 28,
    align: 'center',
    display: true,
    weight: 900,
  });
  MAP_NODES.forEach((node, i) => {
    const open = i <= save.unlocked;
    const picked = i === selected;
    const bob = picked ? Math.sin(idleTime(time) * 4) * 3 : 0;
    const y = node.y + bob;
    if (i === LEVELS.length) {
      endlessButton(ctx, node.x, y, open, picked);
      return;
    }
    if (picked) {
      ctx.strokeStyle = '#ffe2a0';
      ctx.lineWidth = 4;
      ctx.beginPath();
      const swell = Math.sin(idleTime(time) * 5) * 2;
      ctx.arc(node.x, y, node.r + 8 + swell, 0, Math.PI * 2);
      ctx.stroke();
    }
    disc(ctx, node.x + 2, y + 4, node.r, 'rgba(6, 8, 28, 0.5)');
    disc(ctx, node.x, y, node.r, open ? BRASS : '#545a78');
    disc(ctx, node.x, y, node.r - 4, open ? PORCELAIN : '#2f3454');
    if (!open) {
      padlock(ctx, node.x, y);
      return;
    }
    text(ctx, String(i + 1), node.x, y + 3, {
      size: 30,
      align: 'center',
      display: true,
    });
    for (let s = 0; s < 3; s++) {
      starShape(ctx, node.x - 18 + s * 18, y + 22, 8, s < save.stars[i]);
    }
  });
  const name = selected < LEVELS.length ? LEVELS[selected].name : 'Open Water';
  text(ctx, name, 400, 432, {
    size: 24,
    color: AQUA,
    align: 'center',
    outline: true,
  });
  text(
    ctx,
    coarse ? 'Tap a tank to play' : 'Arrows to pick, Space to play',
    400,
    580,
    { size: 20, color: '#ffffff', align: 'center', outline: true }
  );
}

function endlessButton(
  ctx: Ctx,
  x: number,
  y: number,
  open: boolean,
  picked: boolean
): void {
  const { w, h } = PILL;
  const left = x - w / 2;
  const top = y - h / 2;
  if (picked) {
    ctx.strokeStyle = '#ffe2a0';
    ctx.lineWidth = 4;
    roundRectPath(ctx, left - 7, top - 7, w + 14, h + 14, h / 2 + 7);
    ctx.stroke();
  }
  ctx.fillStyle = open ? BRASS : '#545a78';
  roundRectPath(ctx, left, top, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = open ? PORCELAIN : '#2f3454';
  roundRectPath(ctx, left + 4, top + 4, w - 8, h - 8, h / 2 - 4);
  ctx.fill();
  text(ctx, 'ENDLESS', x, y + 7, {
    size: 20,
    color: open ? NAVY : '#9aa0bd',
    align: 'center',
  });
}

function padlock(ctx: Ctx, x: number, y: number): void {
  ctx.strokeStyle = '#9aa0bd';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(x, y - 5, 9, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = '#9aa0bd';
  roundRectPath(ctx, x - 13, y - 5, 26, 20, 4);
  ctx.fill();
}

// ----------------------------------------------------------------- report ----

export function drawReport(
  ctx: Ctx,
  run: BubbleRun,
  best: number,
  newBest: boolean
): void {
  plaque(ctx, 180, 22, 440, 318);
  text(ctx, run.phase === 'over' ? 'THE PRESS WON' : 'TAPS OFF', 400, 64, {
    size: 27,
    align: 'center',
    display: true,
    weight: 900,
    color: run.phase === 'over' ? '#b3174a' : NAVY,
  });
  text(ctx, String(run.score), 400, 126, {
    size: 52,
    align: 'center',
    display: true,
    weight: 900,
  });
  text(ctx, newBest ? 'NEW BEST' : `best ${best}`, 400, 154, {
    size: 20,
    color: newBest ? '#b35300' : MUTED,
    align: 'center',
  });
  const s = run.stats;
  const cells: Array<[string, string]> = [
    ['FREED', String(s.popped)],
    ['DROPPED', String(s.dropped)],
    ['CHAIN', `×${s.maxChain}`],
    ['AIM', `${s.shots ? Math.round((s.hits / s.shots) * 100) : 0}%`],
  ];
  cells.forEach(([name, value], i) => {
    const x = 245 + i * 103;
    text(ctx, name, x, 190, { size: 20, color: MUTED, align: 'center' });
    text(ctx, value, x, 220, {
      size: 24,
      align: 'center',
      display: true,
    });
  });
  ctx.strokeStyle = BRASS_LO;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(220, 240);
  ctx.lineTo(580, 240);
  ctx.stroke();
  const tank =
    run.levelIndex < LEVELS.length
      ? `tank ${run.levelIndex + 1}`
      : 'open water';
  const cleared = `${s.clears} ${s.clears === 1 ? 'tank' : 'tanks'} cleared`;
  text(ctx, `${cleared} · stopped in ${tank}`, 400, 272, {
    size: 20,
    align: 'center',
  });
  text(ctx, `Next: ${run.board.colored} left in ${run.level.name}`, 400, 306, {
    size: 20,
    color: '#1557b8',
    align: 'center',
  });
}
