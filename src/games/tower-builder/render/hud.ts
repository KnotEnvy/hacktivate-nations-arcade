// Paper tags: floor, score, spirit level, the queue and hold cards, the job
// order, and the end-of-run site report.

import { idleTime } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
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
  deepInk,
} from './paper';
import type { Tall } from './tall';

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

// Side text is at least 20px here; the upright cabinet has its own, larger set.

/** One slip for the queue; its lower half is the hold button. */
const QUEUE_RECT: Rect = { x: 632, y: 196, w: 160, h: 212 };
export const HOLD_RECT: Rect = { x: 632, y: 302, w: 160, h: 106 };

export const inRect = (r: Rect, x: number, y: number): boolean =>
  x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

function card(ctx: Ctx, r: Rect, fill: string = CREAM): void {
  box(ctx, r.x, r.y, r.w, r.h, fill, 8, 5);
}

/**
 * The floor as it will hang: its own kind, width and colour, which goes by
 * the floor number it is about to become.
 */
interface Face {
  type: BlockType | null;
  w: number;
  index: number;
  lit: number;
}

function faces(run: TowerRun): { next: Face; hold: Face } {
  const lit = run.height >= 22 ? 1 : 0;
  const n = run.floors.length;
  const busy = run.phase === 'release' || run.phase === 'fall';
  // While a landed floor settles, the next one up is already that number.
  const hoisting = run.phase === 'settle' && !run.rehang;
  return {
    next: {
      type: run.next,
      w: run.floors[n - 1].w,
      index: hoisting ? n : n + 1,
      lit,
    },
    hold: { type: run.held, w: run.hookWidth, index: busy ? n + 1 : n, lit },
  };
}

/** A floor on a queue card, its top edge at (x, y). */
function queued(
  ctx: Ctx,
  face: Face,
  x: number,
  y: number,
  scale: number
): void {
  if (face.type) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    drawFloor(ctx, face.type, 0, 0, face.w, C.FLOOR_H, {
      index: face.index,
      lit: face.lit,
    });
    ctx.restore();
    return;
  }
  const w = C.BASE_WIDTH * scale;
  ctx.strokeStyle = '#a98f86';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  roundRectPath(ctx, x - w / 2, y, w, C.FLOOR_H * scale, 4);
  ctx.stroke();
  ctx.setLineDash([]);
}

function words(
  ctx: Ctx,
  text: string,
  mid: number,
  y: number,
  max: number,
  size: number,
  color = INK,
  weight = 900
): void {
  ctx.font = sansFont(size, weight);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = deepInk(color);
  ctx.fillText(text, mid, y, max);
}

/** Upright cards: the floor, then its name and what it does. */
function queueCard(
  ctx: Ctx,
  r: Rect,
  title: string,
  face: Face,
  hint: string,
  dim: boolean
): void {
  const mid = r.x + r.w / 2;
  card(ctx, r, dim ? PAPER_SHADE : CREAM);
  label(ctx, title, r.x + 10, r.y + 42, 30, '#6d4d5c', 'left', 900);
  if (hint) {
    label(ctx, hint, r.x + r.w - 10, r.y + 42, 30, '#6d4d5c', 'right');
  }
  queued(ctx, face, mid, r.y + 70, 1);
  if (face.type) {
    const info = BLOCKS[face.type];
    words(ctx, info.name, mid, r.y + 154, r.w - 16, 30);
    words(ctx, info.rule, mid, r.y + 198, r.w - 16, 30, '#5c4356', 800);
  } else {
    words(ctx, 'empty', mid, r.y + 154, r.w - 16, 30, '#6d4d5c', 800);
  }
}

/** On a desktop the queue is one slip: next above, the held floor below. */
function queueSlip(
  ctx: Ctx,
  next: Face,
  hold: Face,
  key: string,
  held: boolean
): void {
  const r = QUEUE_RECT;
  const mid = r.x + r.w / 2;
  card(ctx, r);
  if (held) {
    ctx.fillStyle = 'rgba(217, 193, 154, 0.6)';
    ctx.fillRect(r.x, HOLD_RECT.y, r.w, HOLD_RECT.h);
  }
  ctx.fillStyle = PAPER_SHADE;
  ctx.fillRect(r.x + 8, HOLD_RECT.y - 1, r.w - 16, 3);
  label(ctx, 'NEXT', r.x + 10, r.y + 26, 20, '#6d4d5c', 'left', 900);
  queued(ctx, next, mid, r.y + 38, 0.7);
  if (next.type) {
    words(ctx, BLOCKS[next.type].name, mid, r.y + 92, r.w - 16, 20);
  }
  const top = HOLD_RECT.y;
  label(ctx, 'HOLD', r.x + 10, top + 28, 20, '#6d4d5c', 'left', 900);
  label(ctx, key, r.x + r.w - 10, top + 28, 20, '#6d4d5c', 'right');
  queued(ctx, hold, mid, top + 40, 0.7);
  const name = hold.type ? BLOCKS[hold.type].name : 'empty';
  words(ctx, name, mid, top + 92, r.w - 16, 20);
}

/** Bubble in a tube: centred when the tower is plumb. Drawn around 400,36. */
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
  const shake = s > 0.65 ? Math.sin(idleTime(time) * 30) * 2.5 : 0;
  disc(ctx, x + lean * 68 + shake, y, 10.5, s > 0.65 ? RED : '#ffffff');
  ctx.strokeStyle = INK;
  ctx.beginPath();
  ctx.arc(x + lean * 68 + shake, y, 10.5, 0, Math.PI * 2);
  ctx.stroke();
}

/** What the bubble in the tube is measuring. */
function swayTag(ctx: Ctx, r: Rect, size: number): void {
  box(ctx, r.x, r.y, r.w, r.h, CREAM, 7, 3);
  const y = r.y + r.h / 2 + size * 0.36;
  label(ctx, 'SWAY', r.x + r.w / 2, y, size, INK, 'center', 900);
}

/** A warning on its own slip of paper, readable over any sky. */
function slip(
  ctx: Ctx,
  text: string,
  y: number,
  fill: string,
  ink: string,
  size: number
): void {
  ctx.font = sansFont(size, 900);
  const w = ctx.measureText(text).width + 26;
  box(ctx, C.CENTER - w / 2, y - size - 1, w, size + 9, fill, 6, 3);
  label(ctx, text, C.CENTER, y, size, ink, 'center', 900);
}

/** What the tower needs, in words: which way it leans and where to build. */
function warnings(
  ctx: Ctx,
  run: TowerRun,
  time: number,
  { lean, gust, size } = { lean: 86, gust: 134, size: 21 }
): void {
  if (run.phase === 'toppling' || run.phase === 'done') return;
  const top = run.floors[run.floors.length - 1];
  const left = top.x < C.CENTER;
  const windy = run.height >= STORM_FLOOR;
  if (run.critical) {
    const beat = !getPlayerSettings().flashes || Math.sin(time * 10) > 0;
    slip(
      ctx,
      `LAST CHANCE: BUILD ${left ? 'RIGHT' : 'LEFT'}`,
      lean,
      beat ? '#b8322c' : '#8f231f',
      CREAM,
      size
    );
  } else if (run.instability > (windy ? C.COUNTER_FROM : 0.65)) {
    slip(
      ctx,
      windy
        ? `LEANS ${left ? 'LEFT' : 'RIGHT'}: BUILD ${left ? 'RIGHT' : 'LEFT'}`
        : `TIPPING ${left ? 'LEFT' : 'RIGHT'}`,
      lean,
      CREAM,
      INK,
      size
    );
  }
  if (run.wind.state !== 'calm') {
    slip(
      ctx,
      run.wind.dir < 0 ? 'GUST SHOVES LEFT' : 'GUST SHOVES RIGHT',
      gust,
      '#cfe4f0',
      INK,
      size
    );
  }
}

export interface HudState {
  run: TowerRun;
  time: number;
  coarse: boolean;
  shownScore: number;
}

/** What the next district is, and how many floors off. */
function ahead(floors: number): string {
  const next = BIOMES[biomeIndex(floors) + 1];
  return next ? `${next.name} in ${next.from - floors}` : 'TOP OF THE SKY';
}

/** The perfect run's ribbon: redder to gold as it grows. */
function ribbon(ctx: Ctx, streak: number, r: Rect, size: number): void {
  if (streak < 2) return;
  const fill = streak >= 8 ? '#a8326f' : streak >= 5 ? '#b3551f' : '#c43c34';
  const grow = Math.min(streak - 2, 4) * 2;
  box(ctx, r.x - grow, r.y, r.w + grow, r.h + grow, fill, 8, 3);
  label(
    ctx,
    `PERFECT ×${streak}`,
    r.x + r.w / 2 - grow / 2,
    r.y + r.h / 2 + size * 0.36 + grow / 2,
    size,
    streak >= 5 ? '#ffe9a8' : CREAM,
    'center',
    900
  );
}

const floorShown = (run: TowerRun): number =>
  run.phase === 'toppling' || run.phase === 'done' ? run.placed : run.height;

export function drawHud(ctx: Ctx, hud: HudState): void {
  const { run, time } = hud;
  const shown = floorShown(run);

  // The floor slip stays above the crane cab; the job sits at street level.
  torn(ctx, 8, 8, 204, 80, CREAM, 3);
  label(ctx, 'FLOOR', 20, 32, 20, '#6d4d5c', 'left', 900);
  label(ctx, String(shown), 200, 52, 40, INK, 'right', 900);
  const district = BIOMES[biomeIndex(shown)].name;
  ctx.textAlign = 'left';
  ctx.font = sansFont(19, 900);
  ctx.fillStyle = deepInk('#2f6f86');
  ctx.fillText(district, 20, 56, 118);
  ctx.font = sansFont(18, 800);
  ctx.fillStyle = deepInk('#5c4356');
  ctx.fillText(ahead(shown), 20, 78, 184);
  jobSlip(ctx, run);

  torn(ctx, 614, 10, 176, 74, CREAM, 5);
  label(ctx, 'SCORE', 626, 36, 20, '#6d4d5c', 'left', 900);
  label(ctx, String(hud.shownScore), 778, 70, 32, INK, 'right', 900);
  // Under the jib, which runs across at this height.
  ribbon(ctx, run.streak, { x: 614, y: 114, w: 176, h: 32 }, 20);

  spiritLevel(ctx, run, time);
  swayTag(ctx, { x: 224, y: 22, w: 70, h: 28 }, 20);
  warnings(ctx, run, time);

  const face = faces(run);
  const key = hud.coarse ? 'tap' : 'key X';
  queueSlip(ctx, face.next, face.hold, key, run.holdUsed);

  buffs(run).forEach(([text, color], i) => {
    const y = 198 + i * 40;
    box(ctx, 8, y, 168, 32, color, 6, 3);
    label(ctx, text, 92, y + 23, 20, CREAM, 'center', 900);
  });
}

/** What the crew has working for them right now. */
function buffs(run: TowerRun): Array<[string, string]> {
  const list: Array<[string, string]> = [];
  if (run.slowTimer > 0) {
    list.push([`SLOW ${run.slowTimer.toFixed(1)}`, '#1f6f80']);
  }
  if (run.widenNext) list.push(['WIDE NEXT', '#38703a']);
  if (run.autoNext) list.push(['AUTO DROP', '#8a5f0c']);
  if (run.netLeft > 0) list.push(['SAFETY NET', '#6a4e98']);
  return list;
}

/** Upright: floor and score on top, the three cards across the foot. */
export function drawTallHud(ctx: Ctx, hud: HudState, tall: Tall): void {
  const { run, time } = hud;
  const shown = floorShown(run);

  torn(ctx, 12, 12, 250, 170, CREAM, 3);
  label(ctx, 'FLOOR', 26, 52, 30, '#6d4d5c', 'left', 900);
  label(ctx, String(shown), 248, 72, 60, INK, 'right', 900);
  ctx.font = sansFont(30, 900);
  ctx.textAlign = 'left';
  ctx.fillStyle = deepInk('#2f6f86');
  ctx.fillText(BIOMES[biomeIndex(shown)].name, 26, 122, 228);
  ctx.font = sansFont(28, 800);
  ctx.fillStyle = deepInk('#5c4356');
  ctx.fillText(ahead(shown), 26, 162, 228);

  torn(ctx, 552, 12, 236, 112, CREAM, 5);
  label(ctx, 'SCORE', 566, 50, 30, '#6d4d5c', 'left', 900);
  label(ctx, String(hud.shownScore), 774, 104, 48, INK, 'right', 900);
  ribbon(ctx, run.streak, { x: 552, y: 136, w: 236, h: 46 }, 30);

  ctx.save();
  ctx.translate(C.CENTER, 50);
  ctx.scale(1.3, 1.3);
  ctx.translate(-C.CENTER, -36);
  spiritLevel(ctx, run, time);
  ctx.restore();
  swayTag(ctx, { x: 350, y: 80, w: 100, h: 36 }, 28);

  buffs(run).forEach(([text, color], i) => {
    const y = 124 + i * 50;
    box(ctx, 282, y, 236, 42, color, 8, 3);
    label(ctx, text, C.CENTER, y + 31, 28, CREAM, 'center', 900);
  });

  // Warnings ride just above the jib, next to what they are about.
  ctx.save();
  ctx.translate(0, tall.dy);
  warnings(ctx, run, time, { lean: 58, gust: 6, size: 30 });
  ctx.restore();

  const face = faces(run);
  queueCard(ctx, tall.next, 'NEXT', face.next, '', false);
  queueCard(
    ctx,
    tall.hold,
    'HOLD',
    face.hold,
    hud.coarse ? 'tap' : 'key X',
    run.holdUsed
  );
  tallJobCard(ctx, run, tall.job);
}

function tallJobCard(ctx: Ctx, run: TowerRun, r: Rect): void {
  card(ctx, r);
  disc(ctx, r.x + r.w / 2, r.y + 2, 9, '#e2534a');
  const job = run.job;
  label(ctx, 'THE JOB', r.x + 12, r.y + 42, 30, '#6d4d5c', 'left', 900);
  label(
    ctx,
    `${Math.min(run.jobProgress, job.target)}/${job.target}`,
    r.x + r.w - 12,
    r.y + 42,
    30,
    INK,
    'right',
    900
  );
  ctx.font = sansFont(30, 800);
  wrap(ctx, job.text, r.w - 24)
    .slice(0, 3)
    .forEach((line, i) =>
      label(ctx, line, r.x + 12, r.y + 90 + i * 36, 30, INK, 'left', 800)
    );
  const k = Math.min(1, run.jobProgress / job.target);
  const y = r.y + r.h - 34;
  box(ctx, r.x + 12, y, r.w - 24, 20, PAPER_SHADE, 10, 0);
  if (k > 0) box(ctx, r.x + 12, y, (r.w - 24) * k, 20, LEAF, 10, 0);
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

/** The job on a desktop: pinned low, out of the open sky. */
function jobSlip(ctx: Ctx, run: TowerRun): void {
  const job = run.job;
  const r = { x: 8, y: 478, w: 184, h: 114 };
  card(ctx, r);
  disc(ctx, r.x + r.w / 2, r.y + 2, 7, '#e2534a');
  ctx.font = sansFont(20, 800);
  wrap(ctx, job.text, r.w - 20)
    .slice(0, 2)
    .forEach((line, i) =>
      label(ctx, line, r.x + 10, r.y + 32 + i * 23, 20, INK, 'left', 800)
    );
  const k = Math.min(1, run.jobProgress / job.target);
  box(ctx, r.x + 10, r.y + 86, 108, 13, PAPER_SHADE, 6, 0);
  if (k > 0) box(ctx, r.x + 10, r.y + 86, 108 * k, 13, LEAF, 6, 0);
  label(
    ctx,
    `${Math.min(run.jobProgress, job.target)}/${job.target}`,
    r.x + r.w - 10,
    r.y + 99,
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

const verdict = (run: TowerRun): string =>
  run.failReason === 'lean'
    ? 'IT LEANED TOO FAR'
    : run.failReason === 'miss'
      ? 'MISSED THE TOWER'
      : 'TOOLS DOWN';

const stats = (run: TowerRun): Array<[string, string]> => [
  ['REACHED', BIOMES[biomeIndex(run.placed)].name],
  ['PERFECTS', String(run.perfects)],
  ['BEST RUN', `×${run.bestStreak}`],
];

/** Where this run leaves the crew: rank, progress and what comes next. */
function standing({ run, xpBefore }: ReportState) {
  const xp = xpBefore + run.xpEarned;
  const rank = rankFor(xp);
  const next = RANKS[rank + 1];
  const promoted = rank > rankFor(xpBefore);
  const from = RANKS[rank].xp;
  return {
    title: promoted
      ? `PROMOTED TO ${RANKS[rank].name}`
      : `CREW: ${RANKS[rank].name}`,
    tone: promoted ? '#b3551f' : INK,
    k: next ? Math.min(1, (xp - from) / (next.xp - from)) : 1,
    next: next
      ? `${next.xp - xp} more floors: ${next.perk}`
      : 'Top of the trade. Now go higher.',
  };
}

/** Ends by y 320: on a landscape phone the shell's results cover the rest. */
export function drawReport(ctx: Ctx, report: ReportState): void {
  const { run } = report;
  const x = 170;
  const w = 460;
  box(ctx, x, 28, w, 290, CREAM, 12, 8);
  box(ctx, x + 90, 14, w - 180, 34, run.failReason ? '#e2534a' : LEAF, 6, 4);
  label(ctx, verdict(run), C.CENTER, 39, 21, CREAM, 'center', 900);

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
  stats(run).forEach(([name, value], i) => {
    // The first column holds the long biome names.
    const cx = [x + 96, x + 250, x + 378][i];
    label(ctx, name, cx, 172, 20, '#7b5a6a', 'center', 900);
    label(ctx, value, cx, 198, value.length > 9 ? 20 : 24, INK, 'center', 900);
  });

  const crew = standing(report);
  label(ctx, crew.title, C.CENTER, 231, 21, crew.tone, 'center', 900);
  box(ctx, x + 40, 241, w - 80, 14, PAPER_SHADE, 7, 0);
  if (crew.k > 0.02) {
    box(ctx, x + 40, 241, (w - 80) * crew.k, 14, AMBER, 7, 0);
  }
  label(ctx, crew.next, C.CENTER, 281, 20, '#5c4356', 'center');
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

/** Upright: the site report in the middle of the sheet, sized for the shrink. */
export function drawTallReport(
  ctx: Ctx,
  report: ReportState,
  height: number
): void {
  const { run } = report;
  const x = 24;
  const w = 752;
  const top = Math.round(height / 2 - 420);
  const mid = C.CENTER;
  box(ctx, x, top, w, 840, CREAM, 16, 10);
  box(ctx, 100, top - 26, 600, 72, run.failReason ? '#e2534a' : LEAF, 10, 6);
  label(ctx, verdict(run), mid, top + 26, 44, CREAM, 'center', 900);

  label(ctx, `${run.placed}`, mid, top + 190, 140, INK, 'center', 900);
  label(
    ctx,
    report.newBest ? 'FLOORS · NEW BEST' : `FLOORS · BEST ${report.best}`,
    mid,
    top + 250,
    42,
    report.newBest ? '#b3551f' : '#7b5a6a',
    'center',
    900
  );
  stats(run).forEach(([name, value], i) => {
    const y = top + 330 + i * 62;
    label(ctx, name, x + 60, y, 42, '#7b5a6a', 'left', 900);
    label(ctx, value, x + w - 60, y, 42, INK, 'right', 900);
  });

  const crew = standing(report);
  label(ctx, crew.title, mid, top + 540, 42, crew.tone, 'center', 900);
  box(ctx, x + 60, top + 564, w - 120, 24, PAPER_SHADE, 12, 0);
  if (crew.k > 0.02) {
    box(ctx, x + 60, top + 564, (w - 120) * crew.k, 24, AMBER, 12, 0);
  }
  const lines = (text: string, y: number, color: string) => {
    ctx.font = sansFont(42, 800);
    wrap(ctx, text, w - 60).forEach((line, i) =>
      label(ctx, line, mid, y + i * 48, 42, color, 'center', 800)
    );
  };
  lines(crew.next, top + 642, '#5c4356');
  lines(`Next job: ${run.job.text}`, top + 750, '#2f6f86');
}
