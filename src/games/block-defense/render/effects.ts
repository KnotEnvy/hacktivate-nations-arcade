// Everything that flies, flashes or falls: turns the battle's events into
// splinters and cogs, and draws shots in the air. Positions arrive in cells.

import { getPlayerSettings } from '@/lib/playerSettings';
import { Shake, ParticlePool, createRng } from '@/games/shared/fx/juice';
import { ENEMIES } from '../content/enemies';
import type { Shot, SimEvent } from '../sim/types';
import { BOARD, C, CELL, cog, disc, px, py, ring, text } from './kit';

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

/** Height of a tower's head above the floor, in pixels. */
const MUZZLE = 20;
const MAX_RINGS = 40;
const MAX_LINES = 24;
const MAX_FLOATS = 24;

const CHIPS = ['#d8503f', '#f0b429', '#6b9f45', '#b9c4cc', '#f2e8d8'];

export class Effects {
  private readonly bits = new ParticlePool(260);
  private rings: Ring[] = [];
  private lines: Line[] = [];
  private floats: Float[] = [];
  private readonly rand = createRng(20261229);
  readonly shake = new Shake();

  reset(): void {
    this.bits.clear();
    this.rings = [];
    this.lines = [];
    this.floats = [];
    this.shake.reset();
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
    const top = BOARD.y + 36;
    this.floats.push({
      // Kept on the sheet, so a word at a drawer's mouth is not cut in half.
      x: Math.max(BOARD.x + 44, Math.min(BOARD.x + BOARD.w - 44, x)),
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
        Math.abs(f.y - Math.max(BOARD.y + 36, y)) < CELL * 0.75
    );
    if (near) {
      near.cogs = (near.cogs ?? 0) + amount;
      near.value = `+${near.cogs}`;
      near.size = Math.max(near.size, size);
      near.t = 0.08;
      return;
    }
    this.float(x, y, `+${amount}`, C.brass, size);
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
    switch (e.t) {
      case 'shot':
        if (e.kind === 'pegger' || e.kind === 'longbow') {
          this.burst(px(e.x), py(e.y), '#ffe9a8', 2, 50);
        }
        break;
      case 'hit':
        this.burst(px(e.x), py(e.y), '#f8ecd2', 3, 70);
        break;
      case 'splash': {
        const glue = e.kind === 'glue';
        this.ringAt(px(e.x), py(e.y), e.r * CELL, glue ? '#d9e86a' : '#f8ecd2');
        this.burst(px(e.x), py(e.y), glue ? '#c3d94e' : C.wood, 7, 120);
        break;
      }
      case 'zap':
        this.line(
          // The arc leaves from the brass ball, high above the block.
          e.points.map((v, i) =>
            i === 1 ? py(v) - MUZZLE * 1.6 : i % 2 ? py(v) : px(v)
          ),
          '#c8f6ff',
          3,
          0.16,
          true
        );
        break;
      case 'beam':
        this.line(
          [px(e.x), py(e.y) - MUZZLE * 1.4, px(e.tx), py(e.ty)],
          '#fff2c4',
          5,
          0.2,
          false
        );
        break;
      case 'shield':
        this.ringAt(px(e.x), py(e.y), 13, '#dfe9f2', 0.18, 2.5);
        break;
      case 'die': {
        const def = ENEMIES[e.kind];
        const x = px(e.x);
        const y = py(e.y);
        this.burst(x, y, CHIPS[e.kind.length % CHIPS.length], 6);
        this.burst(x, y, C.brass, def.boss ? 30 : 3, def.boss ? 230 : 120);
        if (def.boss) {
          this.ringAt(x, y, 70, C.brass, 0.6, 6);
          this.shake.add(0.8);
        }
        if (e.reward > 0) this.pickup(x, y - 14, e.reward, def.boss ? 24 : 17);
        break;
      }
      case 'leak':
        this.ringAt(px(e.x), py(e.y), 48, C.bad, 0.5, 6);
        this.burst(px(e.x), py(e.y), C.bad, 10, 150);
        this.float(px(e.x), py(e.y) - 24, `-${e.damage}`, C.bad, 26);
        this.shake.add(0.3 + e.damage * 0.04);
        break;
      case 'bell':
        this.ringAt(px(e.x), py(e.y), 2 * CELL, '#ffd86a', 0.45, 3);
        break;
      case 'tune':
        this.ringAt(px(e.x), py(e.y), 2.6 * CELL, '#f29bc0', 0.7, 5);
        break;
      case 'wind':
        this.ringAt(px(e.x), py(e.y), 34, '#ffd27a', 0.5, 4);
        this.float(px(e.x), py(e.y) - 40, 'Winding', '#ffd27a', 18);
        break;
      case 'burrow':
        this.burst(px(e.x), py(e.y), '#c99a62', 9, 90);
        break;
      case 'hop':
        this.ringAt(px(e.x), py(e.y), 18, '#a8df68', 0.25, 3);
        break;
      case 'crush':
        this.burst(px(e.x), py(e.y), C.woodLight, 18, 190);
        this.burst(px(e.x), py(e.y), C.wood, 12, 140);
        this.shake.add(0.55);
        this.float(px(e.x), py(e.y) - 20, 'Crushed', C.bad, 20);
        break;
      case 'heal':
        this.pulse(px(e.x), py(e.y), 1.6 * CELL, '#8fe59a');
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
    this.rings = this.rings.filter(r => r.t < r.life);
    this.lines = this.lines.filter(l => l.t < l.life);
    this.floats = this.floats.filter(f => f.t < 0.9);
  }

  drawShots(ctx: Ctx, shots: readonly Shot[]): void {
    for (const s of shots) {
      let x = px(s.x);
      let y = py(s.y);
      if (s.lob) {
        const k = Math.min(1, s.t / s.dur);
        x = px(s.x + (s.tx - s.x) * k);
        const ground = py(s.y + (s.ty - s.y) * k);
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
      const a = Math.atan2(s.ty - s.y, s.tx - s.x);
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
      if (f.cog) cog(ctx, f.x - f.size, y, f.size * 0.45, reducedMotion ? 0 : f.t * 6);
      text(ctx, f.value, f.x, y, {
        size: f.size,
        weight: 800,
        color: f.color,
        align: 'center',
        shadow: true,
      });
    }
    ctx.globalAlpha = 1;
  }
}
