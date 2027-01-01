// The sheet in play, painted back to front: paper, moving ground, the way the
// toys will walk, blocks and towers, the toys themselves, then anything the
// player is aiming.

import {
  dimScenery,
  idleTime,
  markBox,
  screenFlash,
} from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { ENEMIES } from '../content/enemies';
import { MAPS } from '../content/maps';
import { canSee } from '../sim/battle';
import { cellAt, colOf, route, rowOf, rulerPhase } from '../sim/board';
import { FLAT, type Grid } from './grid';
import { crestsOf, effectiveStats } from '../sim/effective';
import type { Bastion, Enemy, Tower } from '../sim/types';
import {
  routes,
  towerAt,
  towerCost,
  towerUnlocked,
  type World,
} from '../sim/world';
import { TOWER_KINDS } from '../content/towers';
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
  disc,
  frame,
  icon,
  makeLayer,
  ring,
  type Layer,
} from './kit';
import { paintSheet, woodGrain, type Paper } from './paper';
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
  /** Which way round the sheet is drawn. */
  grid: Grid;
  /** Pixels per sheet unit, so the still layers are painted at their size. */
  detail: number;
  /**
   * On a tall screen, the band of canvas the sheet owns (sheet pixels). Desk,
   * sheet and blocks are then one opaque picture, repainted only when they
   * change: three screen-sized copies a frame would be too many for a phone.
   */
  band: { x: number; y: number; w: number; h: number } | null;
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
const across = (grid: Grid, e: Enemy, lane: number): number =>
  Math.max(
    toyRadius(e.kind) * 1.2,
    Math.min(
      grid.board.x + grid.board.w + 10 - toyRadius(e.kind) * 1.2,
      grid.x(e.x, e.y) + lane
    )
  );
const down = (grid: Grid, e: Enemy, lane: number): number =>
  Math.max(HEADER + toyTop(e.kind) * 0.85, grid.y(e.x, e.y) + lane);

const byDepth = (a: Standing, b: Standing) => a.y - b.y;

/** Could the player stand some tower on this square right now? */
const canArm = (world: World, cell: number): boolean =>
  !!world.blocks[cell] &&
  !towerAt(world, cell) &&
  TOWER_KINDS.some(
    kind =>
      towerUnlocked(world, kind) && towerCost(world, kind, cell) <= world.cogs
  );

export class BoardArt {
  readonly toys = new ToyArt();
  private readonly crowd = new Crowd();
  private readonly pool: Standing[] = [];
  private readonly order: Standing[] = [];
  readonly towers = new TowerArt();
  private readonly blocks = new BlockLayer();
  private sheet: { key: string; paper: Paper } | null = null;
  private base: { key: string; layer: Layer } | null = null;
  private grid: Grid = FLAT;

  reset(): void {
    this.sheet = null;
    this.base = null;
    this.blocks.reset();
    this.crowd.reset();
    this.order.length = 0;
    this.pool.length = 0;
  }

  private paper(world: World, view: BoardView): Paper {
    const { grid, detail } = view;
    const desk = !view.band;
    const key = `${world.mapIndex}:${grid.turned}:${desk}:${detail}`;
    if (this.sheet?.key !== key) {
      this.sheet = {
        key,
        paper: paintSheet(
          MAPS[world.mapIndex],
          world.layout,
          grid,
          desk,
          detail
        ),
      };
      this.blocks.reset();
      // Only hold poses for the toys that march on this sheet.
      this.toys.reset();
    }
    return this.sheet.paper;
  }

  draw(ctx: Ctx, world: World, view: BoardView, effects: Effects): void {
    // Belts, fans, flags and steam only decorate, so Reduce motion stills them.
    const time = idleTime(view.time);
    const { grid } = view;
    this.grid = grid;
    const { x, y, w, h } = grid.board;
    const paper = this.paper(world, view);
    if (view.band) {
      // A shaken picture leaves an edge bare for a moment.
      // The fill shakes too, so it reaches past the band on every side.
      if (effects.shake.x || effects.shake.y) {
        const { x: bx, y: by, w: bw, h: bh } = view.band;
        ctx.fillStyle = C.desk;
        ctx.fillRect(bx - 24, by - 24, bw + 48, bh + 48);
      }
      const base = this.composite(world, view, paper, effects);
      blit(ctx, base, view.band.x, view.band.y);
      drawBelts(ctx, world.layout, time, grid);
      this.drawRoutes(ctx, world, view);
    } else {
      blit(ctx, paper.layer, paper.x, paper.y);
      dimScenery(ctx, x, y, w, h, 0.25);
      drawBelts(ctx, world.layout, time, grid);
      this.drawRoutes(ctx, world, view);
      this.blocks.draw(ctx, world, grid, view.detail, effects.falling());
    }
    drawRulers(ctx, world.layout, rulerPhase(world.wave), grid);
    drawFans(ctx, world.layout, time, grid);
    drawKeep(
      ctx,
      world.layout,
      time,
      view.keepHurt,
      world.keepHp / world.keepMax,
      grid
    );
    if (view.selected !== null) this.drawSelection(ctx, world, view);
    effects.drawFresh(ctx, cell => canArm(world, cell));
    this.drawStanding(ctx, world, view);
    drawSteam(ctx, world.layout, time, grid);
    effects.drawDrops(ctx);
    effects.drawShots(ctx, world.shots);
    effects.draw(ctx);
    if (view.ghost) this.drawGhost(ctx, view.ghost);
    if (view.cursor) this.drawCursor(ctx, view.cursor, view.hammering);
    if (!view.band) this.drawHeader(ctx, paper);
  }

  /** Desk, sheet and blocks together, as a tall screen shows them. */
  private composite(
    world: World,
    view: BoardView,
    paper: Paper,
    effects: Effects
  ): Layer {
    const band = view.band as NonNullable<BoardView['band']>;
    const { grid, detail } = view;
    const falling = effects.falling();
    const key = `${this.sheet?.key}:${world.version}:${world.bastions.map(b => b.crest).join()}:${falling ? [...falling].join('.') : ''}:${band.w}:${band.h}:${getPlayerSettings().highContrast}`;
    if (this.base?.key === key) return this.base.layer;
    const layer =
      this.base?.layer ?? makeLayer(band.w, band.h, detail, true);
    const { ctx } = layer;
    ctx.save();
    ctx.translate(-band.x, -band.y);
    woodGrain(ctx, band.x, band.y, band.w, band.h, C.desk, 7, 0.22);
    blit(ctx, paper.layer, paper.x, paper.y);
    const { x, y, w, h } = grid.board;
    dimScenery(ctx, x, y, w, h, 0.25);
    this.blocks.draw(ctx, world, grid, detail, falling);
    ctx.restore();
    this.base = { key, layer };
    return layer;
  }

  /** The bench above the sheet, again: tall toys walk behind the numbers. */
  private drawHeader(ctx: Ctx, paper: Paper): void {
    const { canvas, w } = paper.layer;
    const k = canvas.width / w;
    ctx.drawImage(canvas, 0, 0, canvas.width, HEADER * k, 0, 0, w, HEADER);
  }

  private line(ctx: Ctx, cells: readonly number[]): void {
    ctx.beginPath();
    cells.forEach((cell, i) => {
      const x = this.grid.left(cell) + CELL / 2;
      const y = this.grid.top(cell) + CELL / 2;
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
    this.grid = view.grid;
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
    const { grid } = view;
    const x = grid.left(cell) + CELL / 2;
    const y = grid.top(cell) + CELL / 2;
    if (view.range) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(grid.board.x, grid.board.y, grid.board.w, grid.board.h);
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
    const { time, grid } = view;
    const turn = grid.turned ? Math.PI / 2 : 0;
    let n = 0;
    const add = (y: number, what: Standing['what']) => {
      const item = (this.pool[n] ??= { y: 0, what });
      item.y = y;
      item.what = what;
      n++;
    };
    for (const tower of world.towers) {
      add(grid.top(tower.cell) + CELL * 0.6, tower);
    }
    for (const bastion of world.bastions) {
      const at = poleAt(world, bastion, grid);
      if (at) add(at[1] + FORT_LIFT, bastion);
    }
    for (const e of world.enemies) {
      if (!e.alive) continue;
      const seen = this.crowd.of(e, time, grid);
      const air = ENEMIES[e.kind].flying ? BOARD.y + grid.board.h : 0;
      add(down(grid, e, seen.oy) + toyRadius(e.kind) * 0.85 + air, e);
    }
    this.order.length = n;
    for (let i = 0; i < n; i++) this.order[i] = this.pool[i];
    this.order.sort(byDepth);
    for (const { what } of this.order) {
      if ('across' in what) {
        const [x, y] = poleAt(world, what, grid) as [number, number];
        pennant(ctx, what.crest, x, y, idleTime(time));
      } else if ('level' in what) {
        this.towers.draw(
          ctx,
          what,
          grid.left(what.cell) + CELL / 2,
          grid.top(what.cell) + CELL / 2 - liftAt(world, what.cell),
          idleTime(time),
          turn
        );
      } else {
        const seen = this.crowd.of(what, time, grid);
        const hidden =
          what.kind === 'bunny' &&
          what.markT <= 0 &&
          !this.spotted(world, what);
        this.toys.draw(
          ctx,
          what,
          across(grid, what, seen.ox),
          down(grid, what, seen.oy),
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
      const seen = this.crowd.of(e, time, grid);
      const r = toyRadius(e.kind);
      const y = down(grid, e, seen.oy) - flightHeight(e.kind);
      const x = across(grid, e, seen.ox);
      markBox(ctx, 'danger', x - r, y - r, r * 2, r * 2, 3, 2);
    }
    if (view.hovered?.alive) {
      const e = view.hovered;
      const seen = this.crowd.of(e, time, grid);
      ring(
        ctx,
        across(grid, e, seen.ox),
        down(grid, e, seen.oy) - flightHeight(e.kind),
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
    const { time, grid } = view;
    const def = ENEMIES[e.kind];
    const seen = this.crowd.of(e, time, grid);
    const r = toyRadius(e.kind);
    const x = across(grid, e, seen.ox);
    const y = down(grid, e, seen.oy) - flightHeight(e.kind);
    const [hx, hy] = grid.dir(e.dx, e.dy);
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
          x - hx * (r + 4) - hy * s * r,
          y - hy * (r + 4) + hx * s * r
        );
        ctx.lineTo(
          x - hx * (r + 14) - hy * s * r,
          y - hy * (r + 14) + hx * s * r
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
    const { grid } = this;
    ctx.globalAlpha = ok ? 0.88 : 0.55;
    // Back to front, so a standing piece keeps its own faces in order.
    const order = [...cells].sort((a, b) => grid.top(a) - grid.top(b));
    for (const cell of order) {
      blockSquare(
        ctx,
        grid.left(cell),
        grid.top(cell),
        paint,
        NO_JOINS,
        cell
      );
    }
    ctx.globalAlpha = 1;
    for (const cell of cells) {
      const x = grid.left(cell);
      const y = grid.top(cell) - LIFT;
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
    const cell = cellAt(col, row);
    const x = this.grid.left(cell);
    const y = this.grid.top(cell);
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
    const { x, y, w, h } = this.grid.board;
    ctx.globalAlpha = screenFlash(Math.min(0.6, hurt));
    frame(ctx, x - 2, y - 2, w + 4, h + 4, 4, C.bad, 10);
    ctx.globalAlpha = 1;
  }
}
