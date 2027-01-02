// Buttons that work the same from arrows, a gamepad, a mouse or a finger.

import {
  displayFont,
  INK,
  roundRect,
  sansFont,
  sign,
  text,
  type Ctx,
} from '../render/kit';
import type { Intent } from './input';

export interface Button {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label?: string;
  sub?: string;
  size?: number;
  /** Chosen option of a set. */
  on?: boolean;
  disabled?: boolean;
  primary?: boolean;
  /** Draw the face yourself; the focus frame is still added. */
  paint?: (ctx: Ctx, focused: boolean) => void;
  act: () => void;
}

export type MenuSound = 'move' | 'pick' | 'back';

export class Menu {
  private focus = '';

  constructor(private readonly sound: (s: MenuSound) => void) {}

  focusOn(id: string): void {
    this.focus = id;
  }

  get focused(): string {
    return this.focus;
  }

  update(intent: Intent, buttons: readonly Button[]): void {
    const usable = buttons.filter(b => !b.disabled);
    if (!usable.length) return;
    let current = usable.find(b => b.id === this.focus);
    if (!current) {
      current = usable.find(b => b.primary) ?? usable[0];
      this.focus = current.id;
    }

    const at = intent.tap ?? intent.hover;
    if (at) {
      const under = usable.find(
        b =>
          at.x >= b.x && at.x <= b.x + b.w && at.y >= b.y && at.y <= b.y + b.h
      );
      if (under) {
        if (under.id !== this.focus && !intent.tap) this.sound('move');
        this.focus = under.id;
        if (intent.tap) {
          this.sound('pick');
          under.act();
        }
        return;
      }
    }

    const dx = (intent.right ? 1 : 0) - (intent.left ? 1 : 0);
    const dy = (intent.down ? 1 : 0) - (intent.up ? 1 : 0);
    if (dx || dy) {
      const next = neighbour(current, usable, dx, dx ? 0 : dy);
      if (next) {
        this.focus = next.id;
        this.sound('move');
      }
      return;
    }
    if (intent.confirm) {
      this.sound('pick');
      current.act();
    }
  }

  draw(ctx: Ctx, buttons: readonly Button[]): void {
    for (const b of buttons) {
      const focused = b.id === this.focus && !b.disabled;
      if (b.paint) b.paint(ctx, focused);
      else face(ctx, b, focused);
      if (focused) {
        roundRect(ctx, b.x - 4, b.y - 4, b.w + 8, b.h + 8, 13);
        ctx.strokeStyle = INK.outline;
        ctx.lineWidth = 6;
        ctx.stroke();
        ctx.strokeStyle = INK.you;
        ctx.lineWidth = 3;
        ctx.stroke();
      }
      if (b.on) tickBadge(ctx, b.x + b.w - 3, b.y + 3);
    }
  }
}

function face(ctx: Ctx, b: Button, focused: boolean): void {
  ctx.globalAlpha = b.disabled ? 0.42 : 1;
  const fill = b.primary
    ? '#f3ead7'
    : b.on
      ? '#2b4a80'
      : focused
        ? 'rgba(30, 52, 92, 0.97)'
        : 'rgba(11, 23, 48, 0.93)';
  sign(ctx, b.x, b.y, b.w, b.h, {
    fill,
    rule: b.primary ? 'rgba(11, 23, 48, 0.45)' : undefined,
  });
  const color = b.primary ? INK.navy : INK.cream;
  const size = b.size ?? 22;
  const cy = b.y + b.h / 2;
  if (b.label) {
    text(ctx, b.label, b.x + b.w / 2, b.sub ? cy - 11 : cy + 1, {
      font: displayFont(size, 700),
      color,
      max: b.w - 20,
    });
  }
  if (b.sub) {
    // Buttons laid out for an upright phone are lettered bigger all through.
    const small = size >= 28 ? 28 : 20;
    text(ctx, b.sub, b.x + b.w / 2, cy + size / 2 + 4 + (small - 20) / 2, {
      font: sansFont(small, 700),
      color: b.primary ? '#3b4a6b' : INK.creamDim,
      max: b.w - 20,
    });
  }
  ctx.globalAlpha = 1;
}

/**
 * Never by colour alone: the chosen one carries a tick. It sits on the corner,
 * over the frame, so it never covers a word.
 */
export function tickBadge(ctx: Ctx, x: number, y: number): void {
  ctx.beginPath();
  ctx.arc(x, y, 11, 0, Math.PI * 2);
  ctx.fillStyle = INK.you;
  ctx.fill();
  ctx.strokeStyle = INK.outline;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = INK.navy;
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 5, y);
  ctx.lineTo(x - 1.5, y + 3.5);
  ctx.lineTo(x + 5, y - 3.5);
  ctx.stroke();
}

/** The nearest button in the arrow's direction. */
function neighbour(
  from: Button,
  all: readonly Button[],
  dx: number,
  dy: number
): Button | null {
  const cx = from.x + from.w / 2;
  const cy = from.y + from.h / 2;
  let best: Button | null = null;
  let bestScore = Infinity;
  for (const b of all) {
    if (b === from) continue;
    const vx = b.x + b.w / 2 - cx;
    const vy = b.y + b.h / 2 - cy;
    const along = vx * dx + vy * dy;
    if (along < 4) continue;
    const across = Math.abs(dx ? vy : vx);
    const score = along + across * 2.5;
    if (score < bestScore) {
      bestScore = score;
      best = b;
    }
  }
  return best;
}
