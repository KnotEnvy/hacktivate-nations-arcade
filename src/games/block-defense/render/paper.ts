// The drafting table: desk wood, the blueprint sheet with its pencil grid, and
// whatever has been left lying on it. Still parts are painted once per sheet.

import { createRng } from '@/games/shared/fx/juice';
import { MAPS, type MapDef } from '../content/maps';
import { FLAT, type Grid } from './grid';
import { cellAt, colOf, inside, rowOf, type Layout } from '../sim/board';
import { LAMP_REACH } from '../sim/effective';
import { COLS, type Terrain } from '../sim/types';
import {
  C,
  CELL,
  box,
  disc,
  frame,
  makeLayer,
  ring,
  round,
  text,
  type Layer,
} from './kit';

type Ctx = CanvasRenderingContext2D;

export function woodGrain(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  base: string,
  seed: number,
  strength = 0.16
): void {
  const rand = createRng(seed);
  ctx.save();
  ctx.fillStyle = base;
  ctx.fillRect(x, y, w, h);
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  for (let i = 0; i < h / 3; i++) {
    const gy = y + rand() * h;
    const dark = rand() < 0.6;
    ctx.strokeStyle = dark
      ? `rgba(20,8,2,${strength * (0.4 + rand())})`
      : `rgba(255,224,180,${strength * 0.5 * (0.3 + rand())})`;
    ctx.lineWidth = 0.6 + rand() * 2.2;
    ctx.beginPath();
    ctx.moveTo(x - 4, gy);
    const bend = (rand() - 0.5) * 10;
    ctx.bezierCurveTo(
      x + w * 0.3,
      gy + bend,
      x + w * 0.65,
      gy - bend,
      x + w + 4,
      gy + (rand() - 0.5) * 6
    );
    ctx.stroke();
  }
  ctx.restore();
}

function sheet(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  box(ctx, x + 3, y + 5, w, h, 3, 'rgba(12,6,2,0.45)');
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, C.paperLight);
  g.addColorStop(0.5, C.paper);
  g.addColorStop(1, C.paperDeep);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
  const rand = createRng(91);
  // Paper tooth and old creases.
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle =
      rand() < 0.5 ? 'rgba(255,255,255,0.045)' : 'rgba(0,10,30,0.07)';
    ctx.fillRect(x + rand() * w, y + rand() * h, 1 + rand() * 2, 1);
  }
}

function ruling(ctx: Ctx, grid: Grid): void {
  const { x, y, w, h } = grid.board;
  ctx.lineWidth = 1;
  for (let c = 0; c <= grid.cols; c++) {
    ctx.strokeStyle = c % 2 ? C.line : C.lineStrong;
    ctx.beginPath();
    ctx.moveTo(x + c * CELL + 0.5, y - 4);
    ctx.lineTo(x + c * CELL + 0.5, y + h + 4);
    ctx.stroke();
  }
  for (let r = 0; r <= grid.rows; r++) {
    ctx.strokeStyle = r % 2 ? C.line : C.lineStrong;
    ctx.beginPath();
    ctx.moveTo(x - 4, y + r * CELL + 0.5);
    ctx.lineTo(x + w + 4, y + r * CELL + 0.5);
    ctx.stroke();
  }
  // Construction circles a draughtsman left behind.
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ring(ctx, x + w * 0.22, y + h * 0.74, 118, C.line);
  ring(ctx, x + w * 0.83, y + h * 0.2, 86, C.line);
  ctx.setLineDash([3, 6]);
  ring(ctx, x + w * 0.83, y + h * 0.2, 120, C.line);
  ctx.setLineDash([]);
  ctx.restore();
}

const cellRect = (grid: Grid, cell: number): [number, number] => [
  grid.left(cell),
  grid.top(cell),
];

function shadow(ctx: Ctx, x: number, y: number, w: number, h: number): void {
  box(ctx, x + 3, y + 6, w, h, 6, 'rgba(6,14,32,0.4)');
}

function pencil(
  ctx: Ctx,
  x: number,
  y: number,
  len: number,
  up: boolean
): void {
  ctx.save();
  ctx.translate(x, y);
  if (up) ctx.rotate(Math.PI / 2);
  shadow(ctx, 3, -9, len - 6, 18);
  box(ctx, 9, -9, len - 30, 18, 2, '#e8a321');
  ctx.fillStyle = '#f6bf45';
  ctx.fillRect(9, -9, len - 30, 6);
  ctx.fillStyle = '#b97b10';
  ctx.fillRect(9, 4, len - 30, 5);
  box(ctx, 3, -9, 8, 18, 3, '#e58a8a');
  ctx.fillStyle = '#b8c2c9';
  ctx.fillRect(11, -9.5, 7, 19);
  ctx.fillStyle = '#e8c79a';
  ctx.beginPath();
  ctx.moveTo(len - 21, -9);
  ctx.lineTo(len - 3, 0);
  ctx.lineTo(len - 21, 9);
  ctx.fill();
  ctx.fillStyle = '#2d2b33';
  ctx.beginPath();
  ctx.moveTo(len - 9, -3);
  ctx.lineTo(len - 3, 0);
  ctx.lineTo(len - 9, 3);
  ctx.fill();
  ctx.restore();
}

function inkpot(ctx: Ctx, cx: number, cy: number): void {
  disc(ctx, cx + 3, cy + 5, 17, 'rgba(6,14,32,0.42)');
  disc(ctx, cx, cy, 17, '#2b3550');
  disc(ctx, cx, cy, 13, '#46557a');
  disc(ctx, cx, cy, 8, '#0d1024');
  ring(ctx, cx, cy, 8, '#c9a24b', 3);
  disc(ctx, cx - 5, cy - 7, 2.5, 'rgba(255,255,255,0.6)');
}

function eraser(ctx: Ctx, x: number, y: number): void {
  shadow(ctx, x + 5, y + 9, 34, 25);
  box(ctx, x + 5, y + 9, 34, 25, 5, '#e98f8f');
  box(ctx, x + 5, y + 9, 34, 9, 5, '#f6b0ae');
  box(ctx, x + 5, y + 19, 34, 9, 0, '#4c6fb3');
}

function spool(ctx: Ctx, cx: number, cy: number): void {
  disc(ctx, cx + 3, cy + 5, 17, 'rgba(6,14,32,0.42)');
  disc(ctx, cx, cy, 17, C.woodLight);
  disc(ctx, cx, cy, 12, '#b5473c');
  for (let r = 6; r < 12; r += 2) ring(ctx, cx, cy, r, 'rgba(60,10,10,0.45)');
  disc(ctx, cx, cy, 5, C.wood);
  disc(ctx, cx, cy, 2.2, '#3a2416');
}

function clutter(ctx: Ctx, layout: Layout, grid: Grid): void {
  const done = new Set<number>();
  layout.terrain.forEach((t, cell) => {
    if (t !== 'clutter' || done.has(cell)) return;
    const [x, y] = cellRect(grid, cell);
    const right = cellAt(colOf(cell) + 1, rowOf(cell));
    if (
      colOf(cell) + 1 < COLS &&
      layout.terrain[right] === 'clutter' &&
      !done.has(right)
    ) {
      let len = 1;
      while (
        colOf(cell) + len < COLS &&
        layout.terrain[cell + len] === 'clutter'
      ) {
        done.add(cell + len);
        len++;
      }
      // A pencil lies along its run, whichever way the sheet is turned.
      if (grid.turned) pencil(ctx, x + CELL / 2, y, len * CELL, true);
      else pencil(ctx, x, y + CELL / 2, len * CELL, false);
      return;
    }
    done.add(cell);
    const pick = (cell * 7) % 3;
    if (pick === 0) inkpot(ctx, x + CELL / 2, y + CELL / 2);
    else if (pick === 1) spool(ctx, x + CELL / 2, y + CELL / 2);
    else eraser(ctx, x, y);
  });
}

function mug(ctx: Ctx, layout: Layout, grid: Grid): void {
  const cells = layout.terrain.flatMap((t, i) => (t === 'mug' ? [i] : []));
  if (!cells.length) return;
  const xs = cells.map(c => grid.left(c));
  const ys = cells.map(c => grid.top(c));
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  const w = Math.max(...xs) + CELL - x0;
  const h = Math.max(...ys) + CELL - y0;
  const cx = x0 + w / 2;
  const cy = y0 + h / 2;
  const r = Math.min(w, h) / 2 - 2;
  // The heat it gives off, marked where it scalds.
  frame(
    ctx,
    x0 - CELL + 3,
    y0 - CELL + 3,
    w + CELL * 2 - 6,
    h + CELL * 2 - 6,
    26,
    'rgba(255,150,100,0.85)',
    3
  );
  box(
    ctx,
    x0 - CELL + 3,
    y0 - CELL + 3,
    w + CELL * 2 - 6,
    h + CELL * 2 - 6,
    26,
    'rgba(255,110,60,0.2)'
  );
  disc(ctx, cx + 5, cy + 8, r, 'rgba(6,14,32,0.45)');
  ring(ctx, cx + r - 2, cy, 15, '#e9e2d0', 9);
  disc(ctx, cx, cy, r, '#f1eada');
  ring(ctx, cx, cy, r - 3, '#c8463d', 5);
  disc(ctx, cx, cy, r - 9, '#d8cfba');
  disc(ctx, cx, cy, r - 12, '#5a3218');
  disc(ctx, cx - 6, cy - 7, r - 26, '#8a5328');
  ring(ctx, cx - 2, cy - 2, r - 20, 'rgba(240,210,170,0.35)', 2);
}

function fanBody(ctx: Ctx, cx: number, cy: number): void {
  disc(ctx, cx + 3, cy + 5, 19, 'rgba(6,14,32,0.42)');
  disc(ctx, cx, cy, 19, '#5d8f8a');
  disc(ctx, cx, cy, 16, '#203c46');
}

function lamp(ctx: Ctx, cx: number, cy: number): void {
  disc(ctx, cx + 3, cy + 5, 17, 'rgba(6,14,32,0.45)');
  disc(ctx, cx, cy, 17, '#3d6b5c');
  disc(ctx, cx, cy, 14, '#549680');
  disc(ctx, cx, cy, 8, '#ffe9a8');
  disc(ctx, cx, cy, 4, '#fffbe8');
}

function ink(ctx: Ctx, layout: Layout, grid: Grid): void {
  const cells = layout.terrain.flatMap((t, i) => (t === 'ink' ? [i] : []));
  if (!cells.length) return;
  const rand = createRng(404);
  const paintBlobs = (fill: string, grow: number) => {
    ctx.fillStyle = fill;
    for (const cell of cells) {
      const [x, y] = cellRect(grid, cell);
      round(
        ctx,
        x + 2 - grow,
        y + 2 - grow,
        CELL - 4 + grow * 2,
        CELL - 4 + grow * 2,
        14
      );
      ctx.fill();
      // Bridge to neighbours so the spill reads as one pool.
      for (const [sx, sy] of [
        [1, 0],
        [0, 1],
      ]) {
        const [dc, dr] = grid.fieldDir(sx, sy);
        const c = colOf(cell) + dc;
        const r = rowOf(cell) + dr;
        if (!inside(c, r) || layout.terrain[cellAt(c, r)] !== 'ink') continue;
        ctx.fillRect(
          x + (sx ? CELL / 2 : 2 - grow),
          y + (sy ? CELL / 2 : 2 - grow),
          sx ? CELL : CELL - 4 + grow * 2,
          sy ? CELL : CELL - 4 + grow * 2
        );
      }
    }
  };
  paintBlobs('#16214a', 2);
  paintBlobs('#0e1538', -3);
  for (const cell of cells) {
    const [x, y] = cellRect(grid, cell);
    disc(
      ctx,
      x + 8 + rand() * 28,
      y + 8 + rand() * 28,
      1.5 + rand() * 2,
      'rgba(150,175,255,0.35)'
    );
    if (rand() < 0.5) {
      ring(
        ctx,
        x + 10 + rand() * 24,
        y + 12 + rand() * 20,
        5 + rand() * 4,
        'rgba(130,160,255,0.22)',
        1.5
      );
    }
  }
}

/** A brass plate or a tall drawing pin under a tower's feet. */
export function groundBonus(ctx: Ctx, t: Terrain, x: number, y: number): void {
  if (t === 'brass') {
    box(ctx, x + 4, y + 4, CELL - 8, CELL - 8, 5, '#b98a2c');
    box(ctx, x + 6, y + 6, CELL - 12, CELL - 12, 4, '#dcb052');
    for (const [dx, dy] of [
      [10, 10],
      [CELL - 10, 10],
      [10, CELL - 10],
      [CELL - 10, CELL - 10],
    ]) {
      disc(ctx, x + dx, y + dy, 2.2, '#7a5a16');
    }
    // Lightning stroke: faster fire.
    ctx.fillStyle = '#6d4d0e';
    ctx.beginPath();
    ctx.moveTo(x + 25, y + 11);
    ctx.lineTo(x + 16, y + 24);
    ctx.lineTo(x + 21, y + 24);
    ctx.lineTo(x + 18, y + 34);
    ctx.lineTo(x + 29, y + 20);
    ctx.lineTo(x + 23, y + 20);
    ctx.fill();
  } else if (t === 'stud') {
    disc(ctx, x + CELL / 2, y + CELL / 2, 17, 'rgba(219,233,255,0.14)');
    ring(ctx, x + CELL / 2, y + CELL / 2, 17, C.pencil, 1.5);
    ring(ctx, x + CELL / 2, y + CELL / 2, 11, C.pencil, 1.5);
    // Rising chevrons: high ground, longer reach.
    ctx.strokeStyle = C.pencil;
    ctx.lineWidth = 2.5;
    for (const dy of [-4, 4]) {
      ctx.beginPath();
      ctx.moveTo(x + 15, y + CELL / 2 + dy + 3);
      ctx.lineTo(x + CELL / 2, y + CELL / 2 + dy - 4);
      ctx.lineTo(x + CELL - 15, y + CELL / 2 + dy + 3);
      ctx.stroke();
    }
  }
}

function belts(ctx: Ctx, layout: Layout, grid: Grid): void {
  layout.terrain.forEach((t, cell) => {
    if (!t.startsWith('belt')) return;
    const [x, y] = cellRect(grid, cell);
    const across = (t === 'beltR' || t === 'beltL') !== grid.turned;
    ctx.fillStyle = '#24252b';
    ctx.fillRect(
      x + (across ? 0 : 4),
      y + (across ? 4 : 0),
      across ? CELL : CELL - 8,
      across ? CELL - 8 : CELL
    );
    ctx.fillStyle = '#6a4a2c';
    if (across) {
      ctx.fillRect(x, y + 2, CELL, 3);
      ctx.fillRect(x, y + CELL - 5, CELL, 3);
    } else {
      ctx.fillRect(x + 2, y, 3, CELL);
      ctx.fillRect(x + CELL - 5, y, 3, CELL);
    }
  });
}

/** A drawer pulled open at the sheet's edge: where the toys come out. */
function door(ctx: Ctx, cell: number, number: number, grid: Grid): void {
  const [x, y] = cellRect(grid, cell);
  const c = colOf(cell);
  const r = rowOf(cell);
  box(ctx, x + 2, y + 2, CELL - 4, CELL - 4, 6, '#4b2c1a');
  box(ctx, x + 6, y + 6, CELL - 12, CELL - 12, 4, '#160c06');
  frame(ctx, x + 2, y + 2, CELL - 4, CELL - 4, 6, '#d9a441', 2);
  // An arrow pointing into the sheet.
  const dx = c === 0 ? 1 : c === COLS - 1 ? -1 : 0;
  const dy = dx ? 0 : r === 0 ? 1 : -1;
  const [sx, sy] = grid.dir(dx, dy);
  ctx.save();
  ctx.translate(x + CELL / 2, y + CELL / 2);
  ctx.rotate(Math.atan2(sy, sx));
  ctx.fillStyle = '#ff8b63';
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(0, -11);
  ctx.lineTo(0, -5);
  ctx.lineTo(-13, -5);
  ctx.lineTo(-13, 5);
  ctx.lineTo(0, 5);
  ctx.lineTo(0, 11);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  if (number > 0) {
    disc(ctx, x + 10, y + 10, 9, C.cream);
    text(ctx, String(number), x + 10, y + 11, {
      size: 15,
      weight: 800,
      color: C.ink,
      align: 'center',
    });
  }
}

/**
 * The draughtsman's working: dimension lines and a title block, faint enough
 * to sit under everything that matters.
 */
function annotations(
  ctx: Ctx,
  map: MapDef,
  number: number,
  grid: Grid
): void {
  const { x, y, w, h } = grid.board;
  ctx.strokeStyle = 'rgba(219,233,255,0.3)';
  ctx.lineWidth = 1;
  const arrow = (ax: number, ay: number, bx: number, by: number) => {
    const a = Math.atan2(by - ay, bx - ax);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(bx, by);
    for (const [px, py, turn] of [
      [ax, ay, a],
      [bx, by, a + Math.PI],
    ]) {
      ctx.moveTo(px + Math.cos(turn + 0.4) * 8, py + Math.sin(turn + 0.4) * 8);
      ctx.lineTo(px, py);
      ctx.lineTo(px + Math.cos(turn - 0.4) * 8, py + Math.sin(turn - 0.4) * 8);
    }
    ctx.stroke();
  };
  arrow(x + CELL * 0.5, y + h - 14, x + CELL * 5.5, y + h - 14);
  arrow(x + 14, y + CELL * 0.5, x + 14, y + CELL * 4.5);
  const note = { size: 13, weight: 600, color: 'rgba(219,233,255,0.5)' };
  text(ctx, 'five squares', x + CELL * 3, y + h - 27, {
    ...note,
    align: 'center',
  });
  const bw = CELL * 4;
  const bx = x + w - bw - 6;
  const by = y + h - 40;
  frame(ctx, bx, by, bw, 34, 2, 'rgba(219,233,255,0.36)', 1);
  text(ctx, map.name.toUpperCase(), bx + 8, by + 11, {
    ...note,
    max: bw - 16,
  });
  text(ctx, `Sheet ${number} of 10`, bx + 8, by + 25, note);
}

/** A painted sheet, and where its corner goes in sheet pixels. */
export interface Paper {
  layer: Layer;
  x: number;
  y: number;
}

/** Room round the sheet for its shadow and tape. */
const EDGE = 12;

/** Everything that never moves on one sheet. */
export function paintSheet(
  map: MapDef,
  layout: Layout,
  grid: Grid = FLAT,
  desk = true,
  detail = 2
): Paper {
  const board = grid.board;
  const at = desk
    ? { x: 0, y: 0, w: 800, h: 600 }
    : {
        x: board.x - EDGE,
        y: board.y - EDGE,
        w: board.w + EDGE * 2,
        h: board.h + EDGE * 2,
      };
  const layer = makeLayer(at.w, at.h, desk ? 2 : detail);
  const ctx = layer.ctx;
  ctx.translate(-at.x, -at.y);
  if (desk) woodGrain(ctx, 0, 0, 800, 600, C.desk, 7, 0.22);
  sheet(ctx, board.x - 7, board.y - 7, board.w + 14, board.h + 14);
  ruling(ctx, grid);
  frame(
    ctx,
    board.x - 1,
    board.y - 1,
    board.w + 2,
    board.h + 2,
    2,
    C.pencil,
    2
  );
  // Tape holding the corners down.
  for (const [tx, ty, a] of [
    [board.x - 4, board.y - 2, -0.7],
    [board.x + board.w + 2, board.y - 2, 0.7],
    [board.x - 4, board.y + board.h + 2, 0.7],
    [board.x + board.w + 2, board.y + board.h + 2, -0.7],
  ]) {
    ctx.save();
    ctx.translate(tx, ty);
    ctx.rotate(a);
    ctx.fillStyle = 'rgba(238,222,170,0.72)';
    ctx.fillRect(-18, -6, 36, 12);
    ctx.restore();
  }

  annotations(ctx, map, MAPS.indexOf(map) + 1, grid);

  if (map.rule === 'lamps') {
    ctx.fillStyle = 'rgba(4,8,24,0.42)';
    ctx.fillRect(board.x, board.y, board.w, board.h);
    ctx.save();
    ctx.beginPath();
    ctx.rect(board.x, board.y, board.w, board.h);
    ctx.clip();
    layout.terrain.forEach((t, cell) => {
      if (t !== 'lamp') return;
      const [x, y] = cellRect(grid, cell);
      const cx = x + CELL / 2;
      const cy = y + CELL / 2;
      const r = (LAMP_REACH + 0.5) * CELL;
      const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, r);
      g.addColorStop(0, 'rgba(255,232,160,0.34)');
      g.addColorStop(0.75, 'rgba(255,220,140,0.13)');
      g.addColorStop(1, 'rgba(255,220,140,0)');
      disc(ctx, cx, cy, r, g as unknown as string);
    });
    ctx.restore();
  }

  layout.terrain.forEach((t, cell) => {
    const [x, y] = cellRect(grid, cell);
    groundBonus(ctx, t, x, y);
  });
  ink(ctx, layout, grid);
  belts(ctx, layout, grid);
  clutter(ctx, layout, grid);
  mug(ctx, layout, grid);
  layout.terrain.forEach((t, cell) => {
    const [x, y] = cellRect(grid, cell);
    if (t === 'fan') fanBody(ctx, x + CELL / 2, y + CELL / 2);
    if (t === 'lamp') lamp(ctx, x + CELL / 2, y + CELL / 2);
    if (t === 'rulerA' || t === 'rulerB') {
      // The slot the ruler slides into.
      ctx.setLineDash([4, 4]);
      frame(ctx, x + 6, y + 6, CELL - 12, CELL - 12, 3, C.pencilDim, 1.5);
      ctx.setLineDash([]);
    }
  });
  layout.entries.forEach((cell, i) =>
    door(ctx, cell, layout.entries.length > 1 ? i + 1 : 0, grid)
  );
  return { layer, x: at.x, y: at.y };
}
