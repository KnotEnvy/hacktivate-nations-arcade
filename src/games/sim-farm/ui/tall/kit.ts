// The pieces every page of the upright screen shares: a full sheet of paper, a
// big cross, tabs under the heading and page turning at the foot.

import type { Ctx } from '../../render/brush';
import { coinIcon, toolIcon } from '../../render/icons';
import { card, text, wrap } from '../../render/kit';
import type { Rect } from '../../render/layout';
import { INK, INK_SOFT } from '../../render/palette';
import type { App, Widget } from '../app';
import { art, button, paintButton } from '../widgets';

/** Rows start here on a page with tabs, and here on one without. */
export const UNDER_TABS = 248;
export const UNDER_TITLE = 132;
/** Room kept at the foot for page turning and the one big button. */
export const FOOT = 148;

/** How many rows of this height a page holds. */
export const perPage = (h: number, row: number, top = UNDER_TABS): number =>
  Math.max(1, Math.floor((h - top - FOOT) / row));

/** The paper the whole page is written on, with its heading and the purse. */
export function paintSheet(
  ctx: Ctx,
  h: number,
  title: string,
  money?: number
): void {
  ctx.fillStyle = '#3a2a24';
  ctx.fillRect(0, 0, 800, h);
  card(ctx, 6, 6, 788, h - 16, 'paper');
  text(ctx, title, 30, 66, { size: 48, weight: 800, max: 460 });
  if (money === undefined) return;
  art(ctx, coinIcon(), 506, 44, 44);
  text(ctx, `$${Math.floor(money)}`, 556, 68, {
    size: 38,
    weight: 800,
    max: 110,
  });
}

export function closeButton(app: App): Widget {
  const face: Rect = { x: 678, y: 16, w: 104, h: 104 };
  return {
    x: 668,
    y: 6,
    w: 126,
    h: 122,
    ring: face,
    id: 'close',
    press: () => app.back(),
    draw: (ctx, state) =>
      paintButton(ctx, face, { icon: toolIcon('close'), iconSize: 48 }, state.held),
  };
}

export function tabs(app: App, labels: readonly string[]): Widget[] {
  const w = Math.floor(764 / labels.length);
  return labels.map((label, i) =>
    button(
      `tab${i}`,
      { x: 18 + i * w, y: 128, w: w - 8, h: 108 },
      {
        label,
        size: labels.length > 3 ? 30 : 32,
        style: app.tab === i ? 'active' : 'button',
      },
      () => {
        app.tab = i;
        app.page = 0;
      }
    )
  );
}

/** Previous and next at the foot's left, only when there is more than one. */
export function pager(app: App, pages: number, h: number): Widget[] {
  app.page = Math.max(0, Math.min(app.page, pages - 1));
  if (pages <= 1) return [];
  const y = h - 132;
  return [
    button(
      'prev',
      { x: 18, y, w: 150, h: 116 },
      { label: 'Back', size: 32, off: app.page === 0 },
      () => {
        app.page = Math.max(0, app.page - 1);
      }
    ),
    {
      id: 'pageno',
      x: 172,
      y,
      w: 80,
      h: 112,
      draw: ctx =>
        text(ctx, `${app.page + 1}/${pages}`, 212, y + 56, {
          align: 'center',
          size: 34,
        }),
    },
    button(
      'more-pages',
      { x: 256, y, w: 150, h: 116 },
      { label: 'More', size: 32, off: app.page >= pages - 1 },
      () => {
        app.page = Math.min(pages - 1, app.page + 1);
      }
    ),
  ];
}

/** Wrapped lines of small print; returns where the next would start. */
export function note(
  ctx: Ctx,
  value: string,
  x: number,
  y: number,
  width: number,
  size = 28,
  colour: string = INK_SOFT
): number {
  const lines = wrap(ctx, value, width, size, 600);
  lines.forEach((line, i) =>
    text(ctx, line, x, y + i * (size + 8), { size, color: colour })
  );
  return y + lines.length * (size + 8);
}

/** A figure on a dotted line, for the season's summary and the endings. */
export function statLine(
  ctx: Ctx,
  label: string,
  value: string,
  y: number,
  colour = INK
): void {
  text(ctx, label, 60, y, { size: 34 });
  text(ctx, value, 740, y, {
    size: 38,
    weight: 800,
    align: 'right',
    color: colour,
    max: 340,
  });
  ctx.fillStyle = 'rgba(61,42,34,0.25)';
  ctx.fillRect(60, y + 28, 680, 3);
}
