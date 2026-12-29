// Small pieces of interface shared by the battle, the map table and the shop.

import { orient } from '../content/pieces';
import { blockSquare, NO_JOINS } from '../render/blocks';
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
  square: number
): void {
  const cells = orient(shape, rot);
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
  const size = layout.touch ? 20 : 18;
  const step = size + 5;
  ctx.font = font.sans(size, 600);
  const lines = info.lines.flatMap(line => wrap(ctx, line, CARD_W - 32, size));
  const h = 46 + lines.length * step;
  const clamp = (v: number, max: number) => Math.max(8, Math.min(max, v));
  const { side, footY } = layout;
  const beside = anchor.x >= side.x - 4 && anchor.y < footY - 4;
  const above = anchor.y + anchor.h / 2 > 300;
  let x = beside
    ? side.x - CARD_W - 8
    : clamp(anchor.x + anchor.w / 2 - CARD_W / 2, 792 - CARD_W);
  let y = clamp(
    beside ? anchor.y : above ? anchor.y - h - 10 : anchor.y + anchor.h + 10,
    (beside ? footY - 10 : 592) - h
  );
  if (keepClear) {
    x = keepClear.x > side.x / 2 ? 8 : side.x - CARD_W - 8;
    y = keepClear.y > footY / 2 ? 42 : footY - 8 - h;
  }
  box(ctx, x + 3, y + 5, CARD_W, h, 10, 'rgba(0,0,0,0.4)');
  box(ctx, x, y, CARD_W, h, 10, C.cream);
  frame(ctx, x + 1.5, y + 1.5, CARD_W - 3, h - 3, 10, C.woodDark, 2);
  text(ctx, info.title, x + 16, y + 22, {
    size: 21,
    weight: 800,
    color: C.ink,
    face: 'display',
    max: CARD_W - 32,
  });
  lines.forEach((line, i) => {
    text(ctx, line, x + 16, y + 48 + i * step, {
      size,
      weight: 600,
      color: C.ink,
    });
  });
}
