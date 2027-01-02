// Buttons that work the same by mouse, finger, keys and pad.

import { idleTime } from '@/games/shared/fx/comfort';
import {
  BRASS,
  BRASS_HI,
  CREAM,
  CREAM_DIM,
  INK,
  rrect,
  text,
  type Ctx,
} from '../render/kit';
import { BACK_KEYS, FIRE_KEYS, MOVE_KEYS, type Frame } from './controls';

export interface Widget {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  press: () => void;
  /** Focusable but refuses, with a buzz. */
  locked?: boolean;
}

const inside = (w: Widget, x: number, y: number): boolean =>
  x >= w.x && x <= w.x + w.w && y >= w.y && y <= w.y + w.h;

type Direction = 'left' | 'right' | 'up' | 'down';

export class Menu {
  widgets: Widget[] = [];
  private focusId = '';
  /** Keys show the focus ring; a pointer shows it only on hover. */
  keyboard = false;
  onMove: () => void = () => {};
  onPress: (locked: boolean) => void = () => {};

  set(widgets: Widget[], focus?: string): void {
    this.widgets = widgets;
    if (focus) this.focusId = focus;
    if (!widgets.some(w => w.id === this.focusId)) {
      this.focusId = widgets[0]?.id ?? '';
    }
  }

  focus(id: string): void {
    this.focusId = id;
  }

  get focused(): string {
    return this.focusId;
  }

  isFocused(id: string): boolean {
    return this.focusId === id;
  }

  private activate(widget: Widget): void {
    this.onPress(Boolean(widget.locked));
    if (!widget.locked) widget.press();
  }

  private move(direction: Direction): void {
    const from = this.widgets.find(w => w.id === this.focusId);
    if (!from) return;
    const fx = from.x + from.w / 2;
    const fy = from.y + from.h / 2;
    let best: Widget | null = null;
    let cost = Infinity;
    for (const w of this.widgets) {
      if (w === from) continue;
      const dx = w.x + w.w / 2 - fx;
      const dy = w.y + w.h / 2 - fy;
      const along =
        direction === 'left'
          ? -dx
          : direction === 'right'
            ? dx
            : direction === 'up'
              ? -dy
              : dy;
      if (along <= 4) continue;
      const across =
        direction === 'left' || direction === 'right'
          ? Math.abs(dy)
          : Math.abs(dx);
      const c = along + across * 2.2;
      if (c < cost) {
        cost = c;
        best = w;
      }
    }
    if (best) {
      this.focusId = best.id;
      this.onMove();
    }
  }

  /** Handles a frame; true when "back" was asked for. */
  update(frame: Frame): boolean {
    for (const direction of ['left', 'right', 'up', 'down'] as const) {
      if (MOVE_KEYS[direction].some(k => frame.pressed.has(k))) {
        this.keyboard = true;
        this.move(direction);
      }
    }
    if (frame.mouseMoved || frame.leftPressed) {
      this.keyboard = false;
      const over = this.widgets.find(w =>
        inside(w, frame.mouse.x, frame.mouse.y)
      );
      if (over && over.id !== this.focusId) {
        this.focusId = over.id;
        this.onMove();
      }
      if (frame.leftPressed && over) {
        this.activate(over);
        return false;
      }
    }
    for (const f of frame.fingers) {
      // A tap: lifted near where it landed.
      if (!f.ended || Math.hypot(f.x - f.startX, f.y - f.startY) > 30) continue;
      this.keyboard = false;
      const over = this.widgets.find(w => inside(w, f.x, f.y));
      if (over) {
        this.focusId = over.id;
        this.activate(over);
        return false;
      }
    }
    if (FIRE_KEYS.some(k => frame.pressed.has(k))) {
      const widget = this.widgets.find(w => w.id === this.focusId);
      this.keyboard = true;
      if (widget) {
        this.activate(widget);
        return false;
      }
    }
    return BACK_KEYS.some(k => frame.pressed.has(k));
  }
}

/** The standard brass button; `focused` adds the ring. */
export function drawButton(
  ctx: Ctx,
  widget: Widget,
  label: string,
  focused: boolean,
  options: {
    size?: number;
    note?: string;
    noteSize?: number;
    primary?: boolean;
  } = {}
): void {
  const { x, y, w, h, locked } = widget;
  const { size = 24, note, primary, noteSize = 20 } = options;
  const drop = (noteSize - 20) / 2;
  ctx.fillStyle = 'rgba(8, 3, 10, 0.5)';
  rrect(ctx, x + 2, y + 5, w, h, 12);
  ctx.fill();
  ctx.fillStyle = locked
    ? '#2a1c2a'
    : primary
      ? focused
        ? BRASS_HI
        : BRASS
      : focused
        ? '#5c2b4a'
        : '#3a1a32';
  rrect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = locked ? '#5d4b5c' : focused ? BRASS_HI : BRASS;
  ctx.lineWidth = focused ? 4 : 2.5;
  rrect(ctx, x, y, w, h, 12);
  ctx.stroke();
  const color = locked ? '#8d7c8a' : primary ? INK : CREAM;
  text(ctx, label, x + w / 2, y + h / 2 - (note ? 9 + drop * 2 : -1), {
    size,
    display: true,
    color,
    maxWidth: w - 16,
  });
  if (note) {
    text(ctx, note, x + w / 2, y + h / 2 + 17 + drop * 2, {
      size: noteSize,
      color: locked ? '#8d7c8a' : primary ? INK : CREAM_DIM,
      maxWidth: w - 14,
    });
  }
}

export function focusRing(
  ctx: Ctx,
  widget: Widget,
  time: number,
  radius = 14
): void {
  const pulse = 3 + Math.sin(idleTime(time) * 6) * 1.2;
  ctx.strokeStyle = BRASS_HI;
  ctx.lineWidth = 4;
  rrect(
    ctx,
    widget.x - pulse,
    widget.y - pulse,
    widget.w + pulse * 2,
    widget.h + pulse * 2,
    radius + pulse
  );
  ctx.stroke();
}
