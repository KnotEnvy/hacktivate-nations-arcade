// The console of an upright phone: the same two cards with figures a 320 px
// screen can read (28 units and up).

import { blink } from '@/games/shared/fx/comfort';
import { displayFont, monoFont, sansFont } from '@/games/shared/hud/canvasUi';
import { maxPossible, postedScore, scoreSheet } from '../logic/scoring';
import { star } from '../ui/paint';
import type { Ctx } from './camera';
import type { BoardRow, BoardView, TrickView } from './scoreboard';

const NAME_W = 84;
const CELL_W = 62;
const LAST_W = 90;
const ROW_H = 76;
const HEAD_H = 36;
const INK = '#fdf1d4';
const DIM = '#d5bb92';
const NUMBER = '#fff6de';
const NOW = '#ffc23d';

const cellX = (f: number): number => NAME_W + f * CELL_W;

function panel(ctx: Ctx, height: number): void {
  ctx.fillStyle = '#24120b';
  ctx.fillRect(0, 0, 800, height);
  ctx.fillStyle = '#3d2012';
  ctx.fillRect(0, 0, 800, HEAD_H - 4);
  ctx.fillStyle = '#e8a93c';
  ctx.fillRect(0, height - 6, 800, 3);
  ctx.fillStyle = '#d2442c';
  ctx.fillRect(0, height - 3, 800, 3);
}

function row(ctx: Ctx, data: BoardRow, y: number, time: number): void {
  const frames = scoreSheet(data.rolls);
  const h = ROW_H - 4;
  ctx.fillStyle = data.frame >= 0 ? '#5a2f17' : '#35190d';
  ctx.fillRect(3, y, NAME_W - 6, h);
  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = displayFont(28, 800);
  ctx.fillText(data.name, NAME_W / 2, y + h / 2, NAME_W - 10);
  for (let f = 0; f < 10; f++) {
    const frame = frames[f];
    const x = cellX(f);
    const w = f === 9 ? LAST_W : CELL_W;
    ctx.fillStyle = f === data.frame ? '#6d3a1c' : '#3a1d0f';
    ctx.fillRect(x + 1, y, w - 2, h);
    const boxes = f === 9 ? 3 : 2;
    const box = (w - 2) / boxes;
    ctx.fillStyle = '#4d2915';
    for (let b = 0; b < boxes; b++) ctx.fillRect(x + 1 + b * box + 1, y + 1, box - 2, 34);
    ctx.font = monoFont(30, 800);
    frame.marks.forEach((mark, b) => {
      const slot = f < 9 && frame.strike ? 1 : b;
      ctx.fillStyle = mark === 'X' ? '#ff9b45' : mark === '/' ? '#7fe0c9' : INK;
      ctx.fillText(mark, x + 1 + box * (slot + 0.5), y + 19);
    });
    if (frame.total !== null) {
      ctx.font = monoFont(28, 700);
      ctx.fillStyle = INK;
      ctx.fillText(String(frame.total), x + w / 2, y + 54, w - 4);
    }
    if (f === data.frame) {
      ctx.strokeStyle = `rgba(255,245,220,${blink(0.6 + Math.sin(time * 4) * 0.35, 0.9)})`;
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 2.5, y + 1.5, w - 5, h - 3);
    }
  }
  const total = cellX(9) + LAST_W;
  ctx.fillStyle = '#160a05';
  ctx.fillRect(total + 1, y, 800 - total - 4, h);
  ctx.fillStyle = INK;
  ctx.font = monoFont(32, 800);
  ctx.fillText(String(postedScore(frames)), total + (800 - total) / 2, y + h / 2, 800 - total - 8);
  ctx.textBaseline = 'alphabetic';
}

export function drawTallScoreboard(ctx: Ctx, view: BoardView, height: number): void {
  panel(ctx, height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = sansFont(30, 900);
  // The frame being bowled has its number lit in gold.
  const now = view.rows.find(r => r.frame >= 0)?.frame;
  for (let f = 0; f < 10; f++) {
    ctx.fillStyle = f === now ? NOW : NUMBER;
    ctx.fillText(String(f + 1), cellX(f) + (f === 9 ? LAST_W : CELL_W) / 2, 17);
  }
  view.rows.forEach((r, i) => row(ctx, r, HEAD_H + i * ROW_H, view.time));
  if (view.rows.length === 1) {
    const y = HEAD_H + ROW_H;
    ctx.fillStyle = '#35190d';
    ctx.fillRect(3, y, 794, 44);
    ctx.textBaseline = 'middle';
    ctx.font = sansFont(28, 700);
    ctx.textAlign = 'left';
    ctx.fillStyle = DIM;
    // The lane's advice is long; the pattern's name says which one it is.
    ctx.fillText(view.note.split('.')[0], 14, y + 23, 490);
    ctx.textAlign = 'right';
    ctx.fillStyle = INK;
    ctx.fillText(`Max ${maxPossible(view.rows[0].rolls)}`, 786, y + 23);
    ctx.textBaseline = 'alphabetic';
  }
  ctx.textAlign = 'left';
}

/** Trick shots: which one, the advice and the balls left. */
export function drawTallTrickBoard(ctx: Ctx, view: TrickView, height: number): void {
  panel(ctx, height);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = displayFont(36, 900);
  ctx.fillText(`${view.number}. ${view.name}`, 16, 22, 768);
  ctx.fillStyle = DIM;
  ctx.font = sansFont(28, 700);
  const words = view.hint.split(' ');
  const lines = [''];
  for (const word of words) {
    const next = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
    if ((ctx.measureText(next)?.width ?? 0) > 760 && lines[lines.length - 1]) lines.push(word);
    else lines[lines.length - 1] = next;
  }
  lines.slice(0, 2).forEach((line, i) => ctx.fillText(line, 16, 60 + i * 34, 768));
  const y = height - 34;
  ctx.fillStyle = INK;
  ctx.fillText('BALLS', 16, y);
  for (let i = 0; i < view.attempts; i++) {
    ctx.fillStyle = i < view.used ? 'rgba(255,240,215,0.16)' : '#e0662a';
    ctx.beginPath();
    ctx.arc(140 + i * 46, y, 17, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = INK;
  ctx.textAlign = 'right';
  ctx.fillText('BEST', 640, y);
  for (let i = 0; i < 3; i++) star(ctx, 682 + i * 46, y, 19, i < view.stars ? '#fff0b3' : 'rgba(255,240,215,0.18)');
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
}
