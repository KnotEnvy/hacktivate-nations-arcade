// Painted wooden blocks: a bright top face, a darker front edge, grain, chips
// and a stamped mark for each paint. Fused runs wear iron bands.

import { createRng } from '@/games/shared/fx/juice';
import { CRESTS } from '../content/crests';
import { cellAt, colOf, inside, rowOf } from '../sim/board';
import type { Block, Crest, Paint } from '../sim/types';
import type { World } from '../sim/world';
import {
  BOARD,
  C,
  CELL,
  PAINT_FACE,
  box,
  disc,
  makeLayer,
  ring,
  type Layer,
} from './kit';

type Ctx = CanvasRenderingContext2D;

/** How far a block stands off the paper, drawn as its front edge. */
export const LIFT = 5;

export interface Joins {
  l: boolean;
  r: boolean;
  u: boolean;
  d: boolean;
}

export const NO_JOINS: Joins = { l: false, r: false, u: false, d: false };

/** A paint's mark, so paints are told apart without colour. */
export function paintMark(
  ctx: Ctx,
  paint: Paint,
  x: number,
  y: number,
  r: number,
  color = 'rgba(48,24,8,0.42)'
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(1.5, r * 0.3);
  ctx.beginPath();
  if (paint === 'coral') {
    // A solid diamond: hits harder.
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.8, 0);
    ctx.lineTo(0, r);
    ctx.lineTo(-r * 0.8, 0);
    ctx.closePath();
    ctx.fill();
  } else if (paint === 'moss') {
    // Twin chevrons: fires faster.
    for (const dy of [-r * 0.45, r * 0.35]) {
      ctx.moveTo(-r * 0.75, dy + r * 0.3);
      ctx.lineTo(0, dy - r * 0.35);
      ctx.lineTo(r * 0.75, dy + r * 0.3);
    }
    ctx.stroke();
  } else if (paint === 'plum') {
    // Ring and dot: sees further.
    ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
    ctx.stroke();
    disc(ctx, 0, 0, r * 0.25, color);
  } else {
    // A knot in bare wood.
    ctx.lineWidth = 1.2;
    for (const k of [0.3, 0.62, 0.95]) {
      ctx.beginPath();
      ctx.ellipse(0, 0, r * k * 1.2, r * k * 0.7, 0.3, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** One square of one block, its cell's top-left at (x, y). */
export function blockSquare(
  ctx: Ctx,
  x: number,
  y: number,
  paint: Paint,
  joins: Joins,
  seed: number,
  mark = true,
  size = CELL
): void {
  const face = PAINT_FACE[paint];
  const k = size / CELL;
  const lift = LIFT * k;
  const x0 = x + (joins.l ? 0 : 2 * k);
  const x1 = x + size - (joins.r ? 0 : 2 * k);
  const y0 = y - lift + (joins.u ? 0 : 3 * k);
  const y1 = y + size - lift - (joins.d ? 0 : 1 * k);
  if (!joins.d) {
    box(ctx, x0, y1 - 8 * k, x1 - x0, 8 * k + lift + 1, 4 * k, face.side);
  }
  const radius = 5 * k;
  ctx.fillStyle = face.top;
  ctx.beginPath();
  const corner = (cut: boolean) => (cut ? 0 : radius);
  const tl = corner(joins.l || joins.u);
  const tr = corner(joins.r || joins.u);
  const br = corner(joins.r || joins.d);
  const bl = corner(joins.l || joins.d);
  ctx.moveTo(x0 + tl, y0);
  ctx.lineTo(x1 - tr, y0);
  ctx.arcTo(x1, y0, x1, y0 + tr, tr);
  ctx.lineTo(x1, y1 - br);
  ctx.arcTo(x1, y1, x1 - br, y1, br);
  ctx.lineTo(x0 + bl, y1);
  ctx.arcTo(x0, y1, x0, y1 - bl, bl);
  ctx.lineTo(x0, y0 + tl);
  ctx.arcTo(x0, y0, x0 + tl, y0, tl);
  ctx.fill();

  // Bevel light on open edges.
  ctx.fillStyle = face.light;
  if (!joins.u) ctx.fillRect(x0 + tl, y0, x1 - x0 - tl - tr, 3 * k);
  if (!joins.l) ctx.fillRect(x0, y0 + tl, 2.5 * k, y1 - y0 - tl - bl);
  ctx.fillStyle = 'rgba(40,16,4,0.2)';
  if (!joins.r) ctx.fillRect(x1 - 2.5 * k, y0 + tr, 2.5 * k, y1 - y0 - tr - br);

  const rand = createRng(seed);
  ctx.strokeStyle =
    paint === 'pine' ? 'rgba(110,66,26,0.34)' : 'rgba(40,14,4,0.17)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 3; i++) {
    const gy = y0 + 6 * k + rand() * (y1 - y0 - 12 * k);
    ctx.beginPath();
    ctx.moveTo(x0 + 3 * k, gy);
    ctx.quadraticCurveTo(
      (x0 + x1) / 2,
      gy + (rand() - 0.5) * 6 * k,
      x1 - 3 * k,
      gy + (rand() - 0.5) * 3 * k
    );
    ctx.stroke();
  }
  // Paint worn through to the wood.
  if (paint !== 'pine' && rand() < 0.55) {
    const cx = rand() < 0.5 ? x0 + 5 * k : x1 - 5 * k;
    const cy = rand() < 0.5 ? y0 + 4 * k : y1 - 4 * k;
    disc(ctx, cx, cy, (1.4 + rand() * 1.6) * k, 'rgba(226,190,134,0.75)');
  }
  if (mark) paintMark(ctx, paint, x + size / 2, (y0 + y1) / 2, 7 * k);
}

function joinsOf(world: World, cell: number): Joins {
  const block = world.blocks[cell] as Block;
  const same = (dc: number, dr: number) => {
    const c = colOf(cell) + dc;
    const r = rowOf(cell) + dr;
    if (!inside(c, r)) return false;
    const other = world.blocks[cellAt(c, r)];
    return !!other && other.piece === block.piece && block.piece !== 0;
  };
  return { l: same(-1, 0), r: same(1, 0), u: same(0, -1), d: same(0, 1) };
}

/** A brass edge along the run, shod with iron where it begins and ends. */
function iron(
  ctx: Ctx,
  x: number,
  y: number,
  across: boolean,
  first: boolean,
  last: boolean
): void {
  const top = y - LIFT;
  ctx.fillStyle = 'rgba(255,214,120,0.55)';
  if (across) {
    ctx.fillRect(x, top + 3, CELL, 2);
    ctx.fillRect(x, top + CELL - 6, CELL, 2);
  } else {
    ctx.fillRect(x + 3, top, 2, CELL);
    ctx.fillRect(x + CELL - 5, top, 2, CELL);
  }
  const corners: Array<[number, number, number, number, boolean]> = [
    [3, 3, 1, 1, first],
    [CELL - 3, 3, -1, 1, across ? last : first],
    [3, CELL - 4, 1, -1, across ? first : last],
    [CELL - 3, CELL - 4, -1, -1, last],
  ];
  for (const [cx, cy, dx, dy, shod] of corners) {
    if (!shod) continue;
    ctx.fillStyle = '#4b535f';
    ctx.beginPath();
    ctx.moveTo(x + cx, top + cy);
    ctx.lineTo(x + cx + dx * 12, top + cy);
    ctx.lineTo(x + cx, top + cy + dy * 12);
    ctx.closePath();
    ctx.fill();
    disc(ctx, x + cx + dx * 4, top + cy + dy * 4, 1.4, '#dfe6ee');
  }
}

/** Does the bastion through this square go on in that direction? */
function runsOn(
  world: World,
  cell: number,
  side: 'h' | 'v',
  step: 1 | -1
): boolean {
  const c = colOf(cell) + (side === 'h' ? step : 0);
  const r = rowOf(cell) + (side === 'v' ? step : 0);
  if (!inside(c, r)) return false;
  return world.blocks[cellAt(c, r)]?.[side] === world.blocks[cell]?.[side];
}

/** The small emblem that names a bastion's power. */
export function crestMark(
  ctx: Ctx,
  crest: Crest,
  x: number,
  y: number,
  r: number
): void {
  ctx.save();
  ctx.translate(x, y);
  disc(ctx, 1, 2, r, 'rgba(10,6,2,0.4)');
  disc(ctx, 0, 0, r, CRESTS[crest].color);
  ring(ctx, 0, 0, r, C.ink, 1.5);
  ctx.strokeStyle = C.ink;
  ctx.fillStyle = C.ink;
  ctx.lineWidth = Math.max(1.5, r * 0.18);
  ctx.beginPath();
  const s = r * 0.62;
  if (crest === 'gears') {
    ctx.moveTo(-s * 0.7, -s * 0.6);
    ctx.lineTo(s * 0.05, 0);
    ctx.lineTo(-s * 0.7, s * 0.6);
    ctx.moveTo(s * 0.05, -s * 0.6);
    ctx.lineTo(s * 0.8, 0);
    ctx.lineTo(s * 0.05, s * 0.6);
    ctx.stroke();
  } else if (crest === 'tacks') {
    // Three points sticking up from a bar.
    for (const dx of [-0.72, 0, 0.72]) {
      ctx.moveTo(dx * s - s * 0.34, s * 0.45);
      ctx.lineTo(dx * s, -s * (dx ? 0.55 : 0.95));
      ctx.lineTo(dx * s + s * 0.34, s * 0.45);
    }
    ctx.fill();
    ctx.fillRect(-s, s * 0.4, s * 2, s * 0.35);
  } else if (crest === 'bell') {
    ctx.moveTo(-s * 0.8, s * 0.45);
    ctx.quadraticCurveTo(-s * 0.55, -s, 0, -s * 0.85);
    ctx.quadraticCurveTo(s * 0.55, -s, s * 0.8, s * 0.45);
    ctx.closePath();
    ctx.fill();
    disc(ctx, 0, s * 0.75, s * 0.22, C.ink);
  } else if (crest === 'lookout') {
    ctx.moveTo(-s, 0);
    ctx.quadraticCurveTo(0, -s * 0.95, s, 0);
    ctx.quadraticCurveTo(0, s * 0.95, -s, 0);
    ctx.stroke();
    disc(ctx, 0, 0, s * 0.3, C.ink);
  } else if (crest === 'mint') {
    ctx.arc(0, 0, s * 0.65, 0, Math.PI * 2);
    ctx.moveTo(0, -s);
    ctx.lineTo(0, s);
    ctx.stroke();
  } else {
    // Varnish: a drop.
    ctx.moveTo(0, -s);
    ctx.quadraticCurveTo(s, s * 0.2, 0, s * 0.85);
    ctx.quadraticCurveTo(-s, s * 0.2, 0, -s);
    ctx.fill();
  }
  ctx.restore();
}

const PAD = 14;

export class BlockLayer {
  private layer: Layer | null = null;
  private key = '';

  reset(): void {
    this.layer = null;
    this.key = '';
  }

  draw(ctx: Ctx, world: World): void {
    const key = `${world.version}:${world.bastions.map(b => b.crest).join()}`;
    if (!this.layer || this.key !== key) {
      this.layer ??= makeLayer(BOARD.w + PAD * 2, BOARD.h + PAD * 2);
      this.paint(this.layer.ctx, world);
      this.key = key;
    }
    ctx.drawImage(
      this.layer.canvas,
      BOARD.x - PAD,
      BOARD.y - PAD,
      this.layer.w,
      this.layer.h
    );
  }

  private paint(ctx: Ctx, world: World): void {
    ctx.clearRect(0, 0, BOARD.w + PAD * 2, BOARD.h + PAD * 2);
    const at = (cell: number): [number, number] => [
      PAD + colOf(cell) * CELL,
      PAD + rowOf(cell) * CELL,
    ];
    // Shadows first, so no block darkens its neighbour's face.
    ctx.fillStyle = 'rgba(5,12,30,0.38)';
    world.blocks.forEach((block, cell) => {
      if (!block) return;
      const [x, y] = at(cell);
      ctx.fillRect(x + 6, y + 6, CELL - 2, CELL - 1);
    });
    world.blocks.forEach((block, cell) => {
      if (!block) return;
      const [x, y] = at(cell);
      blockSquare(
        ctx,
        x,
        y,
        block.paint,
        joinsOf(world, cell),
        block.piece * 31 + cell
      );
      for (const side of ['h', 'v'] as const) {
        if (!block[side]) continue;
        iron(
          ctx,
          x,
          y,
          side === 'h',
          !runsOn(world, cell, side, -1),
          !runsOn(world, cell, side, 1)
        );
      }
    });
    for (const bastion of world.bastions) {
      const cell = world.blocks.findIndex(
        b => !!b && (b.h === bastion.id || b.v === bastion.id)
      );
      if (cell < 0) continue;
      const [x, y] = at(cell);
      // Pennant at the near end, clear of where a tower sits.
      crestMark(
        ctx,
        bastion.crest,
        x + (bastion.across ? 7 : CELL - 7),
        y - 4,
        8
      );
    }
  }
}
