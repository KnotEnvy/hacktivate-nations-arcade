// Paper tags: floor, score, spirit level, the queue and hold cards, the job
// order, and the end-of-run site report.

import { roundRectPath } from '@/games/shared/hud/canvasUi';
import { BIOMES, biomeIndex } from '../content/biomes';
import { BLOCKS, POWERUPS } from '../content/blocks';
import * as C from '../core/constants';
import type { TowerRun } from '../core/run';
import type { BlockType } from '../core/types';
import { RANKS, rankFor } from '../state/progress';
import { drawFloor } from './floors';
import {
  AMBER,
  box,
  CREAM,
  disc,
  INK,
  label,
  LEAF,
  PAPER_SHADE,
  RED,
  torn,
  type Ctx,
} from './paper';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The hold card doubles as the touch and mouse button. */
export const HOLD_RECT: Rect = { x: 642, y: 318, w: 146, h: 104 };
const NEXT_RECT: Rect = { x: 642, y: 206, w: 146, h: 100 };

export const inRect = (r: Rect, x: number, y: number): boolean =>
  x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

function card(ctx: Ctx, r: Rect, fill: string = CREAM): void {
  box(ctx, r.x, r.y, r.w, r.h, fill, 8, 5);
}

function queueCard(
  ctx: Ctx,
  r: Rect,
  title: string,
  type: BlockType | null,
  hint: string,
  dim: boolean
): void {
  card(ctx, r, dim ? PAPER_SHADE : CREAM);
  label(ctx, title, r.x + 12, r.y + 24, 18, '#7b5a6a', 'left', 900);
  if (hint) label(ctx, hint, r.x + r.w - 10, r.y + 23, 14, '#7b5a6a', 'right');
  if (type) {
    drawFloor(ctx, type, r.x + r.w / 2, r.y + 34, 100, 28, { index: 0 });
    const info = BLOCKS[type];
    label(ctx, info.name, r.x + r.w / 2, r.y + 82, 18, INK, 'center', 900);
    label(ctx, info.rule, r.x + r.w / 2, r.y + 97, 14, '#5c4356', 'center');
  } else {
    ctx.strokeStyle = '#a98f86';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    roundRectPath(ctx, r.x + 23, r.y + 34, 100, 28, 4);
    ctx.stroke();
    ctx.setLineDash([]);
    label(ctx, 'empty', r.x + r.w / 2, r.y + 86, 17, '#7b5a6a', 'center');
  }
}

/** Bubble in a tube: centred when the tower is plumb. */
function spiritLevel(ctx: Ctx, run: TowerRun, time: number): void {
  const s = Math.min(1, run.instability);
  const top = run.floors[run.floors.length - 1];
  const lean = Math.sign(top.x - C.CENTER) * s;
  const x = C.CENTER;
  const y = 36;
  box(ctx, x - 100, y - 20, 200, 40, '#c9954a', 20, 4);
  box(ctx, x - 84, y - 12, 168, 24, '#dff0b0', 12, 0);
  ctx.fillStyle = 'rgba(226,83,74,0.55)';
  ctx.fillRect(x - 84, y - 12, 34, 24);
  ctx.fillRect(x + 50, y - 12, 34, 24);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x - 14, y - 12);
  ctx.lineTo(x - 14, y + 12);
  ctx.moveTo(x + 14, y - 12);
  ctx.lineTo(x + 14, y + 12);
  ctx.stroke();
  const shake = s > 0.65 ? Math.sin(time * 30) * 2.5 : 0;
  disc(ctx, x + lean * 68 + shake, y, 10.5, s > 0.65 ? RED : '#ffffff');
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.arc(x + lean * 68 + shake, y, 10.5, 0, Math.PI * 2);
  ctx.stroke();
  if (s > 0.65) {
    label(
      ctx,
      top.x < C.CENTER ? 'TIPPING LEFT' : 'TIPPING RIGHT',
      x,
      y + 40,
      19,
      CREAM,
      'center',
      900
    );
  }
}

export interface HudState {
  run: TowerRun;
  time: number;
  coarse: boolean;
  shownScore: number;
}

export function drawHud(ctx: Ctx, hud: HudState): void {
  const { run, time } = hud;

  torn(ctx, 10, 10, 200, 62, CREAM, 3);
  label(ctx, 'FLOOR', 22, 34, 17, '#7b5a6a', 'left', 900);
  const shown =
    run.phase === 'toppling' || run.phase === 'done' ? run.placed : run.height;
  label(ctx, String(shown), 200, 56, 40, INK, 'right', 900);
  label(ctx, BIOMES[biomeIndex(shown)].name, 22, 60, 14, '#2f6f86');

  torn(ctx, 620, 10, 170, 62, CREAM, 5);
  label(ctx, 'SCORE', 632, 32, 16, '#7b5a6a', 'left', 900);
  label(ctx, String(hud.shownScore), 778, 60, 30, INK, 'right', 900);
  if (run.streak >= 2) {
    box(ctx, 620, 78, 170, 28, '#e2534a', 6, 3);
    label(ctx, `PERFECT ×${run.streak}`, 705, 99, 19, CREAM, 'center', 900);
  }

  spiritLevel(ctx, run, time);

  queueCard(ctx, NEXT_RECT, 'NEXT', run.next, '', false);
  queueCard(
    ctx,
    HOLD_RECT,
    'HOLD',
    run.held,
    hud.coarse ? 'tap' : 'key X',
    run.holdUsed
  );

  jobCard(ctx, run);

  const buffs: Array<[string, string]> = [];
  if (run.slowTimer > 0) {
    buffs.push([`SLOW ${run.slowTimer.toFixed(1)}`, POWERUPS.slowmo.color]);
  }
  if (run.widenNext) buffs.push(['WIDE NEXT', POWERUPS.widen.color]);
  if (run.autoNext) buffs.push(['AUTO DROP', POWERUPS.perfect.color]);
  if (run.netLeft > 0) buffs.push(['SAFETY NET', '#7a5ea8']);
  buffs.forEach(([text, color], i) => {
    const y = 388 + i * 36;
    box(ctx, 12, y, 148, 30, color, 6, 3);
    label(ctx, text, 86, y + 22, 18, CREAM, 'center', 900);
  });
}

function wrap(ctx: Ctx, text: string, max: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > max) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function jobCard(ctx: Ctx, run: TowerRun): void {
  const r = { x: 12, y: 206, w: 152, h: 134 };
  card(ctx, r);
  disc(ctx, r.x + r.w / 2, r.y + 2, 7, '#e2534a');
  label(ctx, 'THE JOB', r.x + 12, r.y + 30, 17, '#7b5a6a', 'left', 900);
  const job = run.job;
  label(ctx, '', 0, 0, 19, INK);
  wrap(ctx, job.text, r.w - 20)
    .slice(0, 3)
    .forEach((line, i) =>
      label(ctx, line, r.x + 12, r.y + 56 + i * 22, 19, INK, 'left', 800)
    );
  const k = Math.min(1, run.jobProgress / job.target);
  box(ctx, r.x + 12, r.y + 108, r.w - 24, 14, PAPER_SHADE, 7, 0);
  if (k > 0) {
    box(ctx, r.x + 12, r.y + 108, (r.w - 24) * k, 14, LEAF, 7, 0);
  }
  label(
    ctx,
    `${Math.min(run.jobProgress, job.target)}/${job.target}`,
    r.x + r.w - 12,
    r.y + 30,
    17,
    INK,
    'right',
    900
  );
}

export interface ReportState {
  run: TowerRun;
  xpBefore: number;
  best: number;
  newBest: boolean;
}

/** Sits in the upper half: the shell's results dock along the bottom. */
export function drawReport(ctx: Ctx, report: ReportState): void {
  const { run } = report;
  const x = 170;
  const w = 460;
  box(ctx, x, 28, w, 312, CREAM, 12, 8);
  box(ctx, x + 90, 14, w - 180, 34, run.failReason ? '#e2534a' : LEAF, 6, 4);
  const title =
    run.failReason === 'lean'
      ? 'IT LEANED TOO FAR'
      : run.failReason === 'miss'
        ? 'MISSED THE TOWER'
        : 'TOOLS DOWN';
  label(ctx, title, C.CENTER, 39, 21, CREAM, 'center', 900);

  label(ctx, `${run.placed}`, C.CENTER, 128, 76, INK, 'center', 900);
  label(
    ctx,
    report.newBest ? 'FLOORS · NEW BEST' : `FLOORS · BEST ${report.best}`,
    C.CENTER,
    154,
    19,
    report.newBest ? '#b3551f' : '#7b5a6a',
    'center',
    900
  );
  const cells: Array<[string, string]> = [
    ['REACHED', BIOMES[biomeIndex(run.placed)].name],
    ['PERFECTS', String(run.perfects)],
    ['BEST RUN', `×${run.bestStreak}`],
  ];
  cells.forEach(([name, value], i) => {
    const cx = x + 80 + i * 150;
    label(ctx, name, cx, 188, 15, '#7b5a6a', 'center', 900);
    label(ctx, value, cx, 212, value.length > 9 ? 17 : 22, INK, 'center', 900);
  });

  const xp = report.xpBefore + run.xpEarned;
  const rank = rankFor(xp);
  const next = RANKS[rank + 1];
  const promoted = rank > rankFor(report.xpBefore);
  label(
    ctx,
    promoted ? `PROMOTED TO ${RANKS[rank].name}` : `CREW: ${RANKS[rank].name}`,
    C.CENTER,
    252,
    21,
    promoted ? '#b3551f' : INK,
    'center',
    900
  );
  box(ctx, x + 40, 264, w - 80, 16, PAPER_SHADE, 8, 0);
  const from = RANKS[rank].xp;
  const k = next ? (xp - from) / (next.xp - from) : 1;
  if (k > 0.02)
    box(ctx, x + 40, 264, (w - 80) * Math.min(1, k), 16, AMBER, 8, 0);
  label(
    ctx,
    next
      ? `${next.xp - xp} more floors: ${next.perk}`
      : 'Top of the trade. Now go higher.',
    C.CENTER,
    304,
    18,
    '#5c4356',
    'center'
  );
  label(
    ctx,
    `Next job: ${run.job.text}`,
    C.CENTER,
    328,
    18,
    '#2f6f86',
    'center',
    900
  );
}
