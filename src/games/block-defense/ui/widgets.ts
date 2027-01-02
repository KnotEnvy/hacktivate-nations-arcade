// One kind of button for every screen: the same list answers mouse, finger,
// keys and gamepad.

import {
  C,
  box,
  font,
  frame,
  icon,
  text,
  type IconName,
} from '../render/kit';

type Ctx = CanvasRenderingContext2D;

/** What a thing is, shown while it is hovered, focused or held. */
export interface Info {
  title: string;
  lines: string[];
  /** Squares of reach to ring around the selected block. */
  range?: number;
}

export interface Widget {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  press?: () => void;
  info?: Info;
  /** Looks spent; pressing it should still say why. */
  off?: boolean;
  draw(ctx: Ctx, hot: boolean): void;
}

export const contains = (w: Widget, x: number, y: number): boolean =>
  x >= w.x && x < w.x + w.w && y >= w.y && y < w.y + w.h;

/** Topmost first: later widgets sit above earlier ones. */
export function widgetAt(
  widgets: readonly Widget[],
  x: number,
  y: number
): Widget | undefined {
  for (let i = widgets.length - 1; i >= 0; i--) {
    if (contains(widgets[i], x, y)) return widgets[i];
  }
  return undefined;
}

export type Direction = 'left' | 'right' | 'up' | 'down';

/** The nearest pressable widget in a direction, for keys and pads. */
export function spatialNext(
  widgets: readonly Widget[],
  from: string | null,
  dir: Direction
): string | null {
  const list = widgets.filter(w => w.press);
  if (!list.length) return null;
  const at = list.find(w => w.id === from);
  if (!at) return list[0].id;
  const cx = at.x + at.w / 2;
  const cy = at.y + at.h / 2;
  let best: string | null = null;
  let score = Infinity;
  for (const w of list) {
    if (w === at) continue;
    const dx = w.x + w.w / 2 - cx;
    const dy = w.y + w.h / 2 - cy;
    const along =
      dir === 'left' ? -dx : dir === 'right' ? dx : dir === 'up' ? -dy : dy;
    if (along <= 4) continue;
    const across =
      dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
    const s = along + across * 2.2;
    if (s < score) {
      score = s;
      best = w.id;
    }
  }
  return best ?? at.id;
}

export interface ButtonOptions {
  label?: string;
  icon?: IconName;
  size?: number;
  tone?: 'wood' | 'go' | 'quiet' | 'danger';
  active?: boolean;
  off?: boolean;
  press?: () => void;
  info?: Info;
  /** Keep the picture next to its word, not at the button's edge. */
  beside?: boolean;
  /** Small second line, such as a price. */
  sub?: string;
  subSize?: number;
  subColor?: string;
}

const TONES = {
  wood: { face: '#8d6240', edge: '#5b3b22', light: '#a97c54' },
  go: { face: '#3f8a52', edge: '#24542f', light: '#57a96b' },
  quiet: { face: '#46301f', edge: '#2a1b10', light: '#5c4230' },
  danger: { face: '#9c3f2e', edge: '#5e231a', light: '#bd5743' },
  // Looks spent by losing its paint, never by fading its words.
  spent: { face: '#4b3a2d', edge: '#2a1b10', light: '#57442f' },
};

/** A painted wooden button with its own shadow. */
export function button(
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  options: ButtonOptions
): Widget {
  const {
    label,
    icon: glyph,
    size = 18,
    tone = 'wood',
    active,
    off,
    sub,
    subColor = C.brass,
    subSize = 13,
    beside,
  } = options;
  return {
    id,
    x,
    y,
    w,
    h,
    off,
    press: options.press,
    info: options.info,
    draw(ctx, hot) {
      const t = TONES[off ? 'spent' : tone];
      const lift = hot ? 1 : 0;
      box(ctx, x, y + 3, w, h - 3, 7, t.edge);
      box(ctx, x, y - lift, w, h - 3, 7, hot || active ? t.light : t.face);
      if (active)
        frame(ctx, x + 1, y + 1 - lift, w - 2, h - 5, 6, C.brass, 2.5);
      const mid = y + (h - 3) / 2 - lift;
      const color = off ? C.creamDim : C.cream;
      const up = subSize > 13 ? 13 : 8;
      if (glyph && label && beside) {
        const labelY = sub ? mid - up : mid;
        ctx.font = font.sans(size, 700);
        const word = Math.min(ctx.measureText(label).width, w - size * 1.8);
        const from = x + (w - word - size * 1.3) / 2;
        icon(ctx, glyph, from + size * 0.45, labelY, size * 0.45, color);
        text(ctx, label, from + size * 1.3, labelY, {
          size,
          color,
          max: word,
        });
      } else if (glyph && label) {
        const labelY = sub ? mid - up : mid;
        icon(ctx, glyph, x + 16, labelY, size * 0.45, color);
        text(ctx, label, x + w / 2 + 10, labelY, {
          size,
          color,
          align: 'center',
          max: w - 34,
        });
      } else if (glyph) {
        icon(ctx, glyph, x + w / 2, sub ? mid - up : mid, size * 0.6, color);
      } else if (label) {
        text(ctx, label, x + w / 2, sub ? mid - up : mid, {
          size,
          color,
          align: 'center',
          max: w - 10,
        });
      }
      if (sub) {
        text(ctx, sub, x + w / 2, mid + up + 3, {
          size: subSize,
          color: subColor,
          align: 'center',
          max: w - 6,
        });
      }
    },
  };
}
