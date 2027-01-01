// The one pick-something screen: a list on the left, the chosen row written
// out large on the right, and two buttons. Every counter in Lastlight and
// every draft is this page.

import { PALETTE } from '../data/constants';
import type { Figure } from '../rendering/figures/pen';
import { stamp } from '../rendering/figures/sprites';
import { button, frame, label, paragraph, scrim, TYPE, wrap } from './draw';
import type { UiHits } from './hits';
import { drawIcon } from './icons';
import { drawTallChoice } from './tallChoice';

export interface ChoiceRow {
  name: string;
  icon: string;
  color: string;
  tag?: string;
  tagColor?: string;
}

export interface TextBlock {
  text: string;
  color?: string;
  bold?: boolean;
  /** Extra space above, in px. */
  gap?: number;
}

export interface ChoiceSpec {
  title: string;
  accent?: string;
  /** Banked gold, shown at the top right of the counters that take it. */
  gold?: number;
  /** Keyboard help; hidden from touch players, who have buttons. */
  keys: string;
  /** Says what a tap does, for touch players. */
  touch: string;
  tabs?: { labels: readonly string[]; active: number; code: string };
  /** Who stands behind the counter, drawn in the header. */
  keeper?: Figure;
  rows: readonly ChoiceRow[];
  selected: number;
  detail: {
    icon?: string;
    /** A figure in place of the icon: the hero, or whoever is talking. */
    portrait?: Figure;
    color: string;
    heading: string;
    blocks: readonly TextBlock[];
    status?: { text: string; color: string };
  };
  confirm?: string;
  /** Button that leaves the screen, and the key it stands for. */
  close?: { text: string; code: string };
}

const LIST = { x: 28, w: 304, rowMax: 62, rowMin: 52 } as const;
const DETAIL = { x: 344, w: 428 } as const;
const BOTTOM = 502;
const FOOTER = { y: 514, h: 60, w: 236 } as const;

export function header(
  ctx: CanvasRenderingContext2D,
  title: string,
  help: string,
  gold?: number,
  accent: string = PALETTE.emberBright,
): void {
  label(ctx, title, 32, 56, { size: TYPE.title, bold: true, color: accent });
  if (gold !== undefined) {
    label(ctx, `${gold}`, 766, 53, { size: 24, bold: true, align: 'right', color: PALETTE.gold });
    const width = ctx.measureText?.(`${gold}`)?.width ?? 48;
    drawIcon(ctx, 'coin', 766 - width - 18, 45, 22, PALETTE.gold);
  }
  label(ctx, help, 32, 86, { size: 20, color: PALETTE.textDim });
}

/** A likeness standing on (x, y), the same art that walks the floor. */
export function portrait(ctx: CanvasRenderingContext2D, figure: Figure, x: number, y: number, scale: number): void {
  stamp(ctx, figure, x, y, { act: 'idle', f: 0, scale });
}

export function tabStrip(
  ctx: CanvasRenderingContext2D,
  hits: UiHits,
  labels: readonly string[],
  active: number,
  code: string,
  y = 98,
): void {
  const w = Math.min(232, Math.floor(744 / labels.length) - 8);
  for (let i = 0; i < labels.length; i++) {
    const x = LIST.x + i * (w + 8);
    const on = i === active;
    ctx.fillStyle = on ? '#4a2a0e' : '#1b140e';
    ctx.fillRect(x, y, w, 40);
    ctx.fillStyle = on ? PALETTE.emberBright : '#4d4238';
    ctx.fillRect(x, y + 37, w, 3);
    label(ctx, labels[i], x + w / 2, y + 27, {
      size: TYPE.body,
      bold: on,
      align: 'center',
      color: on ? PALETTE.textWarm : PALETTE.textDim,
    });
    // Two tabs share one flip key, so only the other tab is a target.
    if (!on) hits.add(x, y, w, 40, { kind: 'key', code });
  }
}

export function drawList(
  ctx: CanvasRenderingContext2D,
  hits: UiHits,
  rows: readonly ChoiceRow[],
  selected: number,
  top: number,
  bottom: number,
  x: number = LIST.x,
  w: number = LIST.w,
): void {
  if (rows.length === 0) return;
  const space = bottom - top;
  // A long name over its tag is three lines, and needs the full row.
  const tall = rows.some(r => r.tag !== undefined && wrap(ctx, r.name, w - 54, 20, true).length > 1);
  const rowH = tall
    ? LIST.rowMax
    : Math.max(LIST.rowMin, Math.min(LIST.rowMax, Math.floor(space / rows.length)));
  const visible = Math.min(rows.length, Math.floor(space / rowH));
  const first = Math.max(0, Math.min(rows.length - visible, selected - Math.floor(visible / 2)));
  for (let slot = 0; slot < visible; slot++) {
    const i = first + slot;
    const row = rows[i];
    const y = top + slot * rowH;
    const on = i === selected;
    ctx.fillStyle = on ? '#3a2410' : '#19120d';
    ctx.fillRect(x, y + 2, w, rowH - 4);
    if (on) {
      ctx.lineWidth = 3;
      ctx.strokeStyle = row.color;
      ctx.strokeRect(x + 1.5, y + 3.5, w - 3, rowH - 7);
      ctx.lineWidth = 1;
    }
    const mid = y + rowH / 2;
    drawIcon(ctx, row.icon, x + 24, mid, 24, row.color);
    const textX = x + 46;
    const color = on ? PALETTE.textWarm : '#d3bfa0';
    let lines = wrap(ctx, row.name, w - 54, 20, true);
    const tagColor = row.tagColor ?? PALETTE.textDim;
    if (row.tag !== undefined && lines.length === 1) {
      label(ctx, lines[0], textX, mid - 3, { size: 20, bold: true, color });
      label(ctx, row.tag, textX, mid + 19, { size: 20, color: tagColor });
    } else if (row.tag !== undefined) {
      lines.slice(0, 2).forEach((line, n) =>
        label(ctx, line, textX, mid - 11 + n * 19, { size: 20, bold: true, color }),
      );
      label(ctx, row.tag, textX, mid + 26, { size: 20, color: tagColor });
    } else {
      lines = lines.slice(0, 2);
      const start = mid + 7 - (lines.length - 1) * 11;
      lines.forEach((line, n) => label(ctx, line, textX, start + n * 22, { size: 20, bold: true, color }));
    }
    hits.add(x, y, w, rowH, { kind: 'select', index: i });
  }
  if (first > 0) drawIcon(ctx, 'up', x + w - 14, top + 10, 16, PALETTE.textDim);
  if (first + visible < rows.length) {
    drawIcon(ctx, 'down', x + w - 14, top + visible * rowH - 10, 16, PALETTE.textDim);
  }
}

export function drawDetail(
  ctx: CanvasRenderingContext2D,
  detail: ChoiceSpec['detail'],
  top: number,
  bottom: number,
  x: number = DETAIL.x,
  w: number = DETAIL.w,
): void {
  frame(ctx, x, top, w, bottom - top, '#5d4a34', '#1a130e');
  const inner = w - 36;
  const headX = detail.portrait ? x + 132 : detail.icon ? x + 76 : x + 18;
  if (detail.portrait) portrait(ctx, detail.portrait, x + 66, top + 112, 2);
  else if (detail.icon) drawIcon(ctx, detail.icon, x + 42, top + 40, 42, detail.color);
  const headWidth = x + w - 16 - headX;
  const lines = wrap(ctx, detail.heading, headWidth, 24, true, 3);
  let y = top + (lines.length === 1 ? 48 : 36);
  for (const line of lines) {
    label(ctx, line, headX, y, { size: 24, bold: true, color: detail.color });
    y += 29;
  }
  y = Math.max(y + 8, top + (detail.portrait ? 142 : 96));
  const floor = bottom - (detail.status ? 46 : 12);
  for (const block of detail.blocks) {
    y += block.gap ?? 4;
    const room = Math.floor((floor - y) / 25) + 1;
    if (room < 1) break;
    y = paragraph(ctx, block.text, x + 18, y, inner, {
      color: block.color ?? PALETTE.textWarm,
      bold: block.bold,
      maxLines: room,
    });
  }
  if (detail.status) {
    ctx.fillStyle = 'rgba(255, 201, 77, 0.18)';
    ctx.fillRect(x + 14, bottom - 46, w - 28, 1);
    label(ctx, detail.status.text, x + w / 2, bottom - 17, {
      size: 22,
      bold: true,
      align: 'center',
      color: detail.status.color,
    });
  }
}

export function footer(
  ctx: CanvasRenderingContext2D,
  hits: UiHits,
  confirm?: string,
  close?: { text: string; code: string },
): void {
  if (close) {
    button(ctx, hits, LIST.x, FOOTER.y, FOOTER.w, FOOTER.h, close.text, { kind: 'key', code: close.code });
  }
  if (confirm) {
    button(ctx, hits, 772 - FOOTER.w, FOOTER.y, FOOTER.w, FOOTER.h, confirm, { kind: 'key', code: 'Space' }, true);
  }
}

export function drawChoiceScreen(
  ctx: CanvasRenderingContext2D,
  hits: UiHits,
  spec: ChoiceSpec,
): void {
  if (hits.tall) return drawTallChoice(ctx, hits, spec);
  scrim(ctx);
  frame(ctx, 12, 12, 776, 576);
  header(ctx, spec.title, hits.touch ? spec.touch : spec.keys, spec.gold, spec.accent);
  if (spec.keeper) portrait(ctx, spec.keeper, 614, 92, 1.3);
  if (spec.tabs) tabStrip(ctx, hits, spec.tabs.labels, spec.tabs.active, spec.tabs.code);
  const top = spec.tabs ? 150 : 104;
  drawList(ctx, hits, spec.rows, spec.selected, top, BOTTOM);
  drawDetail(ctx, spec.detail, top, BOTTOM);
  footer(ctx, hits, spec.confirm, spec.close);
}
