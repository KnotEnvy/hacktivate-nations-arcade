// Menu furniture in the Rustline style: riveted plates, stencil headings and
// icons drawn as paths.

import { VIEW_W } from '../core/constants';
import { displayFont, monoFont, sansFont } from '@/games/shared/hud/canvasUi';
import { plate } from '../render/hud';
import { ALLY, AMBER, BONE, INK, SODIUM } from '../render/palette';
import { gear } from '../render/shots';
import type { Item } from './menu';

type Ctx = CanvasRenderingContext2D;

export const MUTED = '#d9b7a4';
export const EDGE = '#8a4a2e';

export function panel(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  plate(ctx, x, y, w, h, EDGE, 'rgba(16,9,9,0.88)');
}

/** The frame shared by every focusable thing. */
export function frame(ctx: Ctx, item: Pick<Item, 'x' | 'y' | 'w' | 'h' | 'disabled'>, focused: boolean): void {
  const { x, y, w, h } = item;
  plate(ctx, x, y, w, h, focused ? BONE : EDGE, focused ? 'rgba(74,30,18,0.96)' : 'rgba(20,11,11,0.92)');
  if (focused) {
    plate(ctx, x + 3, y + 3, w - 6, h - 6, SODIUM, 'rgba(0,0,0,0)');
    // A pointer, so focus never rests on colour alone.
    ctx.fillStyle = BONE;
    ctx.beginPath();
    ctx.moveTo(x - 12, y + h / 2 - 8);
    ctx.lineTo(x - 2, y + h / 2);
    ctx.lineTo(x - 12, y + h / 2 + 8);
    ctx.closePath();
    ctx.fill();
  }
}

export function lock(ctx: Ctx, x: number, y: number, color: string = MUTED): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(x, y - 3, 5, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fillRect(x - 8, y - 3, 16, 12);
  ctx.fillStyle = INK;
  ctx.fillRect(x - 1.5, y, 3, 6);
}

export function tick(ctx: Ctx, x: number, y: number, color: string = ALLY): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x - 6, y);
  ctx.lineTo(x - 1, y + 5);
  ctx.lineTo(x + 8, y - 6);
  ctx.stroke();
}

export function scrapCount(ctx: Ctx, x: number, y: number, amount: number, align: 'left' | 'right' = 'right'): void {
  const text = String(amount);
  ctx.font = monoFont(24, 800);
  const w = ctx.measureText(text).width;
  const left = align === 'right' ? x - w - 28 : x;
  gear(ctx, left + 10, y - 8, 10, 0, AMBER);
  ctx.textAlign = 'left';
  ctx.fillStyle = AMBER;
  ctx.fillText(text, left + 28, y);
}

export interface ButtonOptions {
  sub?: string;
  disabled?: boolean;
  locked?: boolean;
  checked?: boolean;
  center?: boolean;
  size?: number;
}

export function button(
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  label: string,
  options: ButtonOptions = {}
): Item {
  const item: Item = {
    id,
    x,
    y,
    w,
    h,
    disabled: options.disabled,
    draw(ctx, focused) {
      frame(ctx, item, focused);
      const dim = options.disabled;
      const tx = options.center ? x + w / 2 : x + 16;
      ctx.textAlign = options.center ? 'center' : 'left';
      ctx.font = displayFont(options.size ?? 22);
      ctx.fillStyle = dim ? '#a98f84' : BONE;
      const labelY = options.sub ? y + h / 2 - 4 : y + h / 2 + 8;
      ctx.fillText(label, tx, labelY);
      if (options.sub) {
        ctx.font = sansFont(20, 600);
        ctx.fillStyle = dim ? '#a98f84' : MUTED;
        ctx.fillText(options.sub, tx, y + h / 2 + 24);
      }
      if (options.locked) lock(ctx, x + w - 22, y + h / 2);
      if (options.checked !== undefined) {
        ctx.strokeStyle = BONE;
        ctx.lineWidth = 2;
        ctx.strokeRect(x + w - 34, y + h / 2 - 10, 20, 20);
        if (options.checked) tick(ctx, x + w - 25, y + h / 2);
      }
    },
  };
  return item;
}

export function heading(ctx: Ctx, title: string, y = 56): void {
  ctx.textAlign = 'center';
  ctx.font = displayFont(34);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6;
  ctx.strokeText(title, VIEW_W / 2, y);
  ctx.fillStyle = BONE;
  ctx.fillText(title, VIEW_W / 2, y);
  const w = ctx.measureText(title).width + 40;
  // A short length of rail under the words.
  ctx.fillStyle = SODIUM;
  ctx.fillRect(VIEW_W / 2 - w / 2, y + 12, w, 2);
  ctx.fillRect(VIEW_W / 2 - w / 2, y + 19, w, 2);
  for (let x = VIEW_W / 2 - w / 2 + 6; x < VIEW_W / 2 + w / 2; x += 14) ctx.fillRect(x, y + 10, 4, 13);
}

export function footer(ctx: Ctx, text: string): void {
  ctx.textAlign = 'center';
  ctx.font = sansFont(20, 700);
  ctx.fillStyle = INK;
  ctx.fillRect(0, 568, VIEW_W, 32);
  ctx.fillStyle = MUTED;
  ctx.fillText(text, VIEW_W / 2, 591);
}

/** Splits prose to fit a width. */
export function wrap(ctx: Ctx, text: string, x: number, y: number, width: number, lineHeight = 25): number {
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      ctx.fillText(line, x, y);
      y += lineHeight;
      line = word;
    } else {
      line = next;
    }
  }
  ctx.fillText(line, x, y);
  return y + lineHeight;
}
