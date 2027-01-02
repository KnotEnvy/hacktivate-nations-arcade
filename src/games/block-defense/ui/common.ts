// Small pieces of interface shared by the battle, the map table and the shop.

import { orient } from '../content/pieces';
import { blockSquare, NO_JOINS } from '../render/blocks';
import { FLAT, type Grid } from '../render/grid';
import { C, box, font, frame, text, wrap } from '../render/kit';
import type { Paint } from '../sim/types';
import type { Layout } from './layout';
import type { Info } from './widgets';

type Ctx = CanvasRenderingContext2D;

/** A wooden board with a brass edge. */
export function panel(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  radius = 10
): void {
  box(ctx, x + 3, y + 5, w, h, radius, 'rgba(0,0,0,0.35)');
  box(ctx, x, y, w, h, radius, C.panel);
  frame(ctx, x + 1.5, y + 1.5, w - 3, h - 3, radius, C.panelEdge, 2);
}

/** A block drawn small, centred on (x, y). */
export function miniPiece(
  ctx: Ctx,
  shape: string,
  rot: number,
  paint: Paint,
  x: number,
  y: number,
  square: number,
  /** Turned with the sheet, so the drawer shows what will land. */
  grid: Grid = FLAT
): void {
  const cells = seenCells(shape, rot, grid);
  const w = Math.max(...cells.map(c => c[0])) + 1;
  const h = Math.max(...cells.map(c => c[1])) + 1;
  const left = x - (w * square) / 2;
  const top = y - (h * square) / 2 + square * 0.06;
  for (const [c, r] of cells) {
    blockSquare(
      ctx,
      left + c * square,
      top + r * square,
      paint,
      NO_JOINS,
      c * 7 + r,
      square >= 13,
      square
    );
  }
}

/** A piece's squares as the player sees them, from its top-left corner. */
export function seenCells(
  shape: string,
  rot: number,
  grid: Grid
): Array<[number, number]> {
  const turned = orient(shape, rot).map(([c, r]) => grid.dir(c, r));
  const x0 = Math.min(...turned.map(c => c[0]));
  const y0 = Math.min(...turned.map(c => c[1]));
  return turned
    .map(([c, r]): [number, number] => [c - x0, r - y0])
    .sort((a, b) => a[1] - b[1]);
}

const CARD_W = 400;

export interface Anchor {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * What the pointer, finger or focus is on, in letters big enough for a phone.
 * It sits next to the thing, never over it, and never over the bench.
 */
export function infoCard(
  ctx: Ctx,
  info: Info,
  anchor: Anchor,
  layout: Layout,
  /** The ringed square, on screen: a finger's card goes to the far corner. */
  keepClear?: { x: number; y: number }
): void {
  const { tall } = layout;
  const wide = tall ? 660 : CARD_W;
  const size = tall ? 31 : layout.touch ? 20 : 18;
  const step = size + (tall ? 8 : 5);
  const head = tall ? 66 : 46;
  ctx.font = font.sans(size, 600);
  const lines = info.lines.flatMap(line => wrap(ctx, line, wide - 32, size));
  const h = head + lines.length * step;
  const clamp = (v: number, max: number) => Math.max(8, Math.min(max, v));
  const { side, footY } = layout;
  const beside = anchor.x >= side.x - 4 && anchor.y < footY - 4;
  const above = anchor.y + anchor.h / 2 > (tall ? tall.height / 2 : 300);
  let x = beside
    ? side.x - wide - 8
    : clamp(anchor.x + anchor.w / 2 - wide / 2, 792 - wide);
  let y = clamp(
    beside ? anchor.y : above ? anchor.y - h - 10 : anchor.y + anchor.h + 10,
    (beside ? footY - 10 : tall ? tall.height - 8 : 592) - h
  );
  if (keepClear) {
    if (tall) {
      // The far end of the sheet from the square being weighed up.
      const { map } = tall;
      x = (800 - wide) / 2;
      y =
        keepClear.y > map.y + map.h / 2 ? map.y + 8 : map.y + map.h - h - 8;
    } else {
      x = keepClear.x > side.x / 2 ? 8 : side.x - wide - 8;
      y = keepClear.y > footY / 2 ? 42 : footY - 8 - h;
    }
  }
  box(ctx, x + 3, y + 5, wide, h, 10, 'rgba(0,0,0,0.4)');
  box(ctx, x, y, wide, h, 10, C.cream);
  frame(ctx, x + 1.5, y + 1.5, wide - 3, h - 3, 10, C.woodDark, 2);
  text(ctx, info.title, x + 16, y + (tall ? 32 : 22), {
    size: tall ? 36 : 21,
    weight: 800,
    color: C.ink,
    face: 'display',
    max: wide - 32,
  });
  lines.forEach((line, i) => {
    text(ctx, line, x + 16, y + (tall ? 74 : 48) + i * step, {
      size,
      weight: 600,
      color: C.ink,
    });
  });
}
