// The shop tickets beside the tray: cream card, plum ink, a stitched edge.

import {
  displayFont,
  roundRectPath,
  sansFont,
} from '@/games/shared/hud/canvasUi';
import { cardInk, idleTime } from '@/games/shared/fx/comfort';
import type { Goal } from '../logic/levels';
import type { Preview } from '../logic/turn';
import { drawDrop } from './art';
import {
  CREAM,
  FLAVOURS,
  HINT_BUTTON,
  INK,
  SIDE,
  type Rect,
  type Tall,
} from './layout';

type Ctx = CanvasRenderingContext2D;

export const RED = '#b80f36';
const FAINT = '#7a4a68';
const DONE = '#10703a';

/** The card's three quieter inks, deepened in high contrast. */
export const red = () => cardInk(RED, '#8c0a2b');
export const faint = () => cardInk(FAINT, INK);
const met = () => cardInk(DONE, '#09602d');

export function ticket(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  roundRectPath(ctx, x + 2, y + 5, w, h, 14);
  ctx.fill();
  ctx.fillStyle = CREAM;
  roundRectPath(ctx, x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(122, 74, 104, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([5, 4]);
  roundRectPath(ctx, x + 5, y + 5, w - 10, h - 10, 10);
  ctx.stroke();
  ctx.setLineDash([]);
}

function caption(
  ctx: Ctx,
  text: string,
  x: number,
  y: number,
  color = faint()
): void {
  ctx.font = sansFont(19, 800);
  ctx.fillStyle = color;
  // Long goals ("COLLECT TRIANGLES") squeeze to stay on the card.
  ctx.fillText(text, x, y, SIDE.w - 26);
}

export const goalTitle = (goal: Goal): string =>
  goal.kind === 'score'
    ? 'Score points'
    : goal.kind === 'collect'
      ? `Collect ${FLAVOURS[goal.color].name}`
      : 'Break the sugar';

/** A small picture of what the level asks for. */
export function goalIcon(
  ctx: Ctx,
  goal: Goal,
  x: number,
  y: number,
  size = 1
): void {
  if (goal.kind === 'collect') {
    drawDrop(ctx, goal.color, 'none', x, y, size);
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size, size);
  if (goal.kind === 'crust') {
    ctx.fillStyle = '#d99a55';
    roundRectPath(ctx, -22, -22, 44, 44, 9);
    ctx.fill();
    ctx.strokeStyle = '#8a4b1e';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-20, -6);
    ctx.lineTo(-4, -2);
    ctx.lineTo(2, -18);
    ctx.moveTo(-4, -2);
    ctx.lineTo(8, 8);
    ctx.lineTo(20, 4);
    ctx.moveTo(8, 8);
    ctx.lineTo(3, 20);
    ctx.stroke();
  } else {
    ctx.fillStyle = '#e8456f';
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = i % 2 ? 13 : 25;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = CREAM;
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export const HEAT_WORDS: [
  combo: number,
  word: string,
  color: string,
  size: number,
][] = [
  [14, 'MOLTEN!', '#fff1f6', 78],
  [10, 'FLASHOVER', '#ffd9c2', 66],
  [7, 'ROLLING BOIL', '#ffc0cf', 56],
  [5, 'BOIL', '#ffb08a', 56],
  [3, 'SIMMER', '#ffcfa0', 44],
];

/** How far a swap would take the level's goal. */
export interface Gain {
  value: number;
  /** It may be more. */
  open: boolean;
}

export const gainFor = (goal: Goal, preview: Preview): Gain => ({
  value:
    goal.kind === 'score'
      ? preview.points
      : goal.kind === 'crust'
        ? preview.crust
        : preview.colors.filter(c => c === goal.color).length,
  open: preview.open,
});

const gainText = (gains: Gain[]): string => {
  const values = gains.map(g => g.value);
  const low = Math.min(...values);
  const high = Math.max(...values);
  const range =
    low === high
      ? `+${low.toLocaleString('en-US')}`
      : `+${low.toLocaleString('en-US')} to +${high.toLocaleString('en-US')}`;
  return gains.some(g => g.open) ? `${range} or more` : range;
};

/** A tag on each drop the chosen one could swap with: what that would give. */
export function drawGains(
  ctx: Ctx,
  gains: (Gain & { x: number; y: number })[]
): void {
  ctx.textAlign = 'center';
  ctx.font = displayFont(20, 800);
  for (const g of gains) {
    const text = `+${g.value.toLocaleString('en-US')}${g.open ? '+' : ''}`;
    const w = Math.min(64, Math.max(40, text.length * 14 + 12));
    ctx.fillStyle = CREAM;
    roundRectPath(ctx, g.x - w / 2, g.y + 12, w, 25, 10);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = g.value ? red() : faint();
    ctx.fillText(text, g.x, g.y + 32, w - 4);
  }
  ctx.textAlign = 'left';
}

/** The goal's progress, with the reach of the swap in mind drawn faintly. */
function goalBar(
  ctx: Ctx,
  m: HudModel,
  x: number,
  y: number,
  w: number,
  h: number
): void {
  const done = m.have >= m.goal.need;
  const fill = done
    ? '#1c9e55'
    : m.goal.kind === 'collect'
      ? FLAVOURS[m.goal.color].base
      : '#e8456f';
  const span = (value: number) =>
    Math.max(h, w * Math.min(1, value / m.goal.need));
  ctx.fillStyle = 'rgba(59, 20, 49, 0.14)';
  roundRectPath(ctx, x, y, w, h, h / 2);
  ctx.fill();
  const reach = Math.max(0, ...m.gains.map(g => g.value));
  if (reach > 0 && !done) {
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = fill;
    roundRectPath(ctx, x, y, span(m.have + reach), h, h / 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  if (m.have > 0) {
    ctx.fillStyle = fill;
    roundRectPath(ctx, x, y, span(m.have), h, h / 2);
    ctx.fill();
  }
}

const goalCount = (m: HudModel): string =>
  `${Math.min(m.have, m.goal.need).toLocaleString('en-US')}/${m.goal.need.toLocaleString('en-US')}`;

export interface HudModel {
  level: number;
  goal: Goal;
  have: number;
  moves: number;
  score: number;
  /** The chain of the swap on screen, and the run's longest. */
  chain: number;
  bestChain: number;
  best: number;
  time: number;
  hintReady: boolean;
  /** What each special swap open to the chosen drop would add. */
  gains: Gain[];
  /** 1 as the score jumps, and as a drop reaches the order; both fade. */
  pop: number;
  bump: number;
}

function hintButton(ctx: Ctx, ready: boolean): void {
  lamp(
    ctx,
    HINT_BUTTON.x + HINT_BUTTON.w / 2,
    HINT_BUTTON.y + HINT_BUTTON.h / 2,
    ready
  );
}

function lamp(ctx: Ctx, cx: number, cy: number, ready: boolean): void {
  ctx.fillStyle = ready ? '#8a2f55' : '#6b4b60';
  ctx.beginPath();
  ctx.arc(cx, cy, 23, 0, Math.PI * 2);
  ctx.fill();
  // A lamp: ask and it shows a move.
  ctx.strokeStyle = CREAM;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy - 4, 8, 0.7 * Math.PI, 2.3 * Math.PI);
  ctx.moveTo(cx - 4, cy + 4);
  ctx.lineTo(cx - 3, cy + 9);
  ctx.lineTo(cx + 3, cy + 9);
  ctx.lineTo(cx + 4, cy + 4);
  ctx.moveTo(cx - 3, cy + 13);
  ctx.lineTo(cx + 3, cy + 13);
  ctx.stroke();
}

export function drawHud(ctx: Ctx, m: HudModel): void {
  const { x, w } = SIDE;
  ctx.textAlign = 'left';

  ticket(ctx, x, 40, w, 76);
  caption(ctx, 'LEVEL', x + 16, 66);
  ctx.font = displayFont(36, 800);
  ctx.fillStyle = INK;
  ctx.fillText(String(m.level), x + 16, 105);
  hintButton(ctx, m.hintReady);

  ticket(ctx, x, 128, w, 176);
  caption(ctx, goalTitle(m.goal).toUpperCase(), x + 16, 156, INK);
  // The icon says what is wanted; the pot beside it shows how much is in.
  goalIcon(ctx, m.goal, x + 38, 198, 1.05 + m.bump * 0.28);
  const done = m.have >= m.goal.need;
  ctx.textAlign = 'center';
  ctx.font = displayFont(30, 800);
  ctx.fillStyle = done ? met() : INK;
  ctx.fillText(goalCount(m), x + w / 2, 269, w - 24);
  if (m.gains.length) {
    ctx.font = displayFont(19, 800);
    ctx.fillStyle = red();
    ctx.fillText(gainText(m.gains), x + w / 2, 244, w - 24);
  }
  ctx.textAlign = 'left';
  goalBar(ctx, m, x + 18, 278, w - 36, 14);

  const low = m.moves <= 5 && !done;
  ticket(ctx, x, 316, w, 108);
  caption(ctx, 'MOVES', x + 16, 344, low ? red() : faint());
  if (low && m.moves > 0) caption(ctx, 'LAST FEW', x + 104, 344, red());
  ctx.textAlign = 'center';
  const beat = low ? 1 + 0.06 * Math.max(0, Math.sin(idleTime(m.time) * 7)) : 1;
  ctx.font = displayFont(Math.round(58 * beat), 800);
  ctx.fillStyle = low ? red() : INK;
  ctx.fillText(String(m.moves), x + w / 2, 404);
  ctx.textAlign = 'left';

  ticket(ctx, x, 436, w, 74);
  caption(ctx, 'SCORE', x + 16, 462);
  if (m.best) {
    ctx.textAlign = 'right';
    ctx.font = sansFont(17, 800);
    ctx.fillStyle = faint();
    ctx.fillText(`best ${m.best.toLocaleString('en-US')}`, x + w - 14, 462);
    ctx.textAlign = 'left';
  }
  ctx.font = displayFont(Math.round(28 + m.pop * 6), 800);
  ctx.fillStyle = INK;
  ctx.fillText(m.score.toLocaleString('en-US'), x + 16, 497, w - 28);

  chainCard(ctx, m.chain, m.bestChain);
}

/** The upright cabinet: counters above the tray, score and lamp below it. */
export function drawTallHud(ctx: Ctx, m: HudModel, tall: Tall): void {
  const done = m.have >= m.goal.need;
  const low = m.moves <= 5 && !done;
  const label = (
    text: string,
    x: number,
    y: number,
    color = faint(),
    max?: number
  ) => {
    ctx.font = sansFont(29, 800);
    ctx.fillStyle = color;
    ctx.fillText(text, x, y, max);
  };
  const card = (r: Rect) => ticket(ctx, r.x, r.y, r.w, r.h);
  const mid = (r: Rect) => r.x + r.w / 2;

  card(tall.level);
  card(tall.goal);
  card(tall.moves);
  ctx.textAlign = 'center';
  const { level, goal, moves } = tall;
  const figure = level.y + level.h - 56;
  label('LEVEL', mid(level), level.y + 46);
  ctx.font = displayFont(80, 800);
  ctx.fillStyle = INK;
  ctx.fillText(String(m.level), mid(level), figure, level.w - 24);

  label('MOVES', mid(moves), moves.y + 46, low ? red() : faint());
  const beat = low ? 1 + 0.06 * Math.max(0, Math.sin(idleTime(m.time) * 7)) : 1;
  ctx.font = displayFont(Math.round(84 * beat), 800);
  ctx.fillStyle = low ? red() : INK;
  ctx.fillText(String(m.moves), mid(moves), figure, moves.w - 24);
  if (low && m.moves > 0)
    label('LAST FEW', mid(moves), moves.y + moves.h - 18, red(), moves.w - 16);

  label(
    goalTitle(m.goal).toUpperCase(),
    mid(goal),
    goal.y + 46,
    INK,
    goal.w - 32
  );
  const row = goal.y + goal.h / 2 + 8;
  goalIcon(ctx, m.goal, goal.x + 62, row, 1.4 + m.bump * 0.3);
  const right = goal.x + 112;
  const room = goal.w - 130;
  ctx.font = displayFont(56, 800);
  ctx.fillStyle = done ? met() : INK;
  ctx.fillText(
    goalCount(m),
    right + room / 2,
    row + (m.gains.length ? 6 : 18),
    room
  );
  if (m.gains.length) {
    ctx.font = displayFont(32, 800);
    ctx.fillStyle = red();
    ctx.fillText(gainText(m.gains), right + room / 2, row + 46, room);
  }
  goalBar(ctx, m, goal.x + 24, goal.y + goal.h - 32, goal.w - 48, 18);

  const { score, chain, hint, marquee } = tall;
  if (marquee) drawMarquee(ctx, m, marquee);
  if (score) {
    card(score);
    ctx.textAlign = 'left';
    label('SCORE', score.x + 20, score.y + 44);
    ctx.font = displayFont(Math.round(50 + m.pop * 8), 800);
    ctx.fillStyle = INK;
    ctx.fillText(
      m.score.toLocaleString('en-US'),
      score.x + 20,
      score.y + 92,
      score.w - 40
    );
    if (m.best)
      label(
        `best ${m.best.toLocaleString('en-US')}`,
        score.x + 20,
        score.y + 124,
        faint(),
        score.w - 40
      );
  }

  card(chain);
  label('CHAIN', chain.x + 20, chain.y + 44);
  ctx.textAlign = 'right';
  ctx.font = displayFont(40, 800);
  ctx.fillStyle = m.chain > 1 ? '#8a2f55' : 'rgba(59, 20, 49, 0.6)';
  ctx.fillText(
    `x${Math.max(1, m.chain)}`,
    chain.x + chain.w - 20,
    chain.y + 50
  );
  pips(ctx, m, chain.x + 20, chain.y + 96, (chain.w - 40) / 10, 11);

  card(hint);
  ctx.save();
  ctx.translate(mid(hint), hint.y + 56);
  ctx.scale(1.6, 1.6);
  lamp(ctx, 0, 0, m.hintReady);
  ctx.restore();
  ctx.textAlign = 'center';
  label('HINT', mid(hint), hint.y + hint.h - 16, INK);
  ctx.textAlign = 'left';
}

/** The score, big, between the counters and the tray. */
function drawMarquee(ctx: Ctx, m: HudModel, r: Rect): void {
  const cy = r.y + r.h / 2;
  ctx.textAlign = 'left';
  ctx.font = sansFont(30, 800);
  ctx.fillStyle = '#ffc2a8';
  ctx.fillText('SCORE', r.x + 14, cy + 11);
  if (m.best) {
    ctx.textAlign = 'right';
    ctx.fillText('BEST', r.x + r.w - 14, cy - 6);
    ctx.fillStyle = CREAM;
    ctx.fillText(m.best.toLocaleString('en-US'), r.x + r.w - 14, cy + 30, 190);
  }
  const size = Math.min(112, r.h * 0.9) * (1 + m.pop * 0.1);
  const text = m.score.toLocaleString('en-US');
  const y = cy + size * 0.36;
  ctx.textAlign = 'center';
  ctx.font = displayFont(Math.round(size), 800);
  ctx.fillStyle = '#7a1f46';
  ctx.fillText(text, 404, y + 5, 400);
  ctx.fillStyle = CREAM;
  ctx.fillText(text, 400, y, 400);
  ctx.textAlign = 'left';
}

/** Ten pips: how far this swap got toward a chain of ten. */
function pips(
  ctx: Ctx,
  m: Pick<HudModel, 'chain' | 'bestChain'>,
  x: number,
  cy: number,
  gap: number,
  r: number
): void {
  for (let i = 0; i < 10; i++) {
    ctx.beginPath();
    ctx.arc(x + gap * (i + 0.5), cy, i === 9 ? r * 1.25 : r, 0, Math.PI * 2);
    ctx.fillStyle =
      i < m.chain ? (i >= 6 ? '#c2186b' : '#8a2f55') : 'rgba(59, 20, 49, 0.34)';
    ctx.fill();
    // The run's longest stays ringed.
    if (i === Math.min(10, m.bestChain) - 1 && m.bestChain > 1) {
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#c2186b';
      ctx.stroke();
    }
  }
}

function chainCard(ctx: Ctx, chain: number, best: number): void {
  const { x, w } = SIDE;
  ticket(ctx, x, 522, w, 62);
  caption(ctx, 'CHAIN', x + 16, 548);
  ctx.textAlign = 'right';
  ctx.font = displayFont(22, 800);
  ctx.fillStyle = chain > 1 ? '#8a2f55' : 'rgba(59, 20, 49, 0.6)';
  ctx.fillText(`x${Math.max(1, chain)}`, x + w - 16, 550);
  ctx.textAlign = 'left';
  pips(ctx, { chain, bestChain: best }, x + 16, 567, (w - 32) / 10, 6);
}
