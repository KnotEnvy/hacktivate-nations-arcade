// Buttons, panels and tabs shared by every screen.

import { place, type Ctx, type Layer } from '../render/brush';
import { toolIcon } from '../render/icons';
import { card, text, textWidth, type CardStyle } from '../render/kit';
import type { Rect } from '../render/layout';
import { INK, INK_SOFT } from '../render/palette';
import type { App, Widget } from './app';

export const art = (
  ctx: Ctx,
  layer: Layer,
  x: number,
  y: number,
  size: number
): void => {
  place(ctx, layer.canvas, x, y, size, size);
};

export interface ButtonLook {
  label?: string;
  /** Second, smaller line. */
  sub?: string;
  subSize?: number;
  icon?: Layer;
  style?: CardStyle;
  size?: number;
  iconSize?: number;
  /** Icon above the label instead of beside it. */
  stack?: boolean;
  /** Greyed out; still pressable so it can explain why. */
  off?: boolean;
}

/** Paint a button's face inside its rect. */
export function paintButton(
  ctx: Ctx,
  r: Rect,
  look: ButtonLook,
  held: boolean
): void {
  const down = held ? 3 : 0;
  const style = look.off ? 'dim' : (look.style ?? 'button');
  card(ctx, r.x, r.y + down, r.w, r.h - 4, style);
  const color =
    style === 'night' || style === 'go' ? '#fffaf0' : look.off ? INK_SOFT : INK;
  const size = look.size ?? 21;
  const cy = r.y + down + (r.h - 4) / 2;
  if (look.off) ctx.globalAlpha = 0.6;
  if (look.stack) {
    const iconSize = look.iconSize ?? 46;
    if (look.icon) {
      const top = look.label ? r.y + down + 5 : cy - iconSize / 2;
      art(ctx, look.icon, r.x + (r.w - iconSize) / 2, top, iconSize);
    }
    ctx.globalAlpha = 1;
    if (look.label) {
      text(ctx, look.label, r.x + r.w / 2, r.y + down + r.h - 17, {
        size,
        color,
        align: 'center',
        weight: 800,
        max: r.w - 8,
      });
    }
    return;
  }
  const iconSize = look.icon ? (look.iconSize ?? Math.min(38, r.h - 14)) : 0;
  const label = look.label ?? '';
  const gap = look.icon && label ? 7 : 0;
  const width = Math.min(
    r.w - 14 - iconSize - gap,
    label ? textWidth(ctx, label, size, 800) : 0
  );
  let x = r.x + (r.w - width - iconSize - gap) / 2;
  if (look.icon) {
    art(ctx, look.icon, x, cy - iconSize / 2, iconSize);
    x += iconSize + gap;
  }
  ctx.globalAlpha = 1;
  // A bigger second line pushes the first one up a little further.
  const below = look.subSize ?? 20;
  if (label) {
    text(ctx, label, x + width / 2, look.sub ? cy - below / 2 - 1 : cy + 1, {
      size,
      color,
      align: 'center',
      weight: 800,
      max: width + 2,
    });
  }
  if (look.sub) {
    text(ctx, look.sub, x + width / 2, cy + below / 2 + 4, {
      size: below,
      color,
      align: 'center',
      weight: 600,
      max: r.w - iconSize - 16,
    });
  }
}

export function button(
  id: string,
  rect: Rect,
  look: ButtonLook,
  press: () => void,
  quiet = false
): Widget {
  return {
    ...rect,
    id,
    press,
    quiet,
    draw: (ctx, state) => paintButton(ctx, rect, look, state.held),
  };
}

export const PANEL: Rect = { x: 24, y: 20, w: 752, h: 560 };

/** Dim the valley and lay a sheet of paper over it, with a heading. */
export function paintPanel(ctx: Ctx, title: string, rect: Rect = PANEL): void {
  ctx.fillStyle = 'rgba(30,20,30,0.45)';
  ctx.fillRect(0, 0, 800, 600);
  card(ctx, rect.x, rect.y, rect.w, rect.h, 'paper');
  text(ctx, title, rect.x + 22, rect.y + 34, { size: 30, weight: 800 });
}

export function closeButton(app: App, rect: Rect = PANEL): Widget {
  // A small face in the corner margin, with a finger-sized target around it.
  const face: Rect = { x: rect.x + rect.w - 74, y: rect.y + 8, w: 66, h: 66 };
  return {
    x: rect.x + rect.w - 88,
    y: rect.y,
    w: 88,
    h: 90,
    ring: face,
    id: 'close',
    press: () => app.back(),
    draw: (ctx, state) =>
      paintButton(ctx, face, { icon: toolIcon('close'), iconSize: 32 }, state.held),
  };
}

/** A row of tabs under the heading. */
export function tabs(
  app: App,
  labels: readonly string[],
  x: number,
  y: number,
  w = 150
): Widget[] {
  return labels.map((label, i) =>
    button(
      `tab${i}`,
      { x: x + i * (w + 8), y, w, h: 70 },
      { label, style: app.tab === i ? 'active' : 'button' },
      () => {
        app.tab = i;
        app.page = 0;
      }
    )
  );
}

/** Previous / next, shown only when there is more than one page. */
export function pager(
  app: App,
  pages: number,
  x: number,
  y: number
): Widget[] {
  if (pages <= 1) return [];
  app.page = Math.max(0, Math.min(app.page, pages - 1));
  return [
    button('prev', { x, y, w: 96, h: 68 }, { label: 'Back', off: app.page === 0 }, () => {
      app.page = Math.max(0, app.page - 1);
    }),
    {
      id: 'pageno',
      x: x + 100,
      y,
      w: 68,
      h: 68,
      draw: ctx =>
        text(ctx, `${app.page + 1}/${pages}`, x + 134, y + 32, {
          align: 'center',
          size: 22,
        }),
    },
    button(
      'more-pages',
      { x: x + 172, y, w: 96, h: 68 },
      { label: 'More', off: app.page >= pages - 1 },
      () => {
        app.page = Math.min(pages - 1, app.page + 1);
      }
    ),
  ];
}
