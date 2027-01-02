// The overhead console: both cards, always on screen.

import { blink } from '@/games/shared/fx/comfort';
import { displayFont, monoFont, sansFont } from '@/games/shared/hud/canvasUi';
import { maxPossible, postedScore, scoreSheet } from '../logic/scoring';
import { star } from '../ui/paint';
import type { Ctx } from './camera';

export interface BoardRow {
  name: string;
  rolls: readonly number[];
  /** Frame being bowled, or -1 when it is not this player's turn. */
  frame: number;
}

export interface BoardView {
  rows: BoardRow[];
  /** Shown under a lone card. */
  note: string;
  time: number;
}

const NAME_W = 110;
const CELL_W = 61;
const LAST_W = 83;
const INK = '#fdf1d4';
const DIM = '#c9ac82';
const NUMBER = '#fff6de';
const NOW = '#ffc23d';

const cellX = (f: number): number => NAME_W + f * CELL_W;

function panel(ctx: Ctx): void {
  ctx.fillStyle = '#24120b';
  ctx.fillRect(0, 0, 800, 104);
  ctx.fillStyle = '#3d2012';
  ctx.fillRect(0, 0, 800, 18);
  ctx.fillStyle = '#e8a93c';
  ctx.fillRect(0, 104, 800, 2);
  ctx.fillStyle = '#d2442c';
  ctx.fillRect(0, 106, 800, 2);
}

function row(ctx: Ctx, data: BoardRow, y: number, time: number): void {
  const frames = scoreSheet(data.rolls);
  ctx.fillStyle = data.frame >= 0 ? '#5a2f17' : '#35190d';
  ctx.fillRect(4, y, NAME_W - 8, 40);
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = displayFont(data.name.length > 7 ? 14 : 18, 800);
  ctx.fillText(data.name, NAME_W / 2, y + 21, NAME_W - 14);
  for (let f = 0; f < 10; f++) {
    const frame = frames[f];
    const x = cellX(f);
    const w = f === 9 ? LAST_W : CELL_W;
    ctx.fillStyle = f === data.frame ? '#6d3a1c' : '#3a1d0f';
    ctx.fillRect(x + 1, y, w - 2, 40);
    const boxes = f === 9 ? 3 : 2;
    const box = (w - 2) / boxes;
    ctx.fillStyle = '#4d2915';
    for (let b = 0; b < boxes; b++) ctx.fillRect(x + 1 + b * box + 1, y + 1, box - 2, 19);
    ctx.font = monoFont(20, 700);
    frame.marks.forEach((mark, b) => {
      // A lone strike sits in the right-hand box, as on paper.
      const slot = f < 9 && frame.strike ? 1 : b;
      ctx.fillStyle = mark === 'X' ? '#ff9b45' : mark === '/' ? '#7fe0c9' : INK;
      ctx.fillText(mark, x + 1 + box * (slot + 0.5), y + 11);
    });
    if (frame.total !== null) {
      ctx.fillStyle = INK;
      ctx.fillText(String(frame.total), x + w / 2, y + 31);
    }
    if (f === data.frame) {
      ctx.strokeStyle = `rgba(255,245,220,${blink(0.55 + Math.sin(time * 4) * 0.35, 0.9)})`;
      ctx.lineWidth = 2;
      ctx.strokeRect(x + 2, y + 1, w - 4, 38);
    }
  }
  const total = cellX(9) + LAST_W;
  ctx.fillStyle = '#160a05';
  ctx.fillRect(total + 1, y, 800 - total - 4, 40);
  ctx.fillStyle = INK;
  ctx.font = monoFont(22, 800);
  ctx.fillText(String(postedScore(frames)), total + (800 - total) / 2, y + 21);
  ctx.textBaseline = 'alphabetic';
}

export function drawScoreboard(ctx: Ctx, view: BoardView): void {
  panel(ctx);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = sansFont(15, 900);
  // The frame being bowled has its number lit in gold.
  const now = view.rows.find(r => r.frame >= 0)?.frame;
  for (let f = 0; f < 10; f++) {
    ctx.fillStyle = f === now ? NOW : NUMBER;
    ctx.fillText(String(f + 1), cellX(f) + (f === 9 ? LAST_W : CELL_W) / 2, 10);
  }
  ctx.fillStyle = NUMBER;
  ctx.fillText('TOTAL', (cellX(9) + LAST_W + 800) / 2, 10);
  ctx.textBaseline = 'alphabetic';
  view.rows.forEach((r, i) => row(ctx, r, 19 + i * 43, view.time));
  if (view.rows.length === 1) {
    ctx.fillStyle = '#35190d';
    ctx.fillRect(4, 62, 792, 39);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = DIM;
    ctx.font = sansFont(19, 700);
    ctx.fillText(view.note, 18, 82, 540);
    ctx.textAlign = 'right';
    ctx.fillStyle = INK;
    ctx.fillText(`Best possible ${maxPossible(view.rows[0].rolls)}`, 782, 82);
    ctx.textBaseline = 'alphabetic';
  }
  ctx.textAlign = 'left';
}

export interface TrickView {
  number: number;
  name: string;
  hint: string;
  /** Balls already thrown at it. */
  used: number;
  attempts: number;
  stars: number;
}

/** The console in trick shots: which one, the advice and the balls left. */
export function drawTrickBoard(ctx: Ctx, view: TrickView): void {
  panel(ctx);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = displayFont(30, 900);
  ctx.fillText(`${view.number}. ${view.name}`, 22, 34, 480);
  ctx.fillStyle = DIM;
  ctx.font = sansFont(20, 700);
  ctx.fillText(view.hint, 22, 76, 480);
  ctx.textAlign = 'center';
  ctx.font = sansFont(15, 700);
  ctx.fillText('BALLS', 590, 24);
  ctx.fillText('BEST', 720, 24);
  for (let i = 0; i < view.attempts; i++) {
    ctx.fillStyle = i < view.used ? 'rgba(255,240,215,0.16)' : '#e0662a';
    ctx.beginPath();
    ctx.arc(550 + i * 40, 62, 15, 0, Math.PI * 2);
    ctx.fill();
  }
  for (let i = 0; i < 3; i++) star(ctx, 684 + i * 36, 62, 15, i < view.stars ? '#fff0b3' : 'rgba(255,240,215,0.18)');
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
}
