// Everything that flies, flashes or falls: turns the battle's events into
// splinters and cogs, and draws shots in the air. Positions arrive in squares
// of the field and are kept as sheet pixels of the grid in use.

import { getPlayerSettings } from '@/lib/playerSettings';
import {
  Shake,
  ParticlePool,
  createRng,
  flashAlpha,
} from '@/games/shared/fx/juice';
import { ENEMIES } from '../content/enemies';
import type { Paint, Shot, SimEvent } from '../sim/types';
import { LIFT, NO_JOINS, blockSquare } from './blocks';
import { FLAT, type Grid } from './grid';
import {
  C,
  CELL,
  box,
  cog,
  disc,
  font,
  frame,
  icon,
  ring,
  text,
} from './kit';

type Ctx = CanvasRenderingContext2D;

interface Ring {
  x: number;
  y: number;
  r: number;
  t: number;
  life: number;
  color: string;
  width: number;
}

interface Line {
  points: number[];
  t: number;
  life: number;
  color: string;
  width: number;
  jagged: boolean;
}

interface Float {
  x: number;
  y: number;
  t: number;
  value: string;
  color: string;
  size: number;
  cog: boolean;
  /** Cogs picked up here, so neighbours can add to one number. */
  cogs?: number;
}

/** A block coming down onto the sheet. */
interface Drop {
  cells: number[];
  paint: Paint;
  t: number;
  landed: boolean;
}

/** A spring or a gear thrown off a toy, or a cog of confetti. */
interface Part {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
  r: number;
  color: string;
}

interface Flash {
  x: number;
  y: number;
  t: number;
}

/** Height of a tower's head above the floor, in pixels. */
const MUZZLE = 20;
const MAX_RINGS = 40;
const MAX_LINES = 24;
const MAX_FLOATS = 24;
const MAX_PARTS = 60;
const MAX_FLASHES = 16;
/** How long a block takes to come down. */
export const DROP_SECONDS = 0.15;
/** How long the dust and the flash of its landing last. */
const SETTLE_SECONDS = 0.22;
const FLASH_SECONDS = 0.08;
export const BANNER_SECONDS = 1.9;
/** How long a new block invites a tower. */
const FRESH_SECONDS = 3.4;

const CHIPS = ['#d8503f', '#f0b429', '#6b9f45', '#b9c4cc', '#f2e8d8'];

export class Effects {
  private readonly bits = new ParticlePool(260);
  private rings: Ring[] = [];
  private lines: Line[] = [];
  private floats: Float[] = [];
  private drops: Drop[] = [];
  private fresh: { cells: number[]; t: number } | null = null;
  private parts: Part[] = [];
  private flashes: Flash[] = [];
  private banner: { title: string; sub: string; t: number } | null = null;
  private readonly rand = createRng(20261229);
  readonly shake = new Shake();
  grid: Grid = FLAT;

  reset(): void {
    this.bits.clear();
    this.rings = [];
    this.lines = [];
    this.floats = [];
    this.drops = [];
    this.fresh = null;
    this.parts = [];
    this.flashes = [];
    this.banner = null;
    this.shake.reset();
  }

  /** A block has just been laid on these squares. */
  laid(cells: readonly number[], paint: Paint): void {
    this.drops.push({ cells: [...cells], paint, t: 0, landed: false });
    this.fresh = { cells: [...cells], t: 0 };
    // With motion reduced the block is simply there, outlined as it settles.
    if (getPlayerSettings().reducedMotion) {
      const drop = this.drops[this.drops.length - 1];
      drop.t = DROP_SECONDS;
      drop.landed = true;
    }
  }

  /** Squares whose block is still on its way down. */
  falling(): Set<number> | null {
    let set: Set<number> | null = null;
    for (const d of this.drops) {
      if (d.landed) continue;
      set ??= new Set();
      for (const cell of d.cells) set.add(cell);
    }
    return set;
  }

  private land(drop: Drop): void {
    drop.landed = true;
    for (const cell of drop.cells) {
      const x = this.grid.left(cell) + CELL / 2;
      const y = this.grid.top(cell) + CELL;
      // Dust squeezed out from under it.
      this.burst(x - CELL * 0.3, y - 4, 'rgba(219,233,255,0.9)', 2, 80);
      this.burst(x + CELL * 0.3, y - 4, '#f3d9a8', 2, 80);
    }
    this.shake.add(0.22);
  }

  /** The big word across the sheet, with cogs tumbling past it. */
  announce(title: string, sub: string): void {
    this.banner = { title, sub, t: 0 };
    if (getPlayerSettings().reducedMotion) return;
    const { x, y, w, h } = this.grid.board;
    for (let i = 0; i < 22; i++) {
      this.part({
        x: x + ((i + this.rand()) / 22) * w,
        y: y + h * 0.28 - this.rand() * 60,
        vx: (this.rand() - 0.5) * 70,
        vy: 20 + this.rand() * 90,
        t: 0,
        life: 0.9 + this.rand() * 0.5,
        r: 4 + this.rand() * 5,
        color: i % 3 ? C.brass : C.cream,
      });
    }
  }

  get announcing(): boolean {
    return this.banner !== null;
  }

  private part(part: Part): void {
    if (this.parts.length >= MAX_PARTS) this.parts.shift();
    this.parts.push(part);
  }

  burst(x: number, y: number, color: string, count: number, speed = 110): void {
    for (let i = 0; i < count; i++) {
      const a = this.rand() * Math.PI * 2;
      const v = speed * (0.35 + this.rand() * 0.65);
      this.bits.spawn({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 30,
        life: 0.3 + this.rand() * 0.35,
        size: 2 + this.rand() * 2.5,
        color,
        gravity: 260,
        drag: 2,
      });
    }
  }

  ringAt(
    x: number,
    y: number,
    r: number,
    color: string,
    life = 0.35,
    width = 3
  ): void {
    if (this.rings.length >= MAX_RINGS) this.rings.shift();
    this.rings.push({ x, y, r, t: 0, life, color, width });
  }

  float(
    x: number,
    y: number,
    value: string,
    color: string = C.cream,
    size = 18,
    withCog = false
  ): void {
    if (this.floats.length >= MAX_FLOATS) this.floats.shift();
    const board = this.grid.board;
    const top = board.y + 36;
    this.floats.push({
      // Kept on the sheet, so a word at a drawer's mouth is not cut in half.
      x: Math.max(board.x + 44, Math.min(board.x + board.w - 44, x)),
      y: Math.max(top, y),
      t: 0,
      value,
      color,
      size,
      cog: withCog,
    });
  }

  /** Healers standing together share one ring. */
  private pulse(x: number, y: number, r: number, color: string): void {
    const shared = this.rings.some(
      o => o.color === color && o.t < 0.4 && Math.hypot(o.x - x, o.y - y) < r
    );
    if (!shared) this.ringAt(x, y, r, color, 0.5, 2);
  }

  /** A crowd falling in one spot reads as one rising total, not a smudge. */
  private pickup(x: number, y: number, amount: number, size: number): void {
    const near = this.floats.find(
      f =>
        f.cogs !== undefined &&
        f.t < 0.35 &&
        Math.abs(f.x - x) < CELL &&
        Math.abs(f.y - Math.max(this.grid.board.y + 36, y)) < CELL * 0.75
    );
    if (near) {
      near.cogs = (near.cogs ?? 0) + amount;
      near.value = `+${near.cogs}`;
      near.size = Math.max(near.size, size);
      near.t = 0.08;
      return;
    }
    this.float(x, y, `+${amount}`, C.brass, size, true);
    this.floats[this.floats.length - 1].cogs = amount;
  }

  private line(
    points: number[],
    color: string,
    width: number,
    life: number,
    jagged: boolean
  ): void {
    if (this.lines.length >= MAX_LINES) this.lines.shift();
    this.lines.push({ points, color, width, life, jagged, t: 0 });
  }

  /** The look of one battle event. Sound is chosen by the game. */
  event(e: SimEvent): void {
    // Every event but a zap happens at one point of the field.
    const x = e.t === 'zap' || !('x' in e) ? 0 : this.grid.x(e.x, e.y);
    const y = e.t === 'zap' || !('y' in e) ? 0 : this.grid.y(e.x, e.y);
    switch (e.t) {
      case 'shot':
        if (e.kind === 'pegger' || e.kind === 'longbow') {
          this.burst(x, y - MUZZLE, '#ffe9a8', 2, 60);
        }
        if (e.kind !== 'mallet' && e.kind !== 'glue') {
          if (this.flashes.length >= MAX_FLASHES) this.flashes.shift();
          this.flashes.push({ x, y: y - MUZZLE, t: 0 });
        }
        break;
      case 'hit':
        this.burst(x, y, '#f8ecd2', 3, 70);
        break;
      case 'splash': {
        const glue = e.kind === 'glue';
        this.ringAt(x, y, e.r * CELL, glue ? '#d9e86a' : '#f8ecd2', 0.35, 4);
        this.burst(x, y, glue ? '#c3d94e' : C.wood, 9, 130);
        if (!glue) this.shake.add(0.1);
        break;
      }
      case 'zap': {
        const points: number[] = [];
        for (let i = 0; i + 1 < e.points.length; i += 2) {
          points.push(
            this.grid.x(e.points[i], e.points[i + 1]),
            // The arc leaves from the brass ball, high above the block.
            this.grid.y(e.points[i], e.points[i + 1]) -
              (i === 0 ? MUZZLE * 1.6 : 0)
          );
        }
        this.line(points, '#c8f6ff', 3, 0.16, true);
        break;
      }
      case 'beam':
        this.line(
          [
            x,
            y - MUZZLE * 1.4,
            this.grid.x(e.tx, e.ty),
            this.grid.y(e.tx, e.ty),
          ],
          '#fff2c4',
          5,
          0.2,
          false
        );
        break;
      case 'shield':
        this.ringAt(x, y, 13, '#dfe9f2', 0.18, 2.5);
        break;
      case 'die': {
        const def = ENEMIES[e.kind];
        const color = CHIPS[e.kind.length % CHIPS.length];
        this.burst(x, y, color, 7, 130);
        this.burst(x, y, C.brass, def.boss ? 30 : 3, def.boss ? 230 : 120);
        // The toy flies apart: a pop, and its gears thrown clear.
        this.ringAt(x, y - 4, def.boss ? 46 : 28, '#fff3d0', 0.26, 5);
        const gears = def.boss ? 12 : 4;
        for (let i = 0; i < gears; i++) {
          this.part({
            x,
            y: y - 6,
            vx: (this.rand() - 0.5) * (def.boss ? 260 : 150),
            vy: -80 - this.rand() * (def.boss ? 170 : 90),
            t: 0,
            life: 0.45 + this.rand() * 0.3,
            r: def.boss ? 8 : 5.5,
            color: i % 2 ? color : C.tin,
          });
        }
        if (def.boss) {
          this.ringAt(x, y, 80, C.brass, 0.6, 7);
          this.shake.add(0.8);
        }
        if (e.reward > 0) this.pickup(x, y - 14, e.reward, def.boss ? 26 : 19);
        break;
      }
      case 'leak':
        this.ringAt(x, y, 54, C.bad, 0.55, 7);
        this.ringAt(x, y, 90, C.bad, 0.4, 3);
        this.burst(x, y, C.bad, 14, 170);
        this.float(x, y - 24, `-${e.damage} health`, C.bad, 24);
        this.shake.add(0.35 + e.damage * 0.04);
        break;
      case 'bell':
        this.ringAt(x, y, 2 * CELL, '#ffd86a', 0.45, 3);
        break;
      case 'tune':
        this.ringAt(x, y, 2.6 * CELL, '#f29bc0', 0.7, 5);
        break;
      case 'wind':
        this.ringAt(x, y, 34, '#ffd27a', 0.5, 4);
        this.float(x, y - 40, 'Winding', '#ffd27a', 18);
        break;
      case 'burrow':
        this.burst(x, y, '#c99a62', 9, 90);
        break;
      case 'hop':
        this.ringAt(x, y, 18, '#a8df68', 0.25, 3);
        break;
      case 'crush':
        this.burst(x, y, C.woodLight, 18, 190);
        this.burst(x, y, C.wood, 12, 140);
        this.shake.add(0.55);
        this.float(x, y - 20, 'Crushed', C.bad, 20);
        break;
      case 'heal':
        this.pulse(x, y, 1.6 * CELL, '#8fe59a');
        break;
      default:
        break;
    }
  }

  update(dt: number): void {
    this.bits.update(dt);
    this.shake.update(dt);
    for (const r of this.rings) r.t += dt;
    for (const l of this.lines) l.t += dt;
    for (const f of this.floats) f.t += dt;
    for (const f of this.flashes) f.t += dt;
    for (const p of this.parts) {
      p.t += dt;
      p.vy += 300 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    for (const d of this.drops) {
      d.t += dt;
      if (!d.landed && d.t >= DROP_SECONDS) this.land(d);
    }
    if (this.fresh && (this.fresh.t += dt) > FRESH_SECONDS) this.fresh = null;
    if (this.banner && (this.banner.t += dt) > BANNER_SECONDS) {
      this.banner = null;
    }
    this.drops = this.drops.filter(d => d.t < DROP_SECONDS + SETTLE_SECONDS);
    this.parts = this.parts.filter(p => p.t < p.life);
    this.flashes = this.flashes.filter(f => f.t < FLASH_SECONDS);
    this.rings = this.rings.filter(r => r.t < r.life);
    this.lines = this.lines.filter(l => l.t < l.life);
    this.floats = this.floats.filter(f => f.t < 0.9);
  }

  /** Blocks in the air above their squares, and the flash as they meet them. */
  drawDrops(ctx: Ctx): void {
    const still = getPlayerSettings().reducedMotion;
    for (const d of this.drops) {
      if (!d.landed) {
        const left = 1 - d.t / DROP_SECONDS;
        const up = left * left * 46;
        for (const cell of d.cells) {
          const x = this.grid.left(cell);
          const y = this.grid.top(cell);
          ctx.fillStyle = 'rgba(3,8,24,0.35)';
          ctx.fillRect(x + 6, y + 6, CELL - 6, CELL - 8);
          blockSquare(ctx, x, y - up, d.paint, NO_JOINS, cell);
        }
        continue;
      }
      const k = (d.t - DROP_SECONDS) / SETTLE_SECONDS;
      const grow = still ? 0 : k * 7;
      ctx.globalAlpha = Math.max(0, 1 - k);
      for (const cell of d.cells) {
        frame(
          ctx,
          this.grid.left(cell) - grow,
          this.grid.top(cell) - LIFT - grow,
          CELL + grow * 2,
          CELL + grow * 2,
          7,
          '#fff3d0',
          3
        );
      }
      ctx.globalAlpha = 1;
    }
  }

  /**
   * A slow breath of light on the squares just laid that `open` says a tower
   * can stand on now. With motion reduced it holds steady instead.
   */
  drawFresh(ctx: Ctx, open: (cell: number) => boolean): void {
    const fresh = this.fresh;
    const since = fresh ? fresh.t - DROP_SECONDS - SETTLE_SECONDS : -1;
    if (!fresh || since < 0) return;
    const breath = getPlayerSettings().reducedMotion
      ? 0.6
      : 0.5 - 0.5 * Math.cos(since * Math.PI * 2.2);
    const fade = Math.min(1, (FRESH_SECONDS - fresh.t) / 0.7);
    for (const cell of fresh.cells) {
      if (!open(cell)) continue;
      const x = this.grid.left(cell);
      const y = this.grid.top(cell) - LIFT;
      ctx.globalAlpha = fade * (0.08 + 0.26 * breath);
      ctx.fillStyle = '#fff3d0';
      ctx.fillRect(x + 4, y + 4, CELL - 8, CELL - 8);
      ctx.globalAlpha = fade * (0.25 + 0.65 * breath);
      frame(ctx, x + 3, y + 3, CELL - 6, CELL - 6, 7, '#fff3d0', 2.5);
    }
    ctx.globalAlpha = 1;
  }

  drawShots(ctx: Ctx, shots: readonly Shot[]): void {
    const { grid } = this;
    for (const s of shots) {
      let x = grid.x(s.x, s.y);
      let y = grid.y(s.x, s.y);
      const tx = grid.x(s.tx, s.ty);
      const ty = grid.y(s.tx, s.ty);
      if (s.lob) {
        const k = Math.min(1, s.t / s.dur);
        const fx = s.x + (s.tx - s.x) * k;
        const fy = s.y + (s.ty - s.y) * k;
        x = grid.x(fx, fy);
        const ground = grid.y(fx, fy);
        const height = Math.sin(k * Math.PI) * 46;
        disc(ctx, x, ground, 4 * (1 - height / 90), 'rgba(4,10,28,0.35)');
        y = ground - height;
        if (s.kind === 'glue') {
          disc(ctx, x, y, 6.5, '#c3d94e');
          disc(ctx, x - 2, y - 2, 2, '#eef7b0');
        } else {
          disc(ctx, x, y, 7, '#3b4250');
          disc(ctx, x - 2, y - 2.5, 2.4, '#aeb8c8');
        }
        continue;
      }
      const a = Math.atan2(ty - grid.y(s.x, s.y), tx - grid.x(s.x, s.y));
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      // Fired from the toy's head, settling to the floor as it closes.
      y -= MUZZLE * Math.min(1, Math.hypot(s.tx - s.x, s.ty - s.y) / 2);
      if (s.kind === 'longbow') {
        ctx.strokeStyle = '#f8ecd2';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(x - dx * 16, y - dy * 16);
        ctx.lineTo(x, y);
        ctx.stroke();
        disc(ctx, x, y, 3, '#c9d1d8');
      } else if (s.kind === 'chalk') {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(x - dx * 7, y - dy * 7);
        ctx.lineTo(x + dx * 3, y + dy * 3);
        ctx.stroke();
        disc(ctx, x - dx * 13, y - dy * 13, 2.5, 'rgba(255,255,255,0.45)');
      } else {
        // A wooden peg.
        ctx.strokeStyle = '#f3cd92';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(x - dx * 6, y - dy * 6);
        ctx.lineTo(x + dx * 3, y + dy * 3);
        ctx.stroke();
      }
    }
  }

  draw(ctx: Ctx): void {
    const { reducedMotion, flashes } = getPlayerSettings();
    for (const r of this.rings) {
      // A still ring fades where it is instead of growing.
      const k = reducedMotion ? Math.min(1, r.t / r.life) : r.t / r.life;
      const grow = reducedMotion ? 0.7 : k;
      ctx.globalAlpha = 1 - k;
      ring(ctx, r.x, r.y, r.r * (0.35 + 0.65 * grow), r.color, r.width);
    }
    for (const l of this.lines) {
      ctx.globalAlpha = 1 - l.t / l.life;
      ctx.strokeStyle = l.color;
      ctx.lineWidth = l.width;
      ctx.beginPath();
      ctx.moveTo(l.points[0], l.points[1]);
      for (let i = 2; i < l.points.length; i += 2) {
        if (l.jagged) {
          const mx = (l.points[i - 2] + l.points[i]) / 2;
          const my = (l.points[i - 1] + l.points[i + 1]) / 2;
          // The bolt keeps one shape when it may not flicker.
          const j = Math.sin((flashes && !reducedMotion ? l.t * 190 : 0) + i) * 7;
          ctx.lineTo(mx + j, my - j);
        }
        ctx.lineTo(l.points[i], l.points[i + 1]);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (const f of this.flashes) {
      // A muzzle spark, held faint when flashes are off.
      const k = f.t / FLASH_SECONDS;
      ctx.globalAlpha = flashAlpha(0.95) * (1 - k);
      disc(ctx, f.x, f.y, 5 + k * 5, '#fff6c8');
      ctx.globalAlpha = 1;
    }
    for (const p of this.parts) {
      ctx.globalAlpha = Math.min(1, (1 - p.t / p.life) * 2);
      cog(ctx, p.x, p.y, p.r, p.t * 11, p.color, C.ink);
    }
    ctx.globalAlpha = 1;
    this.bits.forEach((p, left) => {
      // Chips and splinters only fly about.
      if (reducedMotion) return;
      ctx.globalAlpha = Math.min(1, left * 1.6);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    });
    for (const f of this.floats) {
      const k = f.t / 0.9;
      ctx.globalAlpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
      const y = f.y - (reducedMotion ? 0 : k * 24);
      // A gain glows as it lands, so nobody mistakes it for debris.
      const pop = reducedMotion ? 1 : 1 + Math.max(0, 0.4 - f.t * 2.6);
      const size = f.size * pop;
      // Long words near an edge are brought wholly onto the sheet.
      ctx.font = font.sans(size, 800);
      const half = ctx.measureText(f.value).width / 2;
      const { x: left, w: across } = this.grid.board;
      const lead = f.cog ? size : 0;
      const x = Math.max(
        left + half + lead + 2,
        Math.min(left + across - half - 2, f.x)
      );
      const wide = text(ctx, f.value, x, y, {
        size,
        weight: 800,
        color: f.color,
        align: 'center',
        shadow: true,
      });
      if (f.cog) {
        cog(
          ctx,
          x - wide / 2 - size * 0.55,
          y,
          size * 0.45,
          reducedMotion ? 0 : f.t * 6
        );
      }
    }
    ctx.globalAlpha = 1;
    this.drawBanner(ctx);
  }

  private drawBanner(ctx: Ctx): void {
    const banner = this.banner;
    if (!banner) return;
    const { x, y, w, h } = this.grid.board;
    const inT = Math.min(1, banner.t / 0.22);
    const out = Math.max(0, (banner.t - (BANNER_SECONDS - 0.35)) / 0.35);
    const slide = getPlayerSettings().reducedMotion ? 0 : (1 - inT) ** 3 * -w;
    const width = Math.min(w - 12, 420);
    const bx = x + (w - width) / 2 + slide;
    const by = y + h * 0.34;
    ctx.globalAlpha = inT * (1 - out);
    box(ctx, bx + 4, by + 6, width, 92, 12, 'rgba(0,0,0,0.4)');
    box(ctx, bx, by, width, 92, 12, C.panel);
    frame(ctx, bx + 2, by + 2, width - 4, 88, 11, C.brass, 4);
    text(ctx, banner.title, bx + width / 2, by + 33, {
      size: 42,
      weight: 800,
      face: 'display',
      align: 'center',
      max: width - 32,
    });
    if (banner.sub) {
      icon(ctx, 'tick', bx + 34, by + 68, 10, C.good);
      text(ctx, banner.sub, bx + width / 2, by + 69, {
        size: 24,
        weight: 800,
        color: C.brass,
        align: 'center',
        max: width - 96,
      });
    }
    ctx.globalAlpha = 1;
  }
}
