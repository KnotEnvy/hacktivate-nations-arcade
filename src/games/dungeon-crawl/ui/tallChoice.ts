// The pick-something page on an upright phone: the same rows, words and buttons
// as ui/choiceScreen, stacked. Choices are thumb cards across the top, the
// chosen one is written out under them, and the buttons run along the foot.

import { PALETTE } from '../data/constants';
import { stamp } from '../rendering/figures/sprites';
import type { ChoiceRow, ChoiceSpec } from './choiceScreen';
import { frame, label, wrap } from './draw';
import type { UiAction, UiHits } from './hits';
import { drawIcon } from './icons';

/** 11 CSS px on the narrowest phone, which shows these 800 units at 320. */
export const TEXT = 28;
/** 44 CSS px there. */
export const TARGET = 112;
/** From the foot of the canvas to the top of the buttons. */
export const TALL_FOOTER = 134;

const EDGE = 24;
const WIDE = 800 - EDGE * 2;
const GAP = 8;
const ROW = TARGET + 4;
/** What the written-out choice is never squeezed below. */
const DETAIL_MIN = 320;

export function tallButton(
  ctx: CanvasRenderingContext2D,
  hits: UiHits,
  x: number,
  y: number,
  w: number,
  text: string,
  action: UiAction,
  primary = false,
): void {
  ctx.fillStyle = primary ? '#4a2a0e' : '#221a13';
  ctx.fillRect(x, y, w, TARGET);
  ctx.lineWidth = 3;
  ctx.strokeStyle = primary ? PALETTE.emberBright : '#6b5a46';
  ctx.strokeRect(x + 1.5, y + 1.5, w - 3, TARGET - 3);
  ctx.lineWidth = 1;
  label(ctx, text, x + w / 2, y + TARGET / 2 + 10, {
    size: TEXT,
    bold: true,
    align: 'center',
    color: primary ? PALETTE.textWarm : '#d3bfa0',
  });
  hits.add(x, y, w, TARGET, action);
}

export interface FootButton {
  text: string;
  code: string;
  primary?: boolean;
}

/** The buttons along the foot, sharing the width between them. */
export function tallFooter(ctx: CanvasRenderingContext2D, hits: UiHits, buttons: readonly FootButton[]): void {
  if (buttons.length === 0) return;
  const w = (WIDE - GAP * (buttons.length - 1)) / buttons.length;
  buttons.forEach((b, i) =>
    tallButton(
      ctx,
      hits,
      EDGE + i * (w + GAP),
      hits.height - TALL_FOOTER,
      w,
      b.text,
      { kind: 'key', code: b.code },
      b.primary,
    ),
  );
}

export function tallScrim(ctx: CanvasRenderingContext2D, hits: UiHits, alpha: number): void {
  ctx.fillStyle = `rgba(5, 3, 8, ${alpha})`;
  ctx.fillRect(0, 0, 800, hits.height);
}

/** The page's name and its hint; returns where the page's body starts. */
export function tallHeader(
  ctx: CanvasRenderingContext2D,
  hits: UiHits,
  title: string,
  help: string,
  gold?: number,
  accent: string = PALETTE.emberBright,
): number {
  tallScrim(ctx, hits, 0.9);
  frame(ctx, 8, 8, 784, hits.height - 16);
  label(ctx, title, EDGE + 4, 62, { size: 40, bold: true, color: accent });
  if (gold !== undefined) {
    label(ctx, `${gold}`, 772, 60, { size: 32, bold: true, align: 'right', color: PALETTE.gold });
    const width = ctx.measureText?.(`${gold}`)?.width ?? 60;
    drawIcon(ctx, 'coin', 772 - width - 24, 50, 30, PALETTE.gold);
  }
  let y = 102;
  for (const line of wrap(ctx, help, WIDE - 8, TEXT, false, 2)) {
    label(ctx, line, EDGE + 4, y, { size: TEXT, color: PALETTE.textDim });
    y += 34;
  }
  return y - 18;
}

export interface TallGrid {
  cols: number;
  rows: number;
  /** Choices shown at once; the last card turns the page when there are more. */
  perPage: number;
}

/** How the cards are laid out in `room` units, leaving `keep` below them. */
export function tallGrid(count: number, room: number, keep = DETAIL_MIN): TallGrid {
  const space = Math.max(ROW, room - keep);
  const maxRows = Math.floor(space / ROW);
  let cols = count === 3 ? 3 : 2;
  if (Math.ceil(count / cols) > maxRows) cols = 3;
  const needed = Math.ceil(count / cols);
  const rows = Math.min(needed, maxRows);
  return { cols, rows, perPage: needed > maxRows ? cols * rows - 1 : count };
}

function card(
  ctx: CanvasRenderingContext2D,
  row: ChoiceRow,
  x: number,
  y: number,
  w: number,
  on: boolean,
): void {
  ctx.fillStyle = on ? '#3a2410' : '#19120d';
  ctx.fillRect(x, y, w, TARGET);
  ctx.lineWidth = on ? 4 : 2;
  ctx.strokeStyle = on ? row.color : '#4d4238';
  ctx.strokeRect(x + 2, y + 2, w - 4, TARGET - 4);
  ctx.lineWidth = 1;
  // Three to a line, the picture gives its room to the name.
  const icon = w > 300;
  if (icon) drawIcon(ctx, row.icon, x + 34, y + TARGET / 2, 36, row.color);
  else {
    ctx.fillStyle = row.color;
    ctx.fillRect(x + 6, y + 14, 5, TARGET - 28);
  }
  const textX = icon ? x + 64 : x + 18;
  const color = on ? PALETTE.textWarm : '#d3bfa0';
  const lines = wrap(ctx, row.name, x + w - 8 - textX, TEXT, true, 2);
  const tag = row.tag !== undefined;
  const block = lines.length * 30 + (tag ? 32 : 0);
  let cursor = y + (TARGET - block) / 2 + 24;
  for (const line of lines) {
    label(ctx, line, textX, cursor, { size: TEXT, bold: true, color });
    cursor += 30;
  }
  if (tag) label(ctx, row.tag!, textX, cursor + 2, { size: TEXT, color: row.tagColor ?? PALETTE.textDim });
}

/** The cards, from `top`; returns where they end. */
export function tallList(
  ctx: CanvasRenderingContext2D,
  hits: UiHits,
  rows: readonly ChoiceRow[],
  selected: number,
  top: number,
  grid: TallGrid,
): number {
  const { cols, perPage } = grid;
  const paged = rows.length > perPage;
  const page = paged ? Math.floor(selected / perPage) : 0;
  const shown = rows.slice(page * perPage, page * perPage + perPage);
  const w = (WIDE - GAP * (cols - 1)) / cols;
  const at = (slot: number) => ({ x: EDGE + (slot % cols) * (w + GAP), y: top + Math.floor(slot / cols) * ROW });
  shown.forEach((row, slot) => {
    const index = page * perPage + slot;
    const { x, y } = at(slot);
    card(ctx, row, x, y, w, index === selected);
    hits.add(x, y, w, TARGET, { kind: 'select', index });
  });
  if (paged) {
    const pages = Math.ceil(rows.length / perPage);
    const { x, y } = at(perPage);
    card(ctx, { name: 'MORE', icon: 'down', color: PALETTE.textDim, tag: `PAGE ${page + 1}/${pages}` }, x, y, w, false);
    hits.add(x, y, w, TARGET, { kind: 'select', index: ((page + 1) % pages) * perPage });
  }
  return top + grid.rows * ROW;
}

interface Line {
  text: string;
  x: number;
  color: string;
  bold: boolean;
  gap: number;
}

/** The chosen row written out, flowing round its likeness. */
export function tallDetail(
  ctx: CanvasRenderingContext2D,
  detail: ChoiceSpec['detail'],
  top: number,
  bottom: number,
): void {
  frame(ctx, EDGE, top, WIDE, bottom - top, '#5d4a34', '#1a130e');
  const left = EDGE + 18;
  const right = EDGE + WIDE - 14;
  const beside = detail.portrait ? left + 140 : detail.icon ? left + 72 : left;
  // The likeness stands in the corner and the words step round it.
  const clearOf = detail.portrait ? top + 160 : top + 70;
  if (detail.portrait) stamp(ctx, detail.portrait, left + 62, top + 138, { act: 'idle', f: 0, scale: 2.4 });
  else if (detail.icon) drawIcon(ctx, detail.icon, left + 28, top + 40, 52, detail.color);

  let y = top + 44;
  for (const line of wrap(ctx, detail.heading, right - beside, 32, true, 2)) {
    label(ctx, line, beside, y, { size: 32, bold: true, color: detail.color });
    y += 38;
  }
  const floor = bottom - (detail.status ? 56 : 12);
  /** Lays the blocks out at this line height without drawing them. */
  const lay = (lineHeight: number): Line[] => {
    const lines: Line[] = [];
    let cursor = y - 4;
    for (const block of detail.blocks) {
      if (!block.text) continue;
      let gap = Math.min(block.gap ?? 0, 8);
      const x = cursor < clearOf ? beside : left;
      for (const text of wrap(ctx, block.text, right - x, TEXT, block.bold)) {
        cursor += lineHeight + gap;
        lines.push({ text, x, color: block.color ?? PALETTE.textWarm, bold: !!block.bold, gap });
        gap = 0;
      }
    }
    return lines;
  };
  const height = (lines: Line[], lineHeight: number) =>
    y - 4 + lines.reduce((sum, line) => sum + lineHeight + line.gap, 0);
  let lineHeight = 34;
  let lines = lay(lineHeight);
  if (height(lines, lineHeight) > floor) {
    lineHeight = 31;
    lines = lay(lineHeight).map(line => ({ ...line, gap: 0 }));
  }
  let cursor = y - 4;
  for (const line of lines) {
    cursor += lineHeight + line.gap;
    if (cursor > floor) break;
    label(ctx, line.text, line.x, cursor, { size: TEXT, color: line.color, bold: line.bold });
  }
  if (detail.status) {
    ctx.fillStyle = 'rgba(255, 201, 77, 0.18)';
    ctx.fillRect(left - 4, bottom - 54, WIDE - 28, 2);
    label(ctx, detail.status.text, 400, bottom - 18, {
      size: 32,
      bold: true,
      align: 'center',
      color: detail.status.color,
    });
  }
}

export function drawTallChoice(ctx: CanvasRenderingContext2D, hits: UiHits, spec: ChoiceSpec): void {
  const top = tallHeader(ctx, hits, spec.title, spec.touch, spec.gold, spec.accent) + 8;
  if (spec.keeper) stamp(ctx, spec.keeper, 620, 76, { act: 'idle', f: 0, scale: 1.2 });
  const foot = hits.height - TALL_FOOTER;
  const grid = tallGrid(spec.rows.length, foot - 8 - top);
  const listEnd = tallList(ctx, hits, spec.rows, spec.selected, top, grid);
  tallDetail(ctx, spec.detail, listEnd + 4, foot - 10);

  const buttons: FootButton[] = [];
  if (spec.close) buttons.push({ text: spec.close.text, code: spec.close.code });
  // The other board's tab, which a wide screen shows along the top.
  if (spec.tabs) buttons.push({ text: spec.tabs.labels[1 - spec.tabs.active], code: spec.tabs.code });
  if (spec.confirm) buttons.push({ text: spec.confirm, code: 'Space', primary: true });
  tallFooter(ctx, hits, buttons);
}
