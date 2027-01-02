// Everything a shot leaves behind: wrecked targets tumbling away, glass and
// clay, smoke, brass, pellet marks, ricochet streaks and score pops.

import { getPlayerSettings } from '@/lib/playerSettings';
import { createRng, ParticlePool } from '@/games/shared/fx/juice';
import type { Target, TargetKind, Vec } from '../core/types';
import { BRASS, BRASS_HI, INK, PAINT, text, type Ctx } from './kit';
import { drawSprite } from './range';

const enum Bit {
  Spark,
  Glass,
  Clay,
  Smoke,
  Casing,
  Chip,
  Splinter,
}

interface Wreck {
  target: Target | null;
  x: number;
  y: number;
  vx: number;
  vy: number;
  tilt: number;
  spin: number;
  life: number;
  max: number;
  flips: boolean;
}

interface Floater {
  x: number;
  y: number;
  value: string;
  color: string;
  size: number;
  life: number;
  max: number;
}

/** A hoop of light off a clean strike. */
interface Ring {
  x: number;
  y: number;
  r: number;
  color: string;
  /** Spikes as well as the hoop: the dead centre. */
  star: boolean;
  life: number;
  max: number;
}

interface Mark {
  x: number;
  y: number;
  life: number;
}

interface Streak {
  from: Vec;
  to: Vec;
  life: number;
  max: number;
  bright: boolean;
}

const WRECKS = 24;
const MARK_LIFE = 0.45;
const FLOATERS = 16;
const MARKS = 24;
const STREAKS = 8;
const RINGS = 10;
const RING_LIFE = 0.38;

export class Effects {
  private readonly bits = new ParticlePool(420);
  private readonly wrecks: Wreck[] = [];
  private readonly floaters: Floater[] = [];
  private readonly marks: Mark[] = [];
  private readonly streaks: Streak[] = [];
  private readonly rings: Ring[] = [];
  /** How much larger words are written on an upright phone. */
  boost = 1;
  private readonly rng = createRng(9);
  /** Casings that have landed since last asked, for the tinkle. */
  private landed = 0;

  clear(): void {
    this.bits.clear();
    this.wrecks.length = 0;
    this.floaters.length = 0;
    this.marks.length = 0;
    this.streaks.length = 0;
    this.rings.length = 0;
    this.landed = 0;
  }

  takeLandings(): number {
    const n = this.landed;
    this.landed = 0;
    return n;
  }

  private spread(speed: number): { vx: number; vy: number } {
    const a = this.rng() * Math.PI * 2;
    const v = speed * (0.35 + this.rng() * 0.65);
    return { vx: Math.cos(a) * v, vy: Math.sin(a) * v };
  }

  burst(
    bit: 'spark' | 'glass' | 'clay' | 'chip' | 'splinter',
    x: number,
    y: number,
    count: number,
    color: string,
    speed = 220,
    size = 4
  ): void {
    const kind = {
      spark: Bit.Spark,
      glass: Bit.Glass,
      clay: Bit.Clay,
      chip: Bit.Chip,
      splinter: Bit.Splinter,
    }[bit];
    for (let i = 0; i < count; i++) {
      const v = this.spread(speed);
      this.bits.spawn({
        x: x + v.vx * 0.02,
        y: y + v.vy * 0.02,
        vx: v.vx,
        vy: v.vy - speed * 0.2,
        life:
          bit === 'spark' ? 0.18 + this.rng() * 0.18 : 0.5 + this.rng() * 0.5,
        size: size * (0.6 + this.rng() * 0.9),
        rotation: this.rng() * 6,
        spin: (this.rng() - 0.5) * 18,
        gravity: bit === 'spark' ? 200 : 780,
        drag: bit === 'spark' ? 3 : 0.6,
        color,
        kind,
      });
    }
  }

  smoke(x: number, y: number, count: number, size: number): void {
    for (let i = 0; i < count; i++) {
      this.bits.spawn({
        x: x + (this.rng() - 0.5) * 8,
        y: y + (this.rng() - 0.5) * 8,
        vx: (this.rng() - 0.5) * 34,
        vy: -20 - this.rng() * 44,
        life: 0.55 + this.rng() * 0.5,
        size: size * (0.7 + this.rng() * 0.7),
        drag: 1.4,
        color: '#e9dccb',
        kind: Bit.Smoke,
      });
    }
  }

  casing(x: number, y: number): void {
    this.bits.spawn({
      x,
      y,
      vx: 120 + this.rng() * 110,
      vy: -190 - this.rng() * 90,
      life: 1.5,
      size: 5,
      rotation: this.rng() * 6,
      spin: 14 + this.rng() * 8,
      gravity: 900,
      color: BRASS,
      kind: Bit.Casing,
    });
  }

  /** The destroyed target carries on as a tumbling, falling ghost. */
  wreck(target: Target, x: number, y: number, fromX: number): void {
    const kind: TargetKind = target.kind;
    const push = (x - fromX) * 2 + (this.rng() - 0.5) * 60;
    if (kind === 'bottle') {
      this.burst('glass', x, y, 26, PAINT[0], 260, 7);
      this.burst('glass', x, y, 10, '#eaf8ff', 320, 4);
      return;
    }
    if (kind === 'clay') {
      this.burst('clay', x, y, 18, '#e2743a', 280, 8);
      this.smoke(x, y, 6, 13);
      return;
    }
    if (kind === 'star') {
      this.burst('spark', x, y, 24, '#fff0b0', 380, 3);
      this.burst('chip', x, y, 14, '#ffd35c', 220, 5);
      return;
    }
    if (kind === 'rope') {
      this.burst('splinter', x, y, 14, '#d6b47a', 220, 6);
      return;
    }
    const heavy = kind === 'hub' || kind === 'gear' || kind === 'valve';
    if (heavy) {
      this.burst('chip', x, y, 26, BRASS, 340, 8);
      this.burst('spark', x, y, 20, BRASS_HI, 420, 3);
      this.smoke(x, y, 8, 15);
    } else {
      this.burst('chip', x, y, 8, PAINT[target.id % PAINT.length], 200, 4);
      this.burst('chip', x, y, 5, '#e9e4da', 240, 3);
    }
    if (this.wrecks.length >= WRECKS) this.wrecks.shift();
    this.wrecks.push({
      target,
      x,
      y,
      vx: push,
      vy: kind === 'duck' ? -60 : -190 - this.rng() * 80,
      tilt: 0,
      spin: kind === 'duck' ? (push > 0 ? 9 : -9) : (this.rng() - 0.5) * 12,
      life: 0.85,
      max: 0.85,
      flips: kind === 'plate' || kind === 'disc',
    });
  }

  ring(x: number, y: number, r: number, color: string, star = false): void {
    if (this.rings.length >= RINGS) this.rings.shift();
    this.rings.push({ x, y, r, color, star, life: RING_LIFE, max: RING_LIFE });
  }

  float(x: number, y: number, value: string, color: string, size = 20): void {
    if (this.floaters.length >= FLOATERS) this.floaters.shift();
    const big = Math.round(size * this.boost);
    // Words never lie over words: a newer one steps up, clear of the rest.
    // The headline face is a wide one.
    const wide = (v: string, s: number) => v.length * s * 0.78;
    // Nor do they run off the side; the upright view is cropped a little.
    const side = (this.boost > 1 ? 48 : 8) + wide(value, big) / 2;
    const edge = Math.max(120, side);
    const at = {
      x: Math.max(edge, Math.min(800 - edge, x)),
      y: Math.max(96, y),
    };
    for (let tries = 0; tries < 4; tries++) {
      const hit = this.floaters.find(
        f =>
          Math.abs(f.x - at.x) < (wide(f.value, f.size) + wide(value, big)) / 2 &&
          Math.abs(f.y - at.y) < (f.size + big) / 2
      );
      if (!hit) break;
      at.y = hit.y - (hit.size + big) / 2 - 3;
      if (at.y < 96) at.y = hit.y + (hit.size + big) / 2 + 3;
    }
    this.floaters.push({
      ...at,
      value,
      color,
      size: big,
      life: 0.9,
      max: 0.9,
    });
  }

  mark(x: number, y: number): void {
    if (this.marks.length >= MARKS) this.marks.shift();
    this.marks.push({ x, y, life: MARK_LIFE });
    this.burst('splinter', x, y, 4, '#caa678', 120, 3);
    this.smoke(x, y, 2, 6);
  }

  streak(from: Vec, to: Vec, bright: boolean): void {
    if (this.streaks.length >= STREAKS) this.streaks.shift();
    const life = bright ? 0.35 : 0.07;
    this.streaks.push({
      from: { ...from },
      to: { ...to },
      life,
      max: life,
      bright,
    });
  }

  update(dt: number): void {
    // Casings bounce on the counter once or twice before going over the edge.
    this.bits.forEach(p => {
      if (p.kind === Bit.Casing && p.y > 566 && p.vy > 0) {
        p.y = 566;
        if (p.vy > 90) {
          this.landed += 1;
          p.vy *= -0.38;
          p.vx *= 0.55;
          p.spin *= 0.5;
        } else {
          p.vy = 0;
          p.vx *= 0.9;
          p.spin *= 0.85;
          p.gravity = 0;
        }
      }
    });
    this.bits.update(dt);
    for (const w of this.wrecks) {
      w.life -= dt;
      w.vy += 900 * dt;
      w.x += w.vx * dt;
      w.y += w.vy * dt;
      w.tilt += w.spin * dt;
    }
    prune(this.wrecks);
    const rise = getPlayerSettings().reducedMotion ? 0 : 60;
    for (const f of this.floaters) {
      f.life -= dt;
      f.y -= (f.life / f.max) * rise * dt;
    }
    prune(this.floaters);
    for (const m of this.marks) m.life -= dt;
    prune(this.marks);
    for (const s of this.streaks) s.life -= dt;
    prune(this.streaks);
    for (const r of this.rings) r.life -= dt;
    prune(this.rings);
  }

  private drawRings(ctx: Ctx): void {
    const { reducedMotion, flashes } = getPlayerSettings();
    for (const r of this.rings) {
      const k = r.life / r.max;
      const grow = reducedMotion ? 0.35 : 1 - k * k;
      const radius = r.r * (0.9 + grow * (r.star ? 1.3 : 0.9));
      ctx.globalAlpha = Math.min(1, k * 1.6);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3 + 7 * k;
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 1 + 5 * k;
      ctx.stroke();
      if (!r.star || !flashes) continue;
      ctx.lineWidth = 2 + 3 * k;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
        const from = radius + 4;
        const to = radius + 8 + 18 * k;
        ctx.moveTo(r.x + Math.cos(a) * from, r.y + Math.sin(a) * from);
        ctx.lineTo(r.x + Math.cos(a) * to, r.y + Math.sin(a) * to);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  /** A spreading ring where a shot went by, behind the targets. */
  drawMarks(ctx: Ctx): void {
    for (const m of this.marks) {
      const k = m.life / MARK_LIFE;
      ctx.strokeStyle = `rgba(246, 231, 200, ${0.8 * k})`;
      ctx.lineWidth = 1 + 2 * k;
      ctx.beginPath();
      const spread = getPlayerSettings().reducedMotion ? 0.5 : 1 - k;
      ctx.arc(m.x, m.y, 4 + spread * 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = `rgba(16, 6, 16, ${0.7 * k})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Falling targets pass behind the counter. */
  drawWrecks(ctx: Ctx): void {
    // With Reduce motion a hit target is simply gone; the score says where.
    if (getPlayerSettings().reducedMotion) return;
    for (const w of this.wrecks) {
      if (!w.target) continue;
      const k = w.life / w.max;
      ctx.globalAlpha = Math.min(1, k * 2.2);
      drawSprite(
        ctx,
        w.target,
        w.x,
        w.y,
        w.target.r,
        w.tilt,
        w.flips ? Math.cos(w.life * 26) : 1
      );
      ctx.globalAlpha = 1;
    }
  }

  draw(ctx: Ctx): void {
    for (const s of this.streaks) {
      const k = s.life / s.max;
      ctx.strokeStyle = s.bright
        ? `rgba(255, 224, 130, ${k})`
        : `rgba(255, 244, 214, ${0.35 * k})`;
      ctx.lineWidth = s.bright ? 4 * k + 1 : 2;
      ctx.beginPath();
      ctx.moveTo(s.from.x, s.from.y);
      ctx.lineTo(s.to.x, s.to.y);
      ctx.stroke();
    }

    this.drawRings(ctx);

    // Reduce motion keeps the sparks of a hit; no smoke, shards or casings.
    const calm = getPlayerSettings().reducedMotion;
    this.bits.forEach((p, t) => {
      if (calm && p.kind !== Bit.Spark) return;
      switch (p.kind) {
        case Bit.Spark: {
          ctx.strokeStyle = p.color;
          ctx.globalAlpha = t;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
          ctx.stroke();
          break;
        }
        case Bit.Smoke: {
          ctx.globalAlpha = 0.34 * t;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (1.7 - t), 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case Bit.Casing: {
          ctx.globalAlpha = Math.min(1, t * 3);
          const c = Math.cos(p.rotation);
          const s = Math.sin(p.rotation);
          ctx.strokeStyle = INK;
          ctx.lineWidth = 7;
          ctx.beginPath();
          ctx.moveTo(p.x - c * 7, p.y - s * 7);
          ctx.lineTo(p.x + c * 7, p.y + s * 7);
          ctx.stroke();
          ctx.strokeStyle = BRASS_HI;
          ctx.lineWidth = 4.5;
          ctx.stroke();
          break;
        }
        default: {
          const glass = p.kind === Bit.Glass;
          ctx.globalAlpha = Math.min(1, t * 2) * (glass ? 0.85 : 1);
          ctx.fillStyle = p.color;
          const c = Math.cos(p.rotation) * p.size;
          const s = Math.sin(p.rotation) * p.size;
          ctx.beginPath();
          ctx.moveTo(p.x + c, p.y + s);
          ctx.lineTo(p.x - s * 0.55, p.y + c * 0.55);
          ctx.lineTo(
            p.x - c * (p.kind === Bit.Splinter ? 0.2 : 0.7),
            p.y - s * 0.7
          );
          ctx.closePath();
          ctx.fill();
        }
      }
    });
    ctx.globalAlpha = 1;

    for (const f of this.floaters) {
      const age = f.max - f.life;
      const pop = age < 0.12 ? 1.35 - age * 2.9 : 1;
      ctx.globalAlpha = Math.min(1, f.life * 3);
      text(ctx, f.value, f.x, f.y, {
        size: Math.round(f.size * pop),
        color: f.color,
        display: true,
        outline: true,
      });
    }
    ctx.globalAlpha = 1;
  }
}

function prune(list: Array<{ life: number }>): void {
  let write = 0;
  for (const item of list) {
    if (item.life > 0) list[write++] = item;
  }
  list.length = write;
}
