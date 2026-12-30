// The sheet in play, painted back to front: paper, moving ground, the way the
// toys will walk, blocks and towers, the toys themselves, then anything the
// player is aiming.

import { dimScenery, idleTime, markBox, screenFlash } from '@/games/shared/fx/comfort';
import { ENEMIES } from '../content/enemies';
import { MAPS } from '../content/maps';
import { canSee } from '../sim/battle';
import { colOf, route, rowOf, rulerPhase } from '../sim/board';
import { crestsOf, effectiveStats } from '../sim/effective';
import type { Bastion, Enemy, Tower } from '../sim/types';
import { routes, type World } from '../sim/world';
import {
  BlockLayer,
  FORT_LIFT,
  LIFT,
  NO_JOINS,
  blockSquare,
  liftAt,
  pennant,
  poleAt,
} from './blocks';
import { BAR_SECONDS, Crowd } from './crowd';
import type { Effects } from './effects';
import {
  BOARD,
  C,
  CELL,
  blit,
  cellX,
  cellY,
  disc,
  frame,
  icon,
  px,
  py,
  ring,
  type Layer,
} from './kit';
import { paintSheet } from './paper';
import {
  drawBelts,
  drawFans,
  drawKeep,
  drawRulers,
  drawSteam,
} from './terrain';
import { TowerArt } from './towers';
import { ToyArt, flightHeight, toyRadius, toyTop } from './toys';

type Ctx = CanvasRenderingContext2D;

export interface BoardView {
  time: number;
  /** A block being aimed, with whether it may be laid there. */
  ghost: {
    cells: number[];
    paint: Parameters<typeof blockSquare>[3];
    ok: boolean;
    field: Int16Array | null;
  } | null;
  selected: number | null;
  /** Reach to show around the selected square, in squares. */
  range: number | null;
  cursor: [number, number] | null;
  hovered: Enemy | null;
  /** Seconds left of the toy box flinching. */
  keepHurt: number;
  hammering: boolean;
  /** A phone shows the sheet half size, so routes and reach are drawn heavier. */
  bold: boolean;
}

interface Standing {
  y: number;
  what: Tower | Enemy | Bastion;
}

/** Kept short of the tape that holds the sheet's corners. */
const HEADER = BOARD.y - 14;

/** Toys this small die in a hit or two; a bar apiece would only be noise. */
const SWARM_SIZE = 0.25;

// A wide or tall toy at the edge of the sheet is eased inward, so it is not
// sliced by the frame or the numbers above it.
const across = (e: Enemy, lane: number): number =>
  Math.max(toyRadius(e.kind) * 1.2, px(e.x) + lane);
const down = (e: Enemy, lane: number): number =>
  Math.max(HEADER + toyTop(e.kind) * 0.85, py(e.y) + lane);

const byDepth = (a: Standing, b: Standing) => a.y - b.y;

export class BoardArt {
  readonly toys = new ToyArt();
  private readonly crowd = new Crowd();
  private readonly pool: Standing[] = [];
  private readonly order: Standing[] = [];
  readonly towers = new TowerArt();
  private readonly blocks = new BlockLayer();
  private sheet: { index: number; layer: Layer } | null = null;

  reset(): void {
    this.sheet = null;
    this.blocks.reset();
    this.crowd.reset();
    this.order.length = 0;
    this.pool.length = 0;
  }

  private paper(world: World): Layer {
    if (this.sheet?.index !== world.mapIndex) {
      this.sheet = {
        index: world.mapIndex,
        layer: paintSheet(MAPS[world.mapIndex], world.layout),
      };
      this.blocks.reset();
      // Only hold poses for the toys that march on this sheet.
      this.toys.reset();
    }
    return this.sheet.layer;
  }

  draw(ctx: Ctx, world: World, view: BoardView, effects: Effects): void {
    // Belts, fans, flags and steam only decorate, so Reduce motion stills them.
    const time = idleTime(view.time);
    blit(ctx, this.paper(world), 0, 0);
    dimScenery(ctx, BOARD.x, BOARD.y, BOARD.w, BOARD.h, 0.25);
    drawBelts(ctx, world.layout, time);
    this.drawRoutes(ctx, world, view);
    this.blocks.draw(ctx, world);
    drawRulers(ctx, world.layout, rulerPhase(world.wave));
    drawFans(ctx, world.layout, time);
    drawKeep(
      ctx,
      world.layout,
      time,
      view.keepHurt,
      world.keepHp / world.keepMax
    );
    if (view.selected !== null) this.drawSelection(ctx, world, view);
    this.drawStanding(ctx, world, view);
    drawSteam(ctx, world.layout, time);
    effects.drawShots(ctx, world.shots);
    effects.draw(ctx);
    if (view.ghost) this.drawGhost(ctx, view.ghost);
    if (view.cursor) this.drawCursor(ctx, view.cursor, view.hammering);
    this.drawHeader(ctx, world);
  }

  /** The bench above the sheet, again: tall toys walk behind the numbers. */
  private drawHeader(ctx: Ctx, world: World): void {
    const { canvas, w } = this.paper(world);
    const k = canvas.width / w;
    ctx.drawImage(canvas, 0, 0, canvas.width, HEADER * k, 0, 0, w, HEADER);
  }

  private line(ctx: Ctx, cells: readonly number[]): void {
    ctx.beginPath();
    cells.forEach((cell, i) => {
      const x = cellX(colOf(cell)) + CELL / 2;
      const y = cellY(rowOf(cell)) + CELL / 2;
      if (i) ctx.lineTo(x, y);
      else ctx.moveTo(x, y);
    });
    ctx.stroke();
  }

  /** The pencilled way from each drawer to the toy box. */
  private drawRoutes(ctx: Ctx, world: World, view: BoardView): void {
    const building = world.phase === 'build';
    const preview = view.ghost?.field;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const heavy = view.bold ? 2 : 1;
    ctx.setLineDash([3, 11]);
    ctx.lineDashOffset = -(idleTime(view.time) * 26) % 14;
    ctx.lineWidth = (building ? 4 : 3) * heavy;
    ctx.strokeStyle = preview
      ? 'rgba(219,233,255,0.28)'
      : building
        ? 'rgba(219,233,255,0.85)'
        : 'rgba(219,233,255,0.34)';
    for (const path of routes(world)) this.line(ctx, path);
    if (preview) {
      const ways = world.layout.entries.map(door => route(preview, door));
      if (view.bold) {
        // A dark bed keeps the new way clear of the pencil lines.
        ctx.setLineDash([]);
        ctx.lineWidth = 15;
        ctx.strokeStyle = 'rgba(8,16,32,0.65)';
        for (const way of ways) this.line(ctx, way);
      }
      ctx.setLineDash(view.bold ? [13, 11] : [10, 7]);
      ctx.lineDashOffset = -(idleTime(view.time) * 34) % (view.bold ? 24 : 17);
      ctx.lineWidth = view.bold ? 9 : 5;
      ctx.strokeStyle = '#ffe27a';
      for (const way of ways) this.line(ctx, way);
    }
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
    ctx.lineCap = 'butt';
  }

  private drawSelection(ctx: Ctx, world: World, view: BoardView): void {
    const cell = view.selected as number;
    const x = cellX(colOf(cell)) + CELL / 2;
    const y = cellY(rowOf(cell)) + CELL / 2;
    if (view.range) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(BOARD.x, BOARD.y, BOARD.w, BOARD.h);
      ctx.clip();
      const fill = view.bold ? 0.17 : 0.09;
      disc(ctx, x, y, view.range * CELL, `rgba(255,255,255,${fill})`);
      if (view.bold) {
        ring(ctx, x, y, view.range * CELL, 'rgba(8,16,32,0.7)', 9);
      }
      ctx.setLineDash(view.bold ? [14, 9] : [8, 6]);
      ring(ctx, x, y, view.range * CELL, '#ffffff', view.bold ? 5 : 2);
      ctx.setLineDash([]);
      ctx.restore();
    }
    frame(
      ctx,
      x - CELL / 2 + 1,
      y - CELL / 2 - liftAt(world, cell) + 1,
      CELL - 2,
      CELL - 2,
      6,
      '#ffffff',
      3
    );
  }

  /**
   * Towers, pennants and walkers go down back to front, so each stands in
   * front of whatever is behind it. Flyers pass over the lot.
   */
  private drawStanding(ctx: Ctx, world: World, view: BoardView): void {
    const { time } = view;
    let n = 0;
    const add = (y: number, what: Standing['what']) => {
      const item = (this.pool[n] ??= { y: 0, what });
      item.y = y;
      item.what = what;
      n++;
    };
    for (const tower of world.towers) {
      add(cellY(rowOf(tower.cell)) + CELL * 0.6, tower);
    }
    for (const bastion of world.bastions) {
      const at = poleAt(world, bastion);
      if (at) add(at[1] + FORT_LIFT, bastion);
    }
    for (const e of world.enemies) {
      if (!e.alive) continue;
      const seen = this.crowd.of(e, time);
      const air = ENEMIES[e.kind].flying ? BOARD.h : 0;
      add(down(e, seen.oy) + toyRadius(e.kind) * 0.85 + air, e);
    }
    this.order.length = n;
    for (let i = 0; i < n; i++) this.order[i] = this.pool[i];
    this.order.sort(byDepth);
    for (const { what } of this.order) {
      if ('across' in what) {
        const [x, y] = poleAt(world, what) as [number, number];
        pennant(ctx, what.crest, x, y, idleTime(time));
      } else if ('level' in what) {
        this.towers.draw(
          ctx,
          what,
          cellX(colOf(what.cell)) + CELL / 2,
          cellY(rowOf(what.cell)) + CELL / 2 - liftAt(world, what.cell),
          idleTime(time)
        );
      } else {
        const seen = this.crowd.of(what, time);
        const hidden =
          what.kind === 'bunny' &&
          what.markT <= 0 &&
          !this.spotted(world, what);
        this.toys.draw(
          ctx,
          what,
          across(what, seen.ox),
          down(what, seen.oy),
          seen.facing,
          time,
          hidden
        );
      }
    }
    for (const e of world.enemies) {
      if (e.alive && e.under <= 0) this.drawStatus(ctx, e, view);
    }
    // High contrast: square corners round every toy that is marching on you.
    for (const e of world.enemies) {
      if (!e.alive || e.under > 0) continue;
      const seen = this.crowd.of(e, time);
      const r = toyRadius(e.kind);
      const y = down(e, seen.oy) - flightHeight(e.kind);
      markBox(ctx, 'danger', across(e, seen.ox) - r, y - r, r * 2, r * 2, 3, 2);
    }
    if (view.hovered?.alive) {
      const e = view.hovered;
      const seen = this.crowd.of(e, time);
      ring(
        ctx,
        across(e, seen.ox),
        down(e, seen.oy) - flightHeight(e.kind),
        toyRadius(e.kind) + 8,
        '#ffffff',
        2
      );
    }
  }

  /** Does any tower know where this fuzzy one is? */
  private spotted(world: World, enemy: Enemy): boolean {
    return world.towers.some(tower => {
      const reveals =
        tower.kind === 'chalk' ||
        crestsOf(world, tower.cell).includes('lookout');
      // Only the towers that can tell are worth working out in full.
      if (!reveals) {
        const dx = enemy.x - (colOf(tower.cell) + 0.5);
        const dy = enemy.y - (rowOf(tower.cell) + 0.5);
        return Math.hypot(dx, dy) <= 1.6;
      }
      return canSee(enemy, tower, effectiveStats(world, tower));
    });
  }

  /** Health and what is afflicting a toy, each with its own shape. */
  private drawStatus(ctx: Ctx, e: Enemy, view: BoardView): void {
    const { time } = view;
    const def = ENEMIES[e.kind];
    const seen = this.crowd.of(e, time);
    const r = toyRadius(e.kind);
    const x = across(e, seen.ox);
    const y = down(e, seen.oy) - flightHeight(e.kind);
    if (e.slowT > 0 || e.glueT > 0) {
      // A glue puddle dragged along.
      ctx.fillStyle = 'rgba(206,228,80,0.85)';
      for (const [dx, dy, s] of [
        [-0.7, 0.75, 3.5],
        [0.1, 0.95, 2.5],
        [0.75, 0.7, 3],
      ]) {
        disc(ctx, x + dx * r, y + dy * r, s, 'rgba(206,228,80,0.85)');
      }
    }
    if (e.freezeT > 0) {
      frame(ctx, x - r - 3, y - r - 3, r * 2 + 6, r * 2 + 6, 5, '#e9fbff', 2.5);
    }
    if (e.markT > 0) {
      // Chalk crosshair.
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + (e.bull ? idleTime(time) * 2 : 0);
        ctx.moveTo(x + Math.cos(a) * (r + 1), y + Math.sin(a) * (r + 1));
        ctx.lineTo(x + Math.cos(a) * (r + 8), y + Math.sin(a) * (r + 8));
      }
      ctx.stroke();
    }
    if (e.stunT > 0) {
      for (let i = 0; i < 3; i++) {
        const a = idleTime(time) * 7 + (i * Math.PI * 2) / 3;
        disc(
          ctx,
          x + Math.cos(a) * r * 0.8,
          y - r - 4 + Math.sin(a) * 3,
          2.4,
          '#ffe27a'
        );
      }
    }
    if (e.hasteT > 0) {
      ctx.strokeStyle = 'rgba(255,190,120,0.8)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (const s of [-0.45, 0.45]) {
        ctx.moveTo(
          x - e.dx * (r + 4) - e.dy * s * r,
          y - e.dy * (r + 4) + e.dx * s * r
        );
        ctx.lineTo(
          x - e.dx * (r + 14) - e.dy * s * r,
          y - e.dy * (r + 14) + e.dx * s * r
        );
      }
      ctx.stroke();
    }
    // Only the freshly hit show their health, and a swarm of little ones none
    // at all, so a column stays legible.
    const recent = time - seen.hurtAt < BAR_SECONDS && def.size > SWARM_SIZE;
    if (!def.boss && !(e.hp < e.maxHp && (recent || view.hovered === e))) {
      return;
    }
    const w = def.boss ? 64 : Math.max(22, r * 1.6);
    const top = Math.max(HEADER + 2, y - toyTop(e.kind) - 7);
    ctx.fillStyle = 'rgba(8,12,24,0.8)';
    const thick = def.boss ? 9 : 6;
    ctx.fillRect(x - w / 2 - 1, top - 1, w + 2, thick);
    const share = Math.max(0, e.hp / e.maxHp);
    ctx.fillStyle = share > 0.5 ? C.good : share > 0.25 ? C.brass : C.bad;
    ctx.fillRect(x - w / 2, top, w * share, thick - 2);
  }

  private drawGhost(ctx: Ctx, ghost: NonNullable<BoardView['ghost']>): void {
    const { cells, paint, ok } = ghost;
    ctx.globalAlpha = ok ? 0.88 : 0.55;
    for (const cell of cells) {
      blockSquare(
        ctx,
        cellX(colOf(cell)),
        cellY(rowOf(cell)),
        paint,
        NO_JOINS,
        cell
      );
    }
    ctx.globalAlpha = 1;
    for (const cell of cells) {
      const x = cellX(colOf(cell));
      const y = cellY(rowOf(cell)) - LIFT;
      frame(
        ctx,
        x + 2,
        y + 2,
        CELL - 4,
        CELL - 4,
        5,
        ok ? '#ffffff' : C.bad,
        3
      );
      if (!ok) icon(ctx, 'cross', x + CELL / 2, y + CELL / 2, 13, C.bad);
    }
  }

  private drawCursor(
    ctx: Ctx,
    [col, row]: [number, number],
    hammering: boolean
  ): void {
    const x = cellX(col);
    const y = cellY(row);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (const [cx, cy, dx, dy] of [
      [x, y, 1, 1],
      [x + CELL, y, -1, 1],
      [x, y + CELL, 1, -1],
      [x + CELL, y + CELL, -1, -1],
    ]) {
      ctx.moveTo(cx + dx * 13, cy);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx, cy + dy * 13);
    }
    ctx.stroke();
    if (hammering) icon(ctx, 'hammer', x + CELL / 2, y + CELL / 2, 14, '#fff');
  }

  /** A red edge when the box takes a bite. */
  drawHurt(ctx: Ctx, hurt: number): void {
    if (hurt <= 0) return;
    ctx.globalAlpha = screenFlash(Math.min(0.55, hurt));
    frame(ctx, BOARD.x - 2, BOARD.y - 2, BOARD.w + 4, BOARD.h + 4, 4, C.bad, 8);
    ctx.globalAlpha = 1;
  }
}
