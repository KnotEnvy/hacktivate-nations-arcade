// Painted wooden blocks with real thickness: a brushed top face, a planed front
// face, grain, chips and a soft shadow. A fused run loses its seams and rises
// into a little fort with merlons, corner turrets and a pennant.

import { createRng } from '@/games/shared/fx/juice';
import { CRESTS } from '../content/crests';
import { cellAt, colOf, inside, rowOf } from '../sim/board';
import type { Bastion, Block, Crest, Paint } from '../sim/types';
import type { World } from '../sim/world';
import { FLAT, type Grid } from './grid';
import {
  C,
  CELL,
  PAINT_FACE,
  disc,
  makeLayer,
  ring,
  type Layer,
} from './kit';

type Ctx = CanvasRenderingContext2D;

/** How far a block stands off the paper; a fort stands taller. */
export const LIFT = 8;
export const FORT_LIFT = 13;

export function liftAt(world: World, cell: number): number {
  const block = world.blocks[cell];
  return block && (block.h || block.v) ? FORT_LIFT : LIFT;
}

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
  color = 'rgba(48,24,8,0.45)'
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

const BARE = '#ecca95';

/** A bite out of the paint, down to the bare wood. */
function chip(
  ctx: Ctx,
  x: number,
  y: number,
  along: number,
  deep: number,
  across: boolean
): void {
  ctx.fillStyle = BARE;
  ctx.beginPath();
  if (across) {
    ctx.moveTo(x - along, y);
    ctx.lineTo(x - along * 0.3, y + deep);
    ctx.lineTo(x + along * 0.2, y + deep * 0.5);
    ctx.lineTo(x + along, y);
  } else {
    ctx.moveTo(x, y - along);
    ctx.lineTo(x + deep, y - along * 0.3);
    ctx.lineTo(x + deep * 0.5, y + along * 0.2);
    ctx.lineTo(x, y + along);
  }
  ctx.closePath();
  ctx.fill();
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
  size = CELL,
  height = LIFT
): void {
  const face = PAINT_FACE[paint];
  const k = size / CELL;
  const lift = height * k;
  const gap = 1.5 * k;
  const x0 = x + (joins.l ? 0 : gap);
  const x1 = x + size - (joins.r ? 0 : gap);
  const y0 = y - lift + (joins.u ? 0 : 2 * k);
  const y1 = y + size - lift;
  const rand = createRng(seed);
  const radius = 5 * k;
  const corner = (cut: boolean) => (cut ? 0 : radius);

  // The front face: the block's thickness, planed and shaded.
  if (!joins.d) {
    const foot = y + size - gap;
    const l = joins.l ? 0 : radius;
    const r = joins.r ? 0 : radius;
    ctx.fillStyle = face.side;
    ctx.beginPath();
    ctx.moveTo(x0, y1 - 6 * k);
    ctx.lineTo(x1, y1 - 6 * k);
    ctx.lineTo(x1, foot - r);
    ctx.arcTo(x1, foot, x1 - r, foot, r);
    ctx.lineTo(x0 + l, foot);
    ctx.arcTo(x0, foot, x0, foot - l, l);
    ctx.fill();
    ctx.fillStyle = 'rgba(30,10,0,0.28)';
    ctx.fillRect(
      x0 + l * 0.5,
      foot - 2.5 * k,
      x1 - x0 - (l + r) * 0.5,
      2.5 * k
    );
    ctx.strokeStyle = 'rgba(255,220,180,0.22)';
    ctx.lineWidth = Math.max(1, k);
    ctx.beginPath();
    ctx.moveTo(x0 + 3 * k, y1 + lift * 0.4);
    ctx.lineTo(x0 + (10 + rand() * 24) * k, y1 + lift * 0.45);
    ctx.stroke();
  }

  // The top face.
  const tl = corner(joins.l || joins.u);
  const tr = corner(joins.r || joins.u);
  const br = corner(joins.r || joins.d);
  const bl = corner(joins.l || joins.d);
  ctx.fillStyle = face.top;
  ctx.beginPath();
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

  // Grain under the paint, running the same way on every square.
  const pine = paint === 'pine';
  ctx.strokeStyle = pine ? 'rgba(122,74,30,0.42)' : 'rgba(40,14,4,0.2)';
  ctx.lineWidth = Math.max(0.8, 1.1 * k);
  for (let i = 0; i < 4; i++) {
    const gy = y0 + (4 + i * 9 + rand() * 4) * k;
    const sag = (rand() - 0.5) * 7 * k;
    ctx.beginPath();
    ctx.moveTo(x0 + (joins.l ? 0 : 3 * k), gy);
    ctx.bezierCurveTo(
      x0 + (x1 - x0) * 0.33,
      gy + sag,
      x0 + (x1 - x0) * 0.66,
      gy - sag * 0.5,
      x1 - (joins.r ? 0 : 3 * k),
      gy + (rand() - 0.5) * 2 * k
    );
    ctx.stroke();
  }
  // A broad brush stroke of thicker paint.
  ctx.strokeStyle = 'rgba(255,240,215,0.13)';
  ctx.lineWidth = 6 * k;
  const by = y0 + (8 + rand() * 24) * k;
  ctx.beginPath();
  ctx.moveTo(x0 + 7 * k, by);
  ctx.lineTo(x1 - 7 * k, by + (rand() - 0.5) * 5 * k);
  ctx.stroke();

  // Bevel: light from the top left, shade to the right.
  ctx.fillStyle = face.light;
  if (!joins.u) ctx.fillRect(x0 + tl, y0, x1 - x0 - tl - tr, 3 * k);
  if (!joins.l) ctx.fillRect(x0, y0 + tl, 3 * k, y1 - y0 - tl - bl);
  ctx.fillStyle = 'rgba(40,16,4,0.24)';
  if (!joins.r) ctx.fillRect(x1 - 3 * k, y0 + tr, 3 * k, y1 - y0 - tr - br);
  if (!joins.d) {
    // The near edge catches the light.
    ctx.fillStyle = 'rgba(255,236,204,0.45)';
    ctx.fillRect(x0 + bl, y1 - 1.6 * k, x1 - x0 - bl - br, 1.6 * k);
  }

  // Chipped edges.
  const chips = pine ? 0 : size >= 20 ? 3 : 1;
  for (let i = 0; i < chips; i++) {
    const side = Math.floor(rand() * 4);
    const at = 0.2 + rand() * 0.6;
    const along = (2.5 + rand() * 3.5) * k;
    const deep = (1.6 + rand() * 2.2) * k;
    if (side === 0 && !joins.u) {
      chip(ctx, x0 + (x1 - x0) * at, y0, along, deep, true);
    } else if (side === 1 && !joins.d) {
      chip(ctx, x0 + (x1 - x0) * at, y1, along, -deep, true);
    } else if (side === 2 && !joins.l) {
      chip(ctx, x0, y0 + (y1 - y0) * at, along, deep, false);
    } else if (side === 3 && !joins.r) {
      chip(ctx, x1, y0 + (y1 - y0) * at, along, -deep, false);
    }
  }
  if (mark) paintMark(ctx, paint, x + size / 2, (y0 + y1) / 2, 8 * k);
}

/** Seams vanish inside one piece, and along the whole of a fused run. */
function joinsOf(world: World, cell: number, grid: Grid): Joins {
  const block = world.blocks[cell] as Block;
  const height = liftAt(world, cell);
  const same = (sx: number, sy: number) => {
    const [dc, dr] = grid.fieldDir(sx, sy);
    const c = colOf(cell) + dc;
    const r = rowOf(cell) + dr;
    if (!inside(c, r)) return false;
    const at = cellAt(c, r);
    const other = world.blocks[at];
    if (!other || liftAt(world, at) !== height) return false;
    const side = dr ? 'v' : 'h';
    if (block[side] && other[side] === block[side]) return true;
    return other.piece === block.piece && block.piece !== 0;
  };
  return { l: same(-1, 0), r: same(1, 0), u: same(0, -1), d: same(0, 1) };
}

/** One crenel: a stubby block standing on the wall, in the wall's own paint. */
function merlon(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  d: number,
  paint: Paint
): void {
  const face = PAINT_FACE[paint];
  ctx.fillStyle = 'rgba(30,10,0,0.35)';
  ctx.fillRect(x + 3, y - 1, w, d + 2);
  ctx.fillStyle = face.side;
  ctx.fillRect(x, y - 2, w, d);
  ctx.fillStyle = face.light;
  ctx.fillRect(x, y - 7, w, d);
  ctx.fillStyle = 'rgba(255,244,220,0.55)';
  ctx.fillRect(x, y - 7, w, 1.5);
}

/** A round corner post with a painted cone roof. */
function turret(ctx: Ctx, x: number, y: number): void {
  disc(ctx, x + 3, y + 3, 6.5, 'rgba(20,6,0,0.35)');
  disc(ctx, x, y, 6, '#8a5c32');
  ctx.fillStyle = '#c99a62';
  ctx.fillRect(x - 6, y - 10, 12, 10);
  ctx.fillStyle = 'rgba(40,16,4,0.3)';
  ctx.fillRect(x + 2, y - 10, 4, 10);
  ctx.fillStyle = '#3a2416';
  ctx.fillRect(x - 1.5, y - 7, 3, 5);
  disc(ctx, x, y - 10, 6, '#e3bd86');
  ctx.fillStyle = '#b8463a';
  ctx.beginPath();
  ctx.moveTo(x - 7.5, y - 9);
  ctx.quadraticCurveTo(x, y - 6, x + 7.5, y - 9);
  ctx.lineTo(x, y - 20);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.3)';
  ctx.beginPath();
  ctx.moveTo(x - 5, y - 10);
  ctx.lineTo(x, y - 19);
  ctx.lineTo(x - 2, y - 9);
  ctx.closePath();
  ctx.fill();
  disc(ctx, x, y - 20.5, 2, C.brass);
}

/** The squares a bastion runs through, in order along it. */
export function runOf(world: World, bastion: Bastion): number[] {
  const side = bastion.across ? 'h' : 'v';
  const cells: number[] = [];
  world.blocks.forEach((b, cell) => {
    if (b && b[side] === bastion.id) cells.push(cell);
  });
  return cells;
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

/** A bastion's pennant, flying above its near turret. */
export function pennant(
  ctx: Ctx,
  crest: Crest,
  x: number,
  y: number,
  time: number
): void {
  ctx.strokeStyle = '#4a2f1a';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 17);
  ctx.stroke();
  const wave = Math.sin(time * 5 + x) * 2.6;
  const flag = () => {
    ctx.beginPath();
    ctx.moveTo(x + 1, y - 17);
    ctx.quadraticCurveTo(x + 9, y - 19 + wave, x + 19, y - 13 - wave * 0.4);
    ctx.quadraticCurveTo(x + 9, y - 11 + wave * 0.6, x + 1, y - 7);
    ctx.closePath();
  };
  flag();
  ctx.fillStyle = CRESTS[crest].color;
  ctx.fill();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  disc(ctx, x, y - 18, 2, C.brass);
}

/** A turret stands at an end of a run unless another wall carries on there. */
function turreted(world: World, cell: number): boolean {
  const block = world.blocks[cell] as Block;
  return !(block.h && block.v);
}

/** A run as it looks: lying across or standing, first square first. */
function seenRun(world: World, bastion: Bastion, grid: Grid) {
  const cells = runOf(world, bastion);
  const across = grid.turned ? !bastion.across : bastion.across;
  // Turned, a standing run of the field reads right to left.
  if (grid.turned && !bastion.across) cells.reverse();
  return { cells, across };
}

/** Where a bastion's pole stands, from the sheet's top-left corner. */
export function poleAt(
  world: World,
  bastion: Bastion,
  grid: Grid = FLAT
): [number, number] | null {
  const { cells, across } = seenRun(world, bastion, grid);
  const first = cells[0];
  const last = cells[cells.length - 1];
  // The flag flies from a turret; a run with none goes without.
  const atFirst = first !== undefined && turreted(world, first);
  const cell = atFirst ? first : last;
  if (cell === undefined || !turreted(world, cell)) return null;
  const far = !atFirst && across ? CELL - 12 : 0;
  return [grid.left(cell) + 6 + far, grid.top(cell) - FORT_LIFT - 8];
}

const PAD = 24;

export class BlockLayer {
  private layer: Layer | null = null;
  private key = '';

  reset(): void {
    this.layer = null;
    this.key = '';
  }

  /** `hidden` leaves out blocks still on their way down. */
  draw(
    ctx: Ctx,
    world: World,
    grid: Grid = FLAT,
    detail = 2,
    hidden: ReadonlySet<number> | null = null
  ): void {
    const key = `${world.version}:${world.bastions.map(b => b.crest).join()}:${hidden ? [...hidden].join('.') : ''}`;
    const { x, y, w, h } = grid.board;
    if (!this.layer || this.key !== key) {
      this.layer ??= makeLayer(w + PAD * 2, h + PAD * 2, detail);
      this.paint(this.layer, world, grid, detail, hidden);
      this.key = key;
    }
    ctx.drawImage(
      this.layer.canvas,
      x - PAD,
      y - PAD,
      this.layer.w,
      this.layer.h
    );
  }

  /** A square's corner on the layer. */
  private corner(grid: Grid, cell: number): [number, number] {
    return [
      PAD + grid.left(cell) - grid.board.x,
      PAD + grid.top(cell) - grid.board.y,
    ];
  }

  private paint(
    layer: Layer,
    world: World,
    grid: Grid,
    detail: number,
    hidden: ReadonlySet<number> | null
  ): void {
    const { ctx } = layer;
    ctx.clearRect(0, 0, layer.w, layer.h);
    const shown = (cell: number) => !!world.blocks[cell] && !hidden?.has(cell);
    // Soft shadows first, so no block darkens its neighbour's face. The blur
    // is costly, which is why this layer is painted only when the sheet changes.
    ctx.save();
    ctx.shadowColor = 'rgba(3,8,24,0.6)';
    // Shadows are measured in the layer's own pixels, not in the sheet's.
    const k = detail / 2;
    ctx.shadowBlur = 14 * k;
    ctx.shadowOffsetX = 11 * k;
    ctx.shadowOffsetY = 14 * k;
    ctx.fillStyle = '#10203c';
    ctx.beginPath();
    world.blocks.forEach((_, cell) => {
      if (!shown(cell)) return;
      const [x, y] = this.corner(grid, cell);
      ctx.rect(x + 3, y + 2, CELL - 6, CELL - 6);
    });
    ctx.fill();
    ctx.restore();

    world.blocks.forEach((block, cell) => {
      if (!block || !shown(cell)) return;
      const [x, y] = this.corner(grid, cell);
      blockSquare(
        ctx,
        x,
        y,
        block.paint,
        joinsOf(world, cell, grid),
        block.piece * 31 + cell,
        true,
        CELL,
        liftAt(world, cell)
      );
    });
    for (const bastion of world.bastions) this.fort(ctx, world, bastion, grid);
  }

  /** Merlons, a brass course, four turrets and the crest on the front. */
  private fort(ctx: Ctx, world: World, bastion: Bastion, grid: Grid): void {
    const { cells, across } = seenRun(world, bastion, grid);
    if (!cells.length) return;
    const first = cells[0];
    const last = cells[cells.length - 1];
    const [left, floor] = this.corner(grid, first);
    const top = floor - FORT_LIFT;
    const long = cells.length * CELL;
    const w = across ? long : CELL;
    const h = across ? CELL : long;

    // A brass course set into the front face.
    const band = top + h + FORT_LIFT / 2 - 2;
    ctx.fillStyle = C.brassDark;
    ctx.fillRect(left + 4, band, w - 8, 4);
    ctx.fillStyle = C.brass;
    ctx.fillRect(left + 4, band, w - 8, 2);
    for (let x = 16; x < w - 8; x += 22) {
      disc(ctx, left + x, band + 2, 1.6, '#fff1c4');
    }

    // Crenels only along an open edge: where another fort stands alongside,
    // they would turn a thick wall into a chequerboard.
    const open = (cell: number, sx: number, sy: number) => {
      const [dc, dr] = grid.fieldDir(sx, sy);
      const c = colOf(cell) + dc;
      const r = rowOf(cell) + dr;
      return !inside(c, r) || liftAt(world, cellAt(c, r)) < FORT_LIFT;
    };
    for (let i = 0; i < cells.length; i++) {
      const base = i * CELL;
      const cell = cells[i];
      const paint = (world.blocks[cell] as Block).paint;
      for (const t of [8, 26]) {
        if (across) {
          if (open(cell, 0, -1)) {
            merlon(ctx, left + base + t, top + 10, 10, 6, paint);
          }
          if (open(cell, 0, 1)) {
            merlon(ctx, left + base + t, top + CELL - 1, 10, 6, paint);
          }
        } else {
          if (open(cell, -1, 0)) {
            merlon(ctx, left + 2, top + base + t + 7, 7, 9, paint);
          }
          if (open(cell, 1, 0)) {
            merlon(ctx, left + CELL - 9, top + base + t + 7, 7, 9, paint);
          }
        }
      }
    }

    // Turrets at both ends, unless another wall carries straight on there.
    for (const [cell, end] of [
      [first, 0],
      [last, 1],
    ]) {
      if (!turreted(world, cell)) continue;
      if (across) {
        const x = end ? left + w - 6 : left + 6;
        turret(ctx, x, top + 8);
        turret(ctx, x, top + h - 2);
      } else {
        const y = end ? top + h - 2 : top + 8;
        turret(ctx, left + 6, y);
        turret(ctx, left + w - 6, y);
      }
    }
    const [lx, ly] = this.corner(grid, last);
    crestMark(ctx, bastion.crest, lx + CELL / 2, ly + CELL - FORT_LIFT / 2, 8);
  }
}
