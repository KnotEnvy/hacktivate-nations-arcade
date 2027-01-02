// The same signs, card and scoreboard, laid out for an upright phone: taller
// canvas, everything drawn large enough to read and press on a 320px screen.

import { sansFont } from '@/games/shared/hud/canvasUi';
import { BALL_SKINS } from '../content/balls';
import { HOLES, TOTAL_PAR } from '../content/holes';
import { COIN_CAP, medalFor, relative, totals } from '../logic/scoring';
import type { Hole } from '../logic/types';
import { drawBallSkin, powerColor } from './scene';
import {
  CARD_NEXT,
  FADED_INK,
  FINISH,
  HUD_CARD_BUTTON,
  INK,
  SKIN_BOXES,
  TEE_OFF,
  blockTitle,
  button,
  coin,
  medal,
  nextSkin,
  paper,
  rounded,
  scoreMark,
  text,
  woodPanel,
  type Box,
} from './ui';
import type { GolfView } from './view';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

const TALL_CARD_BUTTON: Box = { x: 668, y: 8, w: 124, h: 154 };
const titleTop = (H: number) => Math.max(8, Math.round((H - 1000) / 2));
const cardTop = (H: number) => Math.max(8, Math.round((H - 1120) / 2));
const endRow = (H: number) => Math.max(50, Math.min(68, Math.floor((H - 620) / 11)));
const endTop = (H: number) => Math.max(0, Math.round((H - 20 - (590 + endRow(H) * 11)) / 2));

/** Where the buttons are, which the drawing and the presses must agree on. */
export function boxesFor(view: GolfView): {
  hudCard: Box;
  skins: Box[];
  teeOff: Box;
  cardNext: Box;
  finish: Box;
} {
  if (!view.tall) {
    return { hudCard: HUD_CARD_BUTTON, skins: SKIN_BOXES, teeOff: TEE_OFF, cardNext: CARD_NEXT, finish: FINISH };
  }
  const H = view.height;
  const top = titleTop(H);
  return {
    hudCard: TALL_CARD_BUTTON,
    skins: BALL_SKINS.map((_, i) => ({ x: 50 + i * 142, y: top + 430, w: 132, h: 180 })),
    teeOff: { x: 160, y: top + 760, w: 480, h: 132 },
    cardNext: { x: 150, y: cardTop(H) + 966, w: 500, h: 124 },
    finish: { x: 160, y: endTop(H) + 186 + endRow(H) * 11 + 258, w: 480, h: 128 },
  };
}

/** Tips that point somewhere, said the way a turned hole shows it. */
const TURNED_TIPS: Record<string, string> = {
  'Desert Oasis': 'Sand grabs. The dune leans right',
  Pinball: 'The bottom chute is a short cut',
};

export const tipFor = (hole: Hole, tall: boolean): string => (tall && TURNED_TIPS[hole.name]) || hole.tip;

function wrap(ctx: Ctx, value: string, width: number): string[] {
  const lines: string[] = [];
  let line = '';
  for (const word of value.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

export function drawTallHud(ctx: Ctx, hole: number, strokes: number, diff: number, coins: number): void {
  const h = HOLES[hole];
  woodPanel(ctx, { x: 8, y: 8, w: 648, h: 72 }, 16);
  ctx.fillStyle = '#e2493b';
  ctx.beginPath();
  ctx.arc(50, 44, 28, 0, TAU);
  ctx.fill();
  text(ctx, `${hole + 1}`, 50, 46, 38, '#fff', 'center', 900);
  text(ctx, h.name, 92, 46, 38, INK, 'left', 900);
  ctx.fillStyle = '#fbf3dc';
  rounded(ctx, { x: 516, y: 20, w: 128, h: 48 }, 12);
  ctx.fill();
  text(ctx, `Par ${h.par}`, 580, 46, 34, INK);

  woodPanel(ctx, { x: 8, y: 90, w: 648, h: 72 }, 16, '#f4ead2');
  text(ctx, 'Shot', 30, 128, 32, FADED_INK, 'left', 700);
  text(ctx, `${strokes}`, 112, 128, 48, INK, 'left', 900);
  text(ctx, 'Round', 222, 128, 32, FADED_INK, 'left', 700);
  text(ctx, relative(diff), 338, 128, 44, INK, 'left', 900);
  coin(ctx, 500, 126, 19);
  text(ctx, `${coins}`, 530, 128, 40, INK, 'left', 900);

  woodPanel(ctx, TALL_CARD_BUTTON, 16, '#f4ead2');
  ctx.strokeStyle = INK;
  ctx.lineWidth = 4;
  ctx.strokeRect(698, 34, 64, 56);
  ctx.beginPath();
  for (const y of [53, 71]) {
    ctx.moveTo(698, y);
    ctx.lineTo(762, y);
  }
  ctx.moveTo(720, 34);
  ctx.lineTo(720, 90);
  ctx.stroke();
  text(ctx, 'Card', 730, 128, 36, INK, 'center', 900);
}

/** Under the course, where the thumb pulls: the power and this hole's advice. */
export function drawDeck(ctx: Ctx, view: GolfView, power: number, last: number | null, hint: string): void {
  const y0 = view.deck + 4;
  const h = view.height - y0 - 10;
  woodPanel(ctx, { x: 8, y: y0, w: 784, h }, 18, '#f4ead2');
  const gap = Math.max(0, (h - 136) / 4);
  const labelY = y0 + 28 + gap;
  text(ctx, 'Power', 36, labelY, 34, FADED_INK, 'left', 800);
  text(ctx, `${Math.round(power * 100)}`, 160, labelY, 48, INK, 'left', 900);
  if (last !== null) {
    ctx.fillStyle = '#0b8fb0';
    ctx.fillRect(566, labelY - 18, 7, 36);
    text(ctx, `Last ${Math.round(last * 100)}`, 764, labelY, 32, INK, 'right', 800);
  }
  const bar = { x: 36, y: y0 + 56 + gap * 2, w: 728, h: 34 };
  ctx.fillStyle = '#3a2716';
  rounded(ctx, bar, 12);
  ctx.fill();
  ctx.save();
  rounded(ctx, { x: bar.x + 4, y: bar.y + 4, w: bar.w - 8, h: bar.h - 8 }, 8);
  ctx.clip();
  ctx.fillStyle = power < 0.4 ? '#f3efe2' : powerColor(power);
  ctx.fillRect(bar.x + 4, bar.y + 4, (bar.w - 8) * power, bar.h - 8);
  ctx.fillStyle = 'rgba(58, 39, 22, 0.55)';
  for (let i = 1; i < 4; i++) ctx.fillRect(bar.x + (bar.w * i) / 4 - 1.5, bar.y, 3, bar.h);
  ctx.restore();
  if (last !== null) {
    const x = bar.x + 4 + (bar.w - 8) * last;
    ctx.fillStyle = '#0b8fb0';
    ctx.fillRect(x - 4, bar.y - 8, 8, bar.h + 16);
  }
  text(ctx, hint, 400, y0 + 114 + gap * 3, 32, INK, 'center', 800);
}

/**
 * A height for the hole's opening sign that stays off the cup and the ball:
 * the clearest of a few, the highest of equals.
 */
export function signHeight(view: GolfView, keepClear: readonly number[]): number {
  let best = 272;
  let room = -1;
  for (let y = 272; y <= view.deck - 110; y += 40) {
    const gap = Math.min(220, ...keepClear.map(k => Math.abs(k - y)));
    if (gap > room) {
      best = y;
      room = gap;
    }
  }
  return best;
}

export function tallBanner(ctx: Ctx, title: string, sub: string, y: number, alpha: number): void {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.font = sansFont(34, 700);
  const lines = sub ? wrap(ctx, sub, 680) : [];
  const subW = Math.max(0, ...lines.map(l => ctx.measureText(l).width));
  ctx.font = sansFont(54, 900);
  const w = Math.min(760, Math.max(ctx.measureText(title).width, subW) + 72);
  const h = 92 + (lines.length ? lines.length * 44 + 14 : 0);
  const top = y - h / 2;
  woodPanel(ctx, { x: 400 - w / 2, y: top, w, h }, 20, '#f4ead2');
  text(ctx, title, 400, top + 48, 54, INK, 'center', 900);
  lines.forEach((line, i) => text(ctx, line, 400, top + 108 + i * 44, 34, '#7d4e25', 'center', 700));
  ctx.restore();
}

interface Column {
  head: string;
  x: number;
}

/** The scorecard on its side: a row for each hole, so the figures can be big. */
function tallTable(
  ctx: Ctx,
  top: number,
  rowH: number,
  size: number,
  columns: readonly Column[],
  card: readonly number[],
  best: readonly number[],
  fresh: number,
  pop: number
): void {
  const left = 36;
  const width = 728;
  const t = totals(card, HOLES);
  ctx.fillStyle = '#2f7a47';
  ctx.fillRect(left, top, width, rowH);
  for (const c of columns) if (c.head) text(ctx, c.head, c.x, top + rowH / 2 + 1, size, '#fff', 'center', 900);
  const mid = (row: number) => top + rowH * (row + 1) + rowH / 2;
  for (let i = 0; i <= 9; i++) {
    const y = mid(i);
    const hole = HOLES[i];
    if (i % 2 || i === 9) {
      ctx.fillStyle = i === 9 ? '#efe2c0' : 'rgba(201, 168, 111, 0.18)';
      ctx.fillRect(left, y - rowH / 2, width, rowH);
    }
    for (const c of columns) {
      const at = (value: string, color = INK, weight = 800) => text(ctx, value, c.x, y + 1, size, color, 'center', weight);
      if (i === 9) {
        if (c.head === 'Hole') at('All', INK, 900);
        else if (c.head === 'Par') at(`${TOTAL_PAR}`);
        else if (c.head === 'Gold') at(`${HOLES.reduce((sum, h) => sum + h.gold, 0)}`, '#8a6410', 900);
        else if (c.head === 'Silver') at(`${HOLES.reduce((sum, h) => sum + h.silver, 0)}`, '#526070', 900);
        else if (c.head === 'You') at(t.strokes ? `${t.strokes}` : '-', INK, 900);
        continue;
      }
      if (c.head === 'Hole') at(`${i + 1}`, INK, 900);
      else if (c.head === 'Par') at(`${hole.par}`);
      else if (c.head === 'Gold') at(`${hole.gold}`, '#8a6410', 900);
      else if (c.head === 'Silver') at(`${hole.silver}`, '#526070', 900);
      else if (c.head === 'Best') at(best[i] ? `${best[i]}` : '-', FADED_INK, 700);
      else if (c.head === '') medal(ctx, c.x, y + 5, rowH * 0.24, card[i] ? medalFor(card[i], hole) : 0);
      else if (card[i]) {
        ctx.save();
        if (i === fresh && pop < 1) {
          // The hole just written drops in from large.
          const k = 1 + (1 - pop) * 1.4;
          ctx.globalAlpha = Math.min(1, pop * 2);
          ctx.translate(c.x, y);
          ctx.scale(k, k);
          ctx.translate(-c.x, -y);
        }
        // Rings kept inside the row, figures as big as the rest of it.
        scoreMark(ctx, c.x, y, card[i], hole.par, size, (rowH - 4) / 44);
        ctx.restore();
      }
    }
  }
}

const RUNNING_COLUMNS: Column[] = [
  { head: 'Hole', x: 84 },
  { head: 'Par', x: 184 },
  { head: 'Gold', x: 286 },
  { head: 'Silver', x: 400 },
  { head: 'You', x: 514 },
  { head: 'Best', x: 624 },
  { head: '', x: 720 },
];

const END_COLUMNS: Column[] = [
  { head: 'Hole', x: 96 },
  { head: 'Par', x: 220 },
  { head: 'Gold', x: 344 },
  { head: 'You', x: 486 },
  { head: 'Best', x: 614 },
  { head: '', x: 716 },
];

/** The card between holes, and the one the Card button shows. */
export function drawTallCard(
  ctx: Ctx,
  view: GolfView,
  opts: {
    done: boolean;
    title: string;
    sub: string;
    card: readonly number[];
    best: readonly number[];
    fresh: number;
    pop: number;
    points: number;
    next: string | null;
    close: string | null;
  }
): void {
  ctx.fillStyle = 'rgba(28, 16, 4, 0.55)';
  ctx.fillRect(0, 0, 800, view.height);
  const top = cardTop(view.height);
  paper(ctx, { x: 16, y: top, w: 768, h: opts.done ? 1104 : 960 });
  text(ctx, opts.title, 400, top + 58, 58, INK, 'center', 900);
  text(ctx, opts.sub, 400, top + 118, 34, FADED_INK);
  tallTable(ctx, top + 150, 64, 34, RUNNING_COLUMNS, opts.card, opts.best, opts.fresh, opts.pop);
  if (opts.done) {
    medal(ctx, 196, top + 912, 22, medalFor(opts.card[opts.fresh], HOLES[opts.fresh]));
    text(ctx, `${opts.points} of 27 medal points`, 240, top + 912, 36, INK, 'left');
    if (opts.next) button(ctx, boxesFor(view).cardNext, opts.next, true, 52);
  } else if (opts.close) {
    text(ctx, opts.close, 400, top + 912, 36, FADED_INK);
  }
}

export function drawTallTitle(
  ctx: Ctx,
  view: GolfView,
  t: number,
  points: number,
  bestRound: number,
  selected: string,
  focusBall: number
): void {
  const H = view.height;
  const top = titleTop(H);
  const boxes = boxesFor(view);
  ctx.fillStyle = 'rgba(28, 16, 4, 0.42)';
  ctx.fillRect(0, 0, 800, H);
  for (const [word, y, offset] of [['MINI', 82, 0], ['GOLF', 214, 4]] as const) {
    ctx.save();
    ctx.translate(400, top + y);
    ctx.scale(1.65, 1.65);
    blockTitle(ctx, word, 0, 0, t, offset);
    ctx.restore();
  }

  woodPanel(ctx, { x: 30, y: top + 310, w: 740, h: 430 }, 24, '#f4ead2');
  const best = bestRound ? `Best ${bestRound} (${relative(bestRound - TOTAL_PAR)})` : `Nine holes, par ${TOTAL_PAR}`;
  text(ctx, best, 60, top + 364, 40, INK, 'left', 900);
  medal(ctx, 636, top + 368, 22, points ? 3 : 0);
  text(ctx, `${points}/27`, 740, top + 364, 36, INK, 'right', 900);
  text(ctx, 'Your ball', 400, top + 406, 34, FADED_INK, 'center', 700);
  BALL_SKINS.forEach((skin, i) => {
    const b = boxes.skins[i];
    const cx = b.x + b.w / 2;
    const locked = points < skin.needs;
    ctx.fillStyle = skin.id === selected ? '#2f9a55' : '#e3d3ae';
    rounded(ctx, b, 18);
    ctx.fill();
    if (i === focusBall) {
      ctx.strokeStyle = '#e2493b';
      ctx.lineWidth = 7;
      ctx.stroke();
    }
    drawBallSkin(ctx, cx, b.y + 70, 44, skin, 16, -0.5);
    if (locked) {
      ctx.fillStyle = 'rgba(58, 39, 22, 0.72)';
      ctx.beginPath();
      ctx.arc(cx, b.y + 70, 46, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#fff3d6';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(cx, b.y + 62, 14, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = '#fff3d6';
      ctx.fillRect(cx - 20, b.y + 62, 40, 30);
      medal(ctx, cx - 30, b.y + 152, 15, 3);
      text(ctx, `${skin.needs}`, cx + 18, b.y + 148, 34, INK);
    } else {
      text(ctx, skin.id === selected ? 'In use' : 'Ready', cx, b.y + 148, 34, skin.id === selected ? '#fff' : INK);
    }
  });
  const next = nextSkin(points);
  text(
    ctx,
    next ? `${next.needs - points} medal points to ${next.name}` : 'Every ball unlocked',
    400,
    top + 672,
    34,
    FADED_INK,
    'center',
    700
  );

  button(ctx, boxes.teeOff, 'Tee off', true, 60);
  woodPanel(ctx, { x: 100, y: top + 918, w: 600, h: 72 }, 16);
  text(ctx, 'Drag back, let go to putt', 400, top + 956, 38, INK);
}

export function drawTallRoundEnd(
  ctx: Ctx,
  view: GolfView,
  card: readonly number[],
  best: readonly number[],
  points: number,
  coins: number,
  newBest: boolean,
  unlocked: string | null,
  pop: number
): void {
  const H = view.height;
  const top = endTop(H);
  const row = endRow(H);
  ctx.fillStyle = 'rgba(28, 16, 4, 0.6)';
  ctx.fillRect(0, 0, 800, H);
  paper(ctx, { x: 16, y: top + 8, w: 768, h: 590 + row * 11 });
  const t = totals(card, HOLES);
  const diff = t.strokes - t.par;
  text(ctx, 'Round complete', 400, top + 70, 64, INK, 'center', 900);
  text(
    ctx,
    diff < 0 ? `${-diff} under par` : diff === 0 ? 'Level par' : `${diff} over par`,
    400,
    top + 142,
    50,
    diff <= 0 ? '#2f7a47' : '#a8481f',
    'center',
    900
  );
  tallTable(ctx, top + 186, row, 44, END_COLUMNS, card, best, -1, 1);
  const foot = top + 186 + row * 11;
  medal(ctx, 70, foot + 50, 22, 3);
  text(ctx, `${t.golds} gold`, 104, foot + 48, 44, INK, 'left');
  coin(ctx, 420, foot + 46, 22);
  text(ctx, coins < COIN_CAP ? `${coins} coins` : `Max ${coins} coins`, 456, foot + 48, 44, INK, 'left', 900);
  const next = nextSkin(points);
  const news = unlocked
    ? `New ball unlocked: ${unlocked}!`
    : newBest
      ? 'A new best round!'
      : next
        ? `${next.needs - points} more medal points for ${next.name}`
        : t.holeInOnes
          ? `Every ball unlocked. ${t.holeInOnes} in one!`
          : 'Every ball unlocked';
  ctx.fillStyle = unlocked || newBest ? '#ffe39a' : '#efe2c0';
  rounded(ctx, { x: 40, y: foot + 96, w: 720, h: 136 }, 16);
  ctx.fill();
  ctx.font = sansFont(44, 900);
  const lines = wrap(ctx, news, 680);
  lines.forEach((line, i) => text(ctx, line, 400, foot + 166 + (i - (lines.length - 1) / 2) * 54, 44, INK, 'center', 900));
  // A finished run passes less than one: the button no longer works.
  if (pop >= 1) button(ctx, boxesFor(view).finish, 'Finish', true, 56);
}
