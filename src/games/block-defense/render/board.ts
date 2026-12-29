// The sheet in play, painted back to front: paper, moving ground, the way the
// toys will walk, blocks and towers, the toys themselves, then anything the
// player is aiming.

import { flashAlpha } from '@/games/shared/fx/juice';
import { ENEMIES } from '../content/enemies';
import { MAPS } from '../content/maps';
import { canSee } from '../sim/battle';
import { colOf, route, rowOf, rulerPhase } from '../sim/board';
import { crestsOf, effectiveStats } from '../sim/effective';
import type { Enemy, Tower } from '../sim/types';
import { routes, type World } from '../sim/world';
import { BlockLayer, LIFT, blockSquare, NO_JOINS } from './blocks';
import type { Effects } from './effects';
import {
  BOARD,
  C,
  CELL,
  blit,
  box,
  cellX,
  cellY,
  disc,
  frame,
  icon,
  px,
  py,
  ring,
  text,
  type Layer,
} from './kit';
import { paintSheet } from './paper';
import { drawBelts, drawFans, drawKeep, drawRulers } from './terrain';
import { TowerArt } from './towers';
import { ToyArt } from './toys';

type Ctx = CanvasRenderingContext2D;

export interface BoardView {
  time: number;
  /** A block being aimed, with whether it may be laid there. */
  ghost: { cells: number[]; paint: Parameters<typeof blockSquare>[3]; ok: boolean; field: Int16Array | null } | null;
  selected: number | null;
  /** Reach to show around the selected square, in squares. */
  range: number | null;
  cursor: [number, number] | null;
  hovered: Enemy | null;
  /** Seconds left of the toy box flinching. */
  keepHurt: number;
  hammering: boolean;
}

export class BoardArt {
  readonly toys = new ToyArt();
  readonly towers = new TowerArt();
  private readonly blocks = new BlockLayer();
  private sheet: { index: number; layer: Layer } | null = null;

  reset(): void {
    this.sheet = null;
    this.blocks.reset();
  }

  private paper(world: World): Layer {
    if (this.sheet?.index !== world.mapIndex) {
      this.sheet = {
        index: world.mapIndex,
        layer: paintSheet(MAPS[world.mapIndex], world.layout),
      };
      this.blocks.reset();
    }
    return this.sheet.layer;
  }

  draw(ctx: Ctx, world: World, view: BoardView, effects: Effects): void {
    const { time } = view;
    blit(ctx, this.paper(world), 0, 0);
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
    if (view.selected !== null) this.drawSelection(ctx, view);
    for (const tower of world.towers) this.drawTower(ctx, tower, time);
    this.drawToys(ctx, world, view);
    effects.drawShots(ctx, world.shots);
    effects.draw(ctx);
    if (view.ghost) this.drawGhost(ctx, view.ghost);
    if (view.cursor) this.drawCursor(ctx, view.cursor, view.hammering);
  }

  private drawTower(ctx: Ctx, tower: Tower, time: number): void {
    this.towers.draw(
      ctx,
      tower,
      cellX(colOf(tower.cell)) + CELL / 2,
      cellY(rowOf(tower.cell)) + CELL / 2 - LIFT,
      time
    );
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
    ctx.setLineDash([3, 11]);
    ctx.lineDashOffset = -(view.time * 26) % 14;
    ctx.lineWidth = building ? 4 : 3;
    ctx.strokeStyle = preview
      ? 'rgba(219,233,255,0.28)'
      : building
        ? 'rgba(219,233,255,0.85)'
        : 'rgba(219,233,255,0.34)';
    for (const path of routes(world)) this.line(ctx, path);
    if (preview) {
      ctx.setLineDash([10, 7]);
      ctx.lineDashOffset = -(view.time * 34) % 17;
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#ffe27a';
      for (const door of world.layout.entries) {
        this.line(ctx, route(preview, door));
      }
    }
    ctx.setLineDash([]);
    ctx.lineDashOffset = 0;
    ctx.lineCap = 'butt';
  }

  private drawSelection(ctx: Ctx, view: BoardView): void {
    const cell = view.selected as number;
    const x = cellX(colOf(cell)) + CELL / 2;
    const y = cellY(rowOf(cell)) + CELL / 2;
    if (view.range) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(BOARD.x, BOARD.y, BOARD.w, BOARD.h);
      ctx.clip();
      disc(ctx, x, y, view.range * CELL, 'rgba(255,255,255,0.09)');
      ctx.setLineDash([8, 6]);
      ring(ctx, x, y, view.range * CELL, '#ffffff', 2);
      ctx.setLineDash([]);
      ctx.restore();
    }
    frame(
      ctx,
      x - CELL / 2 + 1,
      y - CELL / 2 - LIFT + 1,
      CELL - 2,
      CELL - 2,
      6,
      '#ffffff',
      3
    );
  }

  private drawToys(ctx: Ctx, world: World, view: BoardView): void {
    const { time } = view;
    // Walkers first, then anything in the air.
    for (const flying of [false, true]) {
      for (const e of world.enemies) {
        if (!e.alive || !!ENEMIES[e.kind].flying !== flying) continue;
        const x = px(e.x);
        const y = py(e.y);
        const hidden =
          e.kind === 'bunny' && e.markT <= 0 && !this.spotted(world, e);
        this.toys.draw(ctx, e, x, y, time, hidden);
      }
    }
    for (const e of world.enemies) {
      if (e.alive && e.under <= 0) this.drawStatus(ctx, e, time);
    }
    if (view.hovered?.alive) {
      const e = view.hovered;
      ring(
        ctx,
        px(e.x),
        py(e.y),
        ENEMIES[e.kind].size * CELL + 8,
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
  private drawStatus(ctx: Ctx, e: Enemy, time: number): void {
    const def = ENEMIES[e.kind];
    const r = def.size * CELL;
    const x = px(e.x);
    const y = py(e.y) - (def.flying ? 13 : 0);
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
        const a = (i * Math.PI) / 2 + (e.bull ? time * 2 : 0);
        ctx.moveTo(x + Math.cos(a) * (r + 1), y + Math.sin(a) * (r + 1));
        ctx.lineTo(x + Math.cos(a) * (r + 8), y + Math.sin(a) * (r + 8));
      }
      ctx.stroke();
    }
    if (e.stunT > 0) {
      for (let i = 0; i < 3; i++) {
        const a = time * 7 + (i * Math.PI * 2) / 3;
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
        ctx.moveTo(x - e.dx * (r + 4) - e.dy * s * r, y - e.dy * (r + 4) + e.dx * s * r);
        ctx.lineTo(x - e.dx * (r + 14) - e.dy * s * r, y - e.dy * (r + 14) + e.dx * s * r);
      }
      ctx.stroke();
    }
    if (def.boss) return;
    if (e.hp >= e.maxHp) return;
    const w = Math.max(20, r * 2);
    const top = y - r - 9;
    ctx.fillStyle = 'rgba(8,12,24,0.8)';
    ctx.fillRect(x - w / 2 - 1, top - 1, w + 2, 6);
    const share = Math.max(0, e.hp / e.maxHp);
    ctx.fillStyle = share > 0.5 ? C.good : share > 0.25 ? C.brass : C.bad;
    ctx.fillRect(x - w / 2, top, w * share, 4);
  }

  /** A wide bar along the top for whichever bosses are on the sheet. */
  drawBossBar(ctx: Ctx, world: World, time: number): void {
    let row = 0;
    for (const e of world.enemies) {
      const def = ENEMIES[e.kind];
      if (!e.alive || !def.boss) continue;
      const y = BOARD.y + 8 + row * 30;
      box(ctx, BOARD.x + 130, y, BOARD.w - 260, 26, 6, 'rgba(20,10,6,0.82)');
      const share = Math.max(0, e.hp / e.maxHp);
      box(
        ctx,
        BOARD.x + 133,
        y + 3,
        (BOARD.w - 266) * share,
        20,
        4,
        '#b8473a'
      );
      text(ctx, def.name, BOARD.x + BOARD.w / 2, y + 14, {
        size: 16,
        color: C.cream,
        align: 'center',
        shadow: true,
      });
      cogMarks(ctx, BOARD.x + 143, y + 13, time);
      row++;
    }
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
      frame(ctx, x + 2, y + 2, CELL - 4, CELL - 4, 5, ok ? '#ffffff' : C.bad, 3);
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
    ctx.globalAlpha = flashAlpha(Math.min(0.55, hurt));
    frame(ctx, BOARD.x - 2, BOARD.y - 2, BOARD.w + 4, BOARD.h + 4, 4, C.bad, 8);
    ctx.globalAlpha = 1;
  }
}

function cogMarks(ctx: Ctx, x: number, y: number, time: number): void {
  disc(ctx, x, y, 7, '#f0b429');
  disc(ctx, x + Math.cos(time * 3) * 3, y + Math.sin(time * 3) * 3, 2, '#5a3a08');
}
