// Menus and HUD: painted wooden tags and a paper scorecard.

import { sansFont } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { BALL_SKINS } from '../content/balls';
import { HOLES, TOTAL_PAR } from '../content/holes';
import { COIN_CAP, MEDAL_NAMES, medalFor, relative, totals, type Medal } from '../logic/scoring';
import { drawBallSkin } from './scene';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
export const INK = '#3a2716';
export const FADED_INK = '#7d5a35';
const PAPER = '#fbf3dc';
/** Coloured inks that high contrast writes in full ink instead. */
const SOFT_INKS = new Set([FADED_INK, '#7d4e25', '#8a6410', '#526070', '#2f7a47', '#a8481f']);

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const inBox = (p: { x: number; y: number }, b: Box): boolean =>
  p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;

export const rounded = (ctx: Ctx, b: Box, r: number) => {
  ctx.beginPath();
  ctx.roundRect(b.x, b.y, b.w, b.h, r);
};

export function text(
  ctx: Ctx,
  value: string,
  x: number,
  y: number,
  size: number,
  color: string,
  align: CanvasTextAlign = 'center',
  weight = 800
): void {
  ctx.font = sansFont(size, weight);
  // In high contrast faded lettering turns full ink rather than taking the
  // black rim that light words get, which muddies it on paper.
  ctx.fillStyle = SOFT_INKS.has(color) && getPlayerSettings().highContrast ? INK : color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

export function woodPanel(ctx: Ctx, b: Box, r = 12, face = '#c98f52'): void {
  ctx.fillStyle = 'rgba(30, 14, 0, 0.3)';
  rounded(ctx, { x: b.x + 4, y: b.y + 6, w: b.w, h: b.h }, r);
  ctx.fill();
  ctx.fillStyle = '#7d4e25';
  rounded(ctx, b, r);
  ctx.fill();
  // The tags' lettering is dark, so high contrast paints every tag pale.
  ctx.fillStyle = getPlayerSettings().highContrast ? '#f4ead2' : face;
  rounded(ctx, { x: b.x + 3, y: b.y + 3, w: b.w - 6, h: b.h - 6 }, r - 3);
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.strokeStyle = 'rgba(120, 66, 22, 0.28)';
  ctx.lineWidth = 1.5;
  for (let y = b.y + 9; y < b.y + b.h; y += 9) {
    ctx.beginPath();
    ctx.moveTo(b.x, y);
    ctx.bezierCurveTo(b.x + b.w * 0.33, y - 4, b.x + b.w * 0.66, y + 4, b.x + b.w, y - 1);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255, 236, 200, 0.28)';
  ctx.fillRect(b.x, b.y, b.w, 7);
  ctx.restore();
}

export function button(ctx: Ctx, b: Box, label: string, focused: boolean, size = 24): void {
  ctx.fillStyle = 'rgba(30, 14, 0, 0.35)';
  rounded(ctx, { x: b.x, y: b.y + 6, w: b.w, h: b.h }, 14);
  ctx.fill();
  ctx.fillStyle = focused ? '#e2493b' : '#f4ead2';
  rounded(ctx, b, 14);
  ctx.fill();
  ctx.lineWidth = focused ? 4 : 2;
  ctx.strokeStyle = focused ? '#ffffff' : '#8a6a42';
  ctx.stroke();
  text(ctx, label, b.x + b.w / 2, b.y + b.h / 2 + 1, size, focused ? '#ffffff' : INK, 'center', 900);
}

export function coin(ctx: Ctx, x: number, y: number, r: number): void {
  ctx.fillStyle = '#b8861c';
  ctx.beginPath();
  ctx.arc(x, y + 1.5, r, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#f0b429';
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#b8861c';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.45, 0, TAU);
  ctx.fill();
}

const MEDAL_FACE = ['', '#d08a4f', '#d5dbe4', '#f6c945'] as const;

/** A medal with its initial, so the metal never depends on colour. */
export function medal(ctx: Ctx, x: number, y: number, r: number, m: Medal): void {
  if (!m) {
    ctx.strokeStyle = 'rgba(58, 39, 22, 0.35)';
    ctx.lineWidth = 2;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    return;
  }
  ctx.fillStyle = '#c4372c';
  ctx.beginPath();
  ctx.moveTo(x - r * 0.75, y - r * 1.55);
  ctx.lineTo(x - r * 0.1, y - r * 0.4);
  ctx.lineTo(x + r * 0.1, y - r * 0.4);
  ctx.lineTo(x + r * 0.75, y - r * 1.55);
  ctx.lineTo(x + r * 0.2, y - r * 1.55);
  ctx.lineTo(x, y - r * 1.1);
  ctx.lineTo(x - r * 0.2, y - r * 1.55);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(40, 20, 0, 0.3)';
  ctx.beginPath();
  ctx.arc(x + 1.5, y + 2, r, 0, TAU);
  ctx.fill();
  ctx.fillStyle = MEDAL_FACE[m];
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = 'rgba(58, 39, 22, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.72, 0, TAU);
  ctx.stroke();
  text(ctx, MEDAL_NAMES[m][0], x, y + 1, Math.round(r * 1.05), INK, 'center', 900);
}

export const HUD_CARD_BUTTON: Box = { x: 468, y: 8, w: 54, h: 46 };

export function drawHud(
  ctx: Ctx,
  hole: number,
  strokes: number,
  diff: number,
  coins: number
): void {
  const h = HOLES[hole];
  woodPanel(ctx, { x: 8, y: 6, w: 334, h: 50 });
  ctx.fillStyle = '#e2493b';
  ctx.beginPath();
  ctx.arc(34, 31, 18, 0, TAU);
  ctx.fill();
  text(ctx, `${hole + 1}`, 34, 32, 23, '#fff', 'center', 900);
  text(ctx, h.name, 60, 32, 22, INK, 'left', 900);
  ctx.fillStyle = PAPER;
  rounded(ctx, { x: 262, y: 17, w: 70, h: 29 }, 8);
  ctx.fill();
  text(ctx, `Par ${h.par}`, 297, 32, 20, INK);

  woodPanel(ctx, { x: 350, y: 6, w: 110, h: 50 }, 12, '#f4ead2');
  text(ctx, 'Shot', 362, 32, 20, '#7d5a35', 'left', 700);
  text(ctx, `${strokes}`, 440, 32, 32, INK, 'right', 900);

  woodPanel(ctx, HUD_CARD_BUTTON, 12, '#f4ead2');
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.strokeRect(482, 19, 26, 24);
  ctx.beginPath();
  for (const y of [27, 35]) {
    ctx.moveTo(482, y);
    ctx.lineTo(508, y);
  }
  ctx.moveTo(491, 19);
  ctx.lineTo(491, 43);
  ctx.stroke();

  woodPanel(ctx, { x: 530, y: 6, w: 262, h: 50 });
  text(ctx, 'Round', 546, 32, 20, INK, 'left', 700);
  text(ctx, relative(diff), 650, 32, 28, INK, 'center', 900);
  coin(ctx, 696, 31, 11);
  text(ctx, `${coins}`, 713, 32, 22, INK, 'left', 900);
}

export function banner(ctx: Ctx, title: string, sub: string, y: number, alpha: number): void {
  if (alpha <= 0) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, alpha);
  ctx.font = sansFont(34, 900);
  const tw = ctx.measureText(title).width;
  ctx.font = sansFont(21, 700);
  const sw = ctx.measureText(sub).width;
  const w = Math.min(720, Math.max(tw, sw) + 60);
  const b = { x: 400 - w / 2, y: y - 40, w, h: sub ? 84 : 58 };
  woodPanel(ctx, b, 16, '#f4ead2');
  text(ctx, title, 400, b.y + 29, 34, INK, 'center', 900);
  if (sub) text(ctx, sub, 400, b.y + 61, 21, '#7d4e25', 'center', 700);
  ctx.restore();
}

/** Classic scorecard marks: circles under par, squares over. */
export function scoreMark(ctx: Ctx, x: number, y: number, strokes: number, par: number, size = 24, ring = 1): void {
  const d = strokes - par;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(ring, ring);
  ctx.translate(-x, -y);
  ctx.strokeStyle = d < 0 ? '#c4372c' : '#2a5f9e';
  ctx.lineWidth = 2.5;
  if (d < 0) {
    ctx.beginPath();
    ctx.arc(x, y, 17, 0, TAU);
    ctx.stroke();
    if (d < -1 || strokes === 1) {
      ctx.beginPath();
      ctx.arc(x, y, 21, 0, TAU);
      ctx.stroke();
    }
  } else if (d > 0) {
    ctx.strokeRect(x - 16, y - 16, 32, 32);
    if (d > 1) ctx.strokeRect(x - 20, y - 20, 40, 40);
  }
  ctx.restore();
  text(ctx, `${strokes}`, x, y + 1, size, INK, 'center', 900);
}

/** The nine-column card. `fresh` is the hole just written, popping in. */
export function scoreTable(
  ctx: Ctx,
  top: number,
  card: readonly number[],
  best: readonly number[],
  fresh: number,
  pop: number
): void {
  const x0 = 46;
  const label = 76;
  const col = 63;
  const colX = (i: number) => x0 + label + col * i + col / 2;
  ctx.fillStyle = '#2f7a47';
  ctx.fillRect(x0, top, label + col * 10, 34);
  text(ctx, 'Hole', x0 + 10, top + 18, 20, '#fff', 'left');
  text(ctx, 'Par', x0 + 10, top + 50, 20, INK, 'left');
  text(ctx, 'Gold', x0 + 10, top + 76, 20, '#8a6410', 'left', 900);
  text(ctx, 'Silver', x0 + 10, top + 102, 20, '#526070', 'left', 900);
  text(ctx, 'You', x0 + 10, top + 143, 20, INK, 'left');
  text(ctx, 'Best', x0 + 10, top + 185, 20, '#7d5a35', 'left', 700);
  for (let i = 0; i < 9; i++) {
    text(ctx, `${i + 1}`, colX(i), top + 18, 20, '#fff');
    text(ctx, `${HOLES[i].par}`, colX(i), top + 50, 20, INK);
    text(ctx, `${HOLES[i].gold}`, colX(i), top + 76, 20, '#8a6410', 'center', 900);
    text(ctx, `${HOLES[i].silver}`, colX(i), top + 102, 20, '#526070', 'center', 900);
    if (card[i]) {
      ctx.save();
      if (i === fresh && pop < 1) {
        const s = 1 + (1 - pop) * 1.4;
        ctx.translate(colX(i), top + 143);
        ctx.scale(s, s);
        ctx.translate(-colX(i), -(top + 143));
        ctx.globalAlpha = Math.min(1, pop * 2);
      }
      scoreMark(ctx, colX(i), top + 143, card[i], HOLES[i].par);
      ctx.restore();
    }
    text(ctx, best[i] ? `${best[i]}` : '-', colX(i), top + 185, 20, '#7d5a35', 'center', 700);
    medal(ctx, colX(i), top + 224, 15, card[i] ? medalFor(card[i], HOLES[i]) : 0);
  }
  const t = totals(card, HOLES);
  text(ctx, 'Total', colX(9), top + 18, 20, '#fff');
  text(ctx, `${TOTAL_PAR}`, colX(9), top + 50, 20, INK);
  text(ctx, `${HOLES.reduce((sum, h) => sum + h.gold, 0)}`, colX(9), top + 76, 20, '#8a6410', 'center', 900);
  text(ctx, `${HOLES.reduce((sum, h) => sum + h.silver, 0)}`, colX(9), top + 102, 20, '#526070', 'center', 900);
  text(ctx, t.strokes ? `${t.strokes}` : '-', colX(9), top + 143, 28, INK, 'center', 900);
  ctx.strokeStyle = 'rgba(58, 39, 22, 0.28)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const y of [117, 169, 201]) {
    ctx.moveTo(x0, top + y);
    ctx.lineTo(x0 + label + col * 10, top + y);
  }
  for (let i = 0; i <= 10; i++) {
    ctx.moveTo(x0 + label + col * i, top);
    ctx.lineTo(x0 + label + col * i, top + 244);
  }
  ctx.stroke();
}

export function paper(ctx: Ctx, b: Box): void {
  ctx.fillStyle = 'rgba(20, 10, 0, 0.45)';
  rounded(ctx, { x: b.x + 8, y: b.y + 12, w: b.w, h: b.h }, 14);
  ctx.fill();
  ctx.fillStyle = PAPER;
  rounded(ctx, b, 14);
  ctx.fill();
  ctx.strokeStyle = '#c9a86f';
  ctx.lineWidth = 3;
  rounded(ctx, { x: b.x + 8, y: b.y + 8, w: b.w - 16, h: b.h - 16 }, 9);
  ctx.stroke();
}

export const CARD_NEXT: Box = { x: 270, y: 492, w: 260, h: 58 };

export function nextSkin(points: number): { name: string; needs: number } | null {
  return BALL_SKINS.find(s => s.needs > points) ?? null;
}

export const SKIN_BOXES: Box[] = BALL_SKINS.map((_, i) => ({ x: 176 + i * 92, y: 318, w: 80, h: 92 }));
export const TEE_OFF: Box = { x: 260, y: 462, w: 280, h: 68 };

/** The title lettering: one painted toy block per letter. */
export function blockTitle(ctx: Ctx, word: string, cx: number, y: number, t: number, offset: number): void {
  const colors = ['#e2493b', '#2f7de1', '#f2a41f', '#2f9a55', '#9b5cd0'];
  const size = 62;
  const gap = 8;
  const x0 = cx - (word.length * (size + gap) - gap) / 2;
  for (let i = 0; i < word.length; i++) {
    const bob = Math.sin(t * 2 + (i + offset) * 0.7) * 3;
    const x = x0 + i * (size + gap);
    ctx.save();
    ctx.translate(x + size / 2, y + bob);
    ctx.rotate(Math.sin((i + offset) * 2.7) * 0.07);
    ctx.fillStyle = 'rgba(20, 10, 0, 0.35)';
    ctx.fillRect(-size / 2 + 8, -size / 2 + 10, size, size);
    ctx.fillStyle = colors[(i + offset) % colors.length];
    ctx.fillRect(-size / 2, -size / 2, size, size);
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fillRect(-size / 2, -size / 2, size, 8);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(-size / 2, size / 2 - 8, size, 8);
    text(ctx, word[i], 0, 2, 44, '#fff8e8', 'center', 900);
    ctx.restore();
  }
}

export function drawTitle(
  ctx: Ctx,
  t: number,
  points: number,
  bestRound: number,
  selected: string,
  focusBall: number,
  touch: boolean
): void {
  ctx.fillStyle = 'rgba(28, 16, 4, 0.42)';
  ctx.fillRect(0, 0, 800, 600);
  blockTitle(ctx, 'MINI', 400, 84, t, 0);
  blockTitle(ctx, 'GOLF', 400, 166, t, 4);

  woodPanel(ctx, { x: 148, y: 226, w: 504, h: 208 }, 18, '#f4ead2');
  const best = bestRound ? `Best ${bestRound} (${relative(bestRound - TOTAL_PAR)})` : `Nine holes, par ${TOTAL_PAR}`;
  text(ctx, best, 176, 256, 22, INK, 'left', 900);
  medal(ctx, 540, 262, 14, points ? 3 : 0);
  text(ctx, `${points}/27`, 626, 258, 22, INK, 'right', 900);
  text(ctx, 'Your ball', 400, 294, 20, '#7d5a35', 'center', 700);
  BALL_SKINS.forEach((skin, i) => {
    const b = SKIN_BOXES[i];
    const locked = points < skin.needs;
    ctx.fillStyle = skin.id === selected ? '#2f9a55' : '#e3d3ae';
    rounded(ctx, b, 12);
    ctx.fill();
    if (i === focusBall) {
      ctx.strokeStyle = '#e2493b';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    drawBallSkin(ctx, b.x + 40, b.y + 36, 22, skin, 8, -0.5);
    if (locked) {
      ctx.fillStyle = 'rgba(58, 39, 22, 0.72)';
      ctx.beginPath();
      ctx.arc(b.x + 40, b.y + 36, 23, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#fff3d6';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(b.x + 40, b.y + 32, 7, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = '#fff3d6';
      ctx.fillRect(b.x + 30, b.y + 32, 20, 15);
      text(ctx, `${skin.needs}`, b.x + 50, b.y + 76, 20, INK);
      medal(ctx, b.x + 24, b.y + 78, 8, 3);
    } else {
      text(ctx, skin.id === selected ? 'In use' : 'Ready', b.x + 40, b.y + 76, 20, skin.id === selected ? '#fff' : INK);
    }
  });

  button(ctx, TEE_OFF, 'Tee off', true, 32);
  const how = touch ? 'Drag back, let go to putt' : 'Drag back and release, or arrows + Space';
  woodPanel(ctx, { x: 160, y: 546, w: 480, h: 40 }, 10);
  text(ctx, how, 400, 567, 20, INK);
}

export const FINISH: Box = { x: 280, y: 508, w: 240, h: 58 };

export function drawRoundEnd(
  ctx: Ctx,
  card: readonly number[],
  best: readonly number[],
  points: number,
  coins: number,
  newBest: boolean,
  unlocked: string | null,
  pop: number
): void {
  ctx.fillStyle = 'rgba(28, 16, 4, 0.55)';
  ctx.fillRect(0, 0, 800, 600);
  paper(ctx, { x: 24, y: 20, w: 752, h: 560 });
  const t = totals(card, HOLES);
  const diff = t.strokes - t.par;
  text(ctx, 'Round complete', 400, 62, 36, INK, 'center', 900);
  text(
    ctx,
    diff < 0 ? `${-diff} under par` : diff === 0 ? 'Level par' : `${diff} over par`,
    400,
    108,
    28,
    diff <= 0 ? '#2f7a47' : '#a8481f',
    'center',
    900
  );
  scoreTable(ctx, 132, card, best, -1, 1);
  const lineY = 400;
  medal(ctx, 90, lineY + 6, 18, 3);
  text(ctx, `${t.golds} gold`, 118, lineY + 6, 22, INK, 'left');
  text(ctx, t.holeInOnes ? `${t.holeInOnes} ${t.holeInOnes === 1 ? 'hole' : 'holes'} in one` : `${t.birdies} holes under par`, 330, lineY + 6, 22, INK, 'center');
  coin(ctx, 532, lineY + 5, 13);
  text(ctx, coins < COIN_CAP ? `${coins} coins` : `Max ${coins} coins`, 554, lineY + 6, 24, INK, 'left', 900);
  const next = nextSkin(points);
  const news = unlocked
    ? `New ball unlocked: ${unlocked}!`
    : newBest
      ? 'A new best round!'
      : next
        ? `${next.needs - points} more medal points for ${next.name}`
        : 'Every ball unlocked';
  ctx.fillStyle = unlocked || newBest ? '#ffe39a' : '#efe2c0';
  rounded(ctx, { x: 120, y: 434, w: 560, h: 52 }, 12);
  ctx.fill();
  text(ctx, news, 400, 461, 23, INK, 'center', 900);
  // A finished run passes less than one: the button no longer works.
  if (pop >= 1) button(ctx, FINISH, 'Finish', true, 28);
}
