/** Flyer-style buttons that work by keys, pointer and touch alike. */
import { PAPER_WHITE, polygon, type } from '../render/print';

export interface Control {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  onPress?: () => void;
  /** Left/right (or tapping either end) changes a value instead. */
  onAdjust?: (dir: -1 | 1) => void;
  /** Pressing again is how the player commits, so focus selects. */
  onFocus?: () => void;
  draw(ctx: CanvasRenderingContext2D, state: ControlState): void;
}

export interface ControlState {
  focused: boolean;
  pressed: boolean;
}

export type Dir = 'up' | 'down' | 'left' | 'right';

const inside = (c: Control, x: number, y: number) =>
  x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h;

export class Menu {
  controls: Control[] = [];
  focus = '';
  private pressed: { id: number; control: string } | null = null;

  constructor(private readonly onMove: () => void = () => {}) {}

  set(controls: Control[], fallback?: string): void {
    this.controls = controls;
    if (!controls.some(c => c.id === this.focus)) {
      this.focus =
        controls.find(c => c.id === fallback)?.id ?? controls[0]?.id ?? '';
    }
  }

  get focused(): Control | undefined {
    return this.controls.find(c => c.id === this.focus);
  }

  private moveTo(control: Control): void {
    if (control.id === this.focus) return;
    this.focus = control.id;
    this.onMove();
    control.onFocus?.();
  }

  nav(dir: Dir): void {
    const from = this.focused;
    if (!from) return;
    const horizontal = dir === 'left' || dir === 'right';
    if (horizontal && from.onAdjust) {
      from.onAdjust(dir === 'left' ? -1 : 1);
      return;
    }
    const sign = dir === 'left' || dir === 'up' ? -1 : 1;
    const fx = from.x + from.w / 2;
    const fy = from.y + from.h / 2;
    let best: Control | null = null;
    let cost = Infinity;
    for (const c of this.controls) {
      if (c === from) continue;
      const dx = c.x + c.w / 2 - fx;
      const dy = c.y + c.h / 2 - fy;
      const along = (horizontal ? dx : dy) * sign;
      if (along <= 4) continue;
      const across = Math.abs(horizontal ? dy : dx);
      const score = along + across * 2.4;
      if (score < cost) {
        cost = score;
        best = c;
      }
    }
    if (best) this.moveTo(best);
  }

  confirm(): void {
    const c = this.focused;
    if (!c) return;
    if (c.onPress) c.onPress();
    else c.onAdjust?.(1);
  }

  private at(x: number, y: number): Control | undefined {
    // Later controls are drawn on top.
    for (let i = this.controls.length - 1; i >= 0; i--) {
      if (inside(this.controls[i], x, y)) return this.controls[i];
    }
    return undefined;
  }

  pointerDown(id: number, x: number, y: number): void {
    const c = this.at(x, y);
    this.pressed = c ? { id, control: c.id } : null;
  }

  pointerUp(id: number, x: number, y: number): void {
    const press = this.pressed;
    if (!press || press.id !== id) return;
    this.pressed = null;
    const c = this.at(x, y);
    if (!c || c.id !== press.control) return;
    this.focus = c.id;
    if (c.onAdjust && !c.onPress) c.onAdjust(x < c.x + c.w / 2 ? -1 : 1);
    else c.onPress?.();
  }

  hover(x: number, y: number): void {
    const c = this.at(x, y);
    if (c && c.id !== this.focus) this.focus = c.id;
  }

  render(ctx: CanvasRenderingContext2D): void {
    for (const c of this.controls) {
      ctx.save();
      c.draw(ctx, {
        focused: c.id === this.focus,
        pressed: this.pressed?.control === c.id,
      });
      ctx.restore();
    }
  }
}

export interface Ink {
  over: string;
  accent: string;
}

/** A card with a printed shadow; focus lifts it and fills the shadow. */
export function card(
  ctx: CanvasRenderingContext2D,
  c: Pick<Control, 'x' | 'y' | 'w' | 'h'>,
  state: ControlState,
  ink: Ink,
  fill = PAPER_WHITE,
  ring = state.focused
): { x: number; y: number } {
  const lift = state.pressed ? 1 : state.focused ? -3 : 0;
  const x = c.x + lift;
  const y = c.y + lift;
  ctx.fillStyle = state.focused ? ink.accent : ink.over;
  ctx.fillRect(c.x + 4, c.y + 4, c.w, c.h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, c.w, c.h);
  ctx.strokeStyle = ink.over;
  ctx.lineWidth = state.focused ? 3.5 : 1.8;
  ctx.beginPath();
  ctx.rect(x, y, c.w, c.h);
  ctx.stroke();
  if (ring) {
    ctx.strokeStyle = ink.accent;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.rect(x - 5, y - 5, c.w + 10, c.h + 10);
    ctx.stroke();
  }
  return { x, y };
}

interface ButtonOptions {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  ink: Ink;
  onPress: () => void;
  note?: string;
  /** Printed solid: the thing to do next. */
  primary?: boolean;
  size?: number;
  noteSize?: number;
}

export function button(o: ButtonOptions): Control {
  return {
    id: o.id,
    x: o.x,
    y: o.y,
    w: o.w,
    h: o.h,
    onPress: o.onPress,
    draw(ctx, state) {
      const at = card(
        ctx,
        o,
        state,
        o.ink,
        o.primary ? o.ink.over : PAPER_WHITE
      );
      const color = o.primary ? PAPER_WHITE : o.ink.over;
      const size = o.size ?? Math.min(28, Math.round(o.h * 0.48));
      const centre = at.x + o.w / 2;
      const noteSize = o.noteSize ?? 13;
      const base =
        at.y + o.h / 2 + size * 0.36 - (o.note ? (noteSize * 8) / 13 : 0);
      type(ctx, o.label, centre, base, {
        size,
        weight: 900,
        squeeze: 0.86,
        color,
        align: 'center',
        max: o.w - 20,
      });
      if (o.note) {
        type(ctx, o.note, centre, base + (noteSize * 17) / 13, {
          size: noteSize,
          color,
          align: 'center',
          max: o.w - 16,
        });
      }
    },
  };
}

/** A labelled value with arrows: left/right, or tap either half. */
export function stepper(o: {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  value: string;
  ink: Ink;
  onAdjust: (dir: -1 | 1) => void;
}): Control {
  return {
    id: o.id,
    x: o.x,
    y: o.y,
    w: o.w,
    h: o.h,
    onAdjust: o.onAdjust,
    draw(ctx, state) {
      const at = card(ctx, o, state, o.ink);
      const mid = at.y + o.h / 2;
      ctx.fillStyle = o.ink.over;
      polygon(ctx, [
        [at.x + 8, mid],
        [at.x + 17, mid - 8],
        [at.x + 17, mid + 8],
      ]);
      ctx.fill();
      polygon(ctx, [
        [at.x + o.w - 8, mid],
        [at.x + o.w - 17, mid - 8],
        [at.x + o.w - 17, mid + 8],
      ]);
      ctx.fill();
      const used = type(ctx, o.label, at.x + 26, mid + 5, {
        size: 13,
        weight: 800,
        color: o.ink.over,
        max: o.w * 0.5,
      });
      type(ctx, o.value, at.x + o.w - 26, mid + 6, {
        size: 16,
        weight: 900,
        color: o.ink.over,
        align: 'right',
        max: o.w - 62 - used,
      });
    },
  };
}

/**
 * The upright page's stepper: the label over its value, between arrows big
 * enough to aim at. A card too narrow for arrows is tapped to step forward.
 */
export function tile(o: {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
  value: string;
  ink: Ink;
  onAdjust: (dir: -1 | 1) => void;
  arrows?: boolean;
}): Control {
  const arrows = o.arrows ?? true;
  return {
    id: o.id,
    x: o.x,
    y: o.y,
    w: o.w,
    h: o.h,
    onAdjust: o.onAdjust,
    onPress: arrows ? undefined : () => o.onAdjust(1),
    draw(ctx, state) {
      const at = card(ctx, o, state, o.ink);
      const mid = at.y + o.h / 2;
      const centre = at.x + o.w / 2;
      if (arrows) {
        ctx.fillStyle = o.ink.over;
        for (const [tip, side] of [
          [at.x + 16, 1],
          [at.x + o.w - 16, -1],
        ]) {
          polygon(ctx, [
            [tip, mid],
            [tip + side * 24, mid - 22],
            [tip + side * 24, mid + 22],
          ]);
          ctx.fill();
        }
      }
      const room = o.w - (arrows ? 110 : 20);
      type(ctx, o.label, centre, mid - 10, {
        size: 28,
        weight: 800,
        color: o.ink.over,
        align: 'center',
        max: room,
      });
      type(ctx, o.value, centre, mid + 32, {
        size: 36,
        weight: 900,
        color: o.ink.over,
        align: 'center',
        max: room,
      });
    },
  };
}
