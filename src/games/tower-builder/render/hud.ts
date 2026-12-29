// Paper tags: floor, score, spirit level, the queue and hold cards, the job
// order, and the end-of-run site report.

import { roundRectPath, sansFont } from '@/games/shared/hud/canvasUi';
import { BIOMES, biomeIndex } from '../content/biomes';
import { BLOCKS } from '../content/blocks';
import * as C from '../core/constants';
import { STORM_FLOOR, type TowerRun } from '../core/run';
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

// Side text is at least 20px: an upright phone shows the canvas at half size.

/** The hold card doubles as the touch and mouse button. */
export const HOLD_RECT: Rect = { x: 632, y: 334, w: 160, h: 122 };
const NEXT_RECT: Rect = { x: 632, y: 206, w: 160, h: 118 };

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
  label(ctx, title, r.x + 10, r.y + 26, 20, '#6d4d5c', 'left', 900);
  if (hint) label(ctx, hint, r.x + r.w - 10, r.y + 26, 20, '#6d4d5c', 'right');
  if (type) {
    drawFloor(ctx, type, r.x + r.w / 2, r.y + 42, 100, 28, { index: 0 });
    const info = BLOCKS[type];
    label(ctx, info.name, r.x + r.w / 2, r.y + 91, 20, INK, 'center', 900);
    label(ctx, info.rule, r.x + r.w / 2, r.y + 112, 20, '#5c4356', 'center');
  } else {
    ctx.strokeStyle = '#a98f86';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    roundRectPath(ctx, r.x + 30, r.y + 35, 100, 28, 4);
    ctx.stroke();
    ctx.setLineDash([]);
    label(ctx, 'empty', r.x + r.w / 2, r.y + 92, 20, '#6d4d5c', 'center');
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
}

/** A warning on its own slip of paper, readable over any sky. */
function slip(
  ctx: Ctx,
  text: string,
  y: number,
  fill: string,
  ink: string
): void {
  ctx.font = sansFont(21, 900);
  const w = ctx.measureText(text).width + 26;
  box(ctx, C.CENTER - w / 2, y - 22, w, 30, fill, 6, 3);
  label(ctx, text, C.CENTER, y, 21, ink, 'center', 900);
}

/** What the tower needs, in words: which way it leans and where to build. */
function warnings(ctx: Ctx, run: TowerRun, time: number): void {
  if (run.phase === 'toppling' || run.phase === 'done') return;
  const top = run.floors[run.floors.length - 1];
  const left = top.x < C.CENTER;
  const windy = run.height >= STORM_FLOOR;
  if (run.critical) {
    const beat = Math.sin(time * 10) > 0;
    slip(
      ctx,
      `LAST CHANCE: BUILD ${left ? 'RIGHT' : 'LEFT'}`,
      86,
      beat ? '#b8322c' : '#8f231f',
      CREAM
    );
  } else if (run.instability > (windy ? C.COUNTER_FROM : 0.65)) {
    slip(
      ctx,
      windy
        ? `LEANS ${left ? 'LEFT' : 'RIGHT'}: BUILD ${left ? 'RIGHT' : 'LEFT'}`
        : `TIPPING ${left ? 'LEFT' : 'RIGHT'}`,
      86,
      CREAM,
      INK
    );
  }
  if (run.wind.state !== 'calm') {
    slip(
      ctx,
      run.wind.dir < 0 ? 'GUST SHOVES LEFT' : 'GUST SHOVES RIGHT',
      134,
      '#cfe4f0',
      INK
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

  torn(ctx, 8, 10, 204, 86, CREAM, 3);
  label(ctx, 'FLOOR', 20, 40, 20, '#6d4d5c', 'left', 900);
  const shown =
    run.phase === 'toppling' || run.phase === 'done' ? run.placed : run.height;
  label(ctx, String(shown), 200, 48, 40, INK, 'right', 900);
  label(
    ctx,
    BIOMES[biomeIndex(shown)].name,
    20,
    80,
    20,
    '#2f6f86',
    'left',
    900
  );

  torn(ctx, 614, 10, 176, 74, CREAM, 5);
  label(ctx, 'SCORE', 626, 36, 20, '#6d4d5c', 'left', 900);
  label(ctx, String(hud.shownScore), 778, 70, 32, INK, 'right', 900);
  if (run.streak >= 2) {
    box(ctx, 614, 92, 176, 32, '#c43c34', 6, 3);
    label(ctx, `PERFECT ×${run.streak}`, 702, 115, 20, CREAM, 'center', 900);
  }

  spiritLevel(ctx, run, time);
  warnings(ctx, run, time);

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
    buffs.push([`SLOW ${run.slowTimer.toFixed(1)}`, '#1f6f80']);
  }
  if (run.widenNext) buffs.push(['WIDE NEXT', '#38703a']);
  if (run.autoNext) buffs.push(['AUTO DROP', '#8a5f0c']);
  if (run.netLeft > 0) buffs.push(['SAFETY NET', '#6a4e98']);
  buffs.forEach(([text, color], i) => {
    const y = 370 + i * 40;
    box(ctx, 8, y, 168, 32, color, 6, 3);
    label(ctx, text, 92, y + 23, 20, CREAM, 'center', 900);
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
  const r = { x: 8, y: 206, w: 168, h: 152 };
  card(ctx, r);
  disc(ctx, r.x + r.w / 2, r.y + 2, 7, '#e2534a');
  label(ctx, 'THE JOB', r.x + 10, r.y + 30, 20, '#6d4d5c', 'left', 900);
  const job = run.job;
  ctx.font = sansFont(20, 800);
  wrap(ctx, job.text, r.w - 18)
    .slice(0, 3)
    .forEach((line, i) =>
      label(ctx, line, r.x + 10, r.y + 60 + i * 24, 20, INK, 'left', 800)
    );
  const k = Math.min(1, run.jobProgress / job.target);
  box(ctx, r.x + 10, r.y + 128, r.w - 20, 14, PAPER_SHADE, 7, 0);
  if (k > 0) {
    box(ctx, r.x + 10, r.y + 128, (r.w - 20) * k, 14, LEAF, 7, 0);
  }
  label(
    ctx,
    `${Math.min(run.jobProgress, job.target)}/${job.target}`,
    r.x + r.w - 8,
    r.y + 30,
    20,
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

/** Ends by y 320: on a landscape phone the shell's results cover the rest. */
export function drawReport(ctx: Ctx, report: ReportState): void {
  const { run } = report;
  const x = 170;
  const w = 460;
  box(ctx, x, 28, w, 290, CREAM, 12, 8);
  box(ctx, x + 90, 14, w - 180, 34, run.failReason ? '#e2534a' : LEAF, 6, 4);
  const title =
    run.failReason === 'lean'
      ? 'IT LEANED TOO FAR'
      : run.failReason === 'miss'
        ? 'MISSED THE TOWER'
        : 'TOOLS DOWN';
  label(ctx, title, C.CENTER, 39, 21, CREAM, 'center', 900);

  label(ctx, `${run.placed}`, C.CENTER, 116, 70, INK, 'center', 900);
  label(
    ctx,
    report.newBest ? 'FLOORS · NEW BEST' : `FLOORS · BEST ${report.best}`,
    C.CENTER,
    142,
    20,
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
    // The first column holds the long biome names.
    const cx = [x + 96, x + 250, x + 378][i];
    label(ctx, name, cx, 172, 20, '#7b5a6a', 'center', 900);
    label(ctx, value, cx, 198, value.length > 9 ? 20 : 24, INK, 'center', 900);
  });

  const xp = report.xpBefore + run.xpEarned;
  const rank = rankFor(xp);
  const next = RANKS[rank + 1];
  const promoted = rank > rankFor(report.xpBefore);
  label(
    ctx,
    promoted ? `PROMOTED TO ${RANKS[rank].name}` : `CREW: ${RANKS[rank].name}`,
    C.CENTER,
    231,
    21,
    promoted ? '#b3551f' : INK,
    'center',
    900
  );
  box(ctx, x + 40, 241, w - 80, 14, PAPER_SHADE, 7, 0);
  const from = RANKS[rank].xp;
  const k = next ? (xp - from) / (next.xp - from) : 1;
  if (k > 0.02)
    box(ctx, x + 40, 241, (w - 80) * Math.min(1, k), 14, AMBER, 7, 0);
  label(
    ctx,
    next
      ? `${next.xp - xp} more floors: ${next.perk}`
      : 'Top of the trade. Now go higher.',
    C.CENTER,
    281,
    20,
    '#5c4356',
    'center'
  );
  label(
    ctx,
    `Next job: ${run.job.text}`,
    C.CENTER,
    307,
    20,
    '#2f6f86',
    'center',
    900
  );
}
