// Splats, stains, beams, shockwaves, prism arcs, numbers and the shout that
// goes up when a chain runs hot.

import { displayFont, withAlpha } from '@/games/shared/hud/canvasUi';
import { ParticlePool, Shake } from '@/games/shared/fx/juice';
import { getPlayerSettings } from '@/lib/playerSettings';
import { NO_COLOR, type Pos } from '../logic/board';
import { CELL, FLAVOURS, TRAY, centre } from '../render/layout';

type Ctx = CanvasRenderingContext2D;

interface Timed {
  age: number;
  life: number;
}

const colorOf = (color: number): string =>
  color === NO_COLOR ? '#fff2f8' : FLAVOURS[color].base;

export class Fx {
  readonly shake = new Shake(11, 0.014);
  private readonly pool = new ParticlePool(480);
  private stains: (Timed & {
    x: number;
    y: number;
    color: string;
    seed: number;
  })[] = [];
  private beams: (Timed & {
    x: number;
    y: number;
    vertical: boolean;
    color: string;
  })[] = [];
  private rings: (Timed & {
    x: number;
    y: number;
    reach: number;
    color: string;
  })[] = [];
  private arcs: (Timed & {
    x: number;
    y: number;
    tx: number;
    ty: number;
    color: string;
    bend: number;
  })[] = [];
  private floats: (Timed & {
    x: number;
    y: number;
    text: string;
    size: number;
  })[] = [];
  private word: (Timed & { text: string; color: string; size: number }) | null =
    null;
  private white = 0;
  /** Lacquer on its way to the order, in canvas units. */
  private beads: (Timed & {
    x: number;
    y: number;
    tx: number;
    ty: number;
    color: string;
  })[] = [];
  private scorches: (Timed & { x: number; y: number; reach: number })[] = [];
  /** 1 as a bead lands, fading: the pot ripples and the order card jumps. */
  splash = 0;

  get shouting(): boolean {
    return this.word !== null;
  }

  reset(): void {
    this.pool.clear();
    this.shake.reset();
    this.stains = [];
    this.beams = [];
    this.rings = [];
    this.arcs = [];
    this.floats = [];
    this.word = null;
    this.white = 0;
    this.beads = [];
    this.scorches = [];
    this.splash = 0;
  }

  update(dt: number): void {
    this.pool.update(dt);
    this.shake.update(dt);
    const age = <T extends Timed>(list: T[]): T[] =>
      list.filter(i => (i.age += dt) < i.life);
    this.stains = age(this.stains);
    this.beams = age(this.beams);
    this.rings = age(this.rings);
    this.arcs = age(this.arcs);
    this.floats = age(this.floats);
    if (this.word && (this.word.age += dt) >= this.word.life) this.word = null;
    this.white = Math.max(0, this.white - dt * 2.5);
    this.scorches = age(this.scorches);
    this.splash = Math.max(0, this.splash - dt * 4);
    const flying = age(this.beads);
    if (flying.length < this.beads.length) this.splash = 1;
    this.beads = flying;
  }

  /** A cleared drop leaves for the order after `wait` seconds. */
  bead(
    x: number,
    y: number,
    tx: number,
    ty: number,
    color: string,
    wait: number
  ): void {
    if (getPlayerSettings().reducedMotion || this.beads.length >= 28) return;
    this.beads.push({ x, y, tx, ty, color, age: -wait, life: 0.46 });
  }

  /** Lacquer pours over the tray: the order is filled. */
  rain(): void {
    if (getPlayerSettings().reducedMotion) return;
    for (let i = 0; i < 70; i++) {
      this.pool.spawn({
        x: TRAY.x + Math.random() * TRAY.size,
        y: TRAY.y - 30 + Math.random() * 120,
        vx: (Math.random() - 0.5) * 60,
        vy: 40 + Math.random() * 260,
        gravity: 520,
        size: 4 + Math.random() * 6,
        color: FLAVOURS[i % FLAVOURS.length].base,
        life: 0.7 + Math.random() * 0.6,
      });
    }
  }

  splat(x: number, y: number, color: number): void {
    const tone = colorOf(color);
    const count = getPlayerSettings().reducedMotion ? 0 : 8;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 60 + Math.random() * 240;
      this.pool.spawn({
        x: x + Math.cos(a) * 10,
        y: y + Math.sin(a) * 10,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 110,
        gravity: 760,
        drag: 1.2,
        size: 2.5 + Math.random() * 4.5,
        color: tone,
        life: 0.32 + Math.random() * 0.3,
      });
    }
    this.stains.push({
      x,
      y,
      color: tone,
      seed: Math.random() * 6,
      age: 0,
      life: 1.1,
    });
  }

  crumbs(at: Pos): void {
    if (getPlayerSettings().reducedMotion) return;
    const { x, y } = centre(at);
    for (let i = 0; i < 10; i++) {
      this.pool.spawn({
        kind: 1,
        x: x + (Math.random() - 0.5) * CELL * 0.8,
        y: y + (Math.random() - 0.5) * CELL * 0.8,
        vx: (Math.random() - 0.5) * 220,
        vy: -60 - Math.random() * 160,
        gravity: 800,
        spin: (Math.random() - 0.5) * 14,
        size: 3 + Math.random() * 4,
        color: i % 3 ? '#ffd596' : '#c57a3a',
        life: 0.4 + Math.random() * 0.3,
      });
    }
  }

  beam(at: Pos, vertical: boolean, color: number): void {
    const { x, y } = centre(at);
    if (!getPlayerSettings().reducedMotion) {
      for (let i = 0; i < 16; i++) {
        const along = ((i + Math.random()) / 16) * TRAY.size;
        const out = (i % 2 ? 1 : -1) * (90 + Math.random() * 230);
        this.pool.spawn({
          x: vertical ? x : TRAY.x + along,
          y: vertical ? TRAY.y + along : y,
          vx: vertical ? out : (Math.random() - 0.5) * 80,
          vy: vertical ? (Math.random() - 0.5) * 80 : out,
          drag: 3,
          size: 3 + Math.random() * 4,
          color: i % 3 ? colorOf(color) : '#ffffff',
          life: 0.22 + Math.random() * 0.22,
        });
      }
    }
    this.beams.push({
      x,
      y,
      vertical,
      color: colorOf(color),
      age: 0,
      life: 0.38,
    });
    this.shake.add(0.2);
  }

  blast(at: Pos, color: number, big = false): void {
    const { x, y } = centre(at);
    this.scorches.push({
      x,
      y,
      reach: CELL * (big ? 2.4 : 1.45),
      age: 0,
      life: 0.9,
    });
    const drops = getPlayerSettings().reducedMotion ? 0 : big ? 30 : 18;
    for (let i = 0; i < drops; i++) {
      const a = ((i + Math.random() * 0.6) / drops) * Math.PI * 2;
      const v = (big ? 300 : 220) + Math.random() * (big ? 320 : 200);
      this.pool.spawn({
        x: x + Math.cos(a) * 14,
        y: y + Math.sin(a) * 14,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 60,
        gravity: 420,
        drag: 2.4,
        size: 5 + Math.random() * (big ? 8 : 6),
        color: i % 4 ? colorOf(color) : '#ffd9a0',
        life: 0.38 + Math.random() * 0.3,
      });
    }
    this.rings.push({
      x,
      y,
      reach: CELL * (big ? 3.6 : 2),
      color: colorOf(color),
      age: 0,
      life: 0.45,
    });
    this.shake.add(big ? 0.6 : 0.36);
    this.white = Math.max(this.white, big ? 0.34 : 0.16);
  }

  prism(at: Pos, targets: Pos[], color: number): void {
    const from = centre(at);
    targets.forEach((p, i) => {
      const to = centre(p);
      this.arcs.push({
        x: from.x,
        y: from.y,
        tx: to.x,
        ty: to.y,
        color: i % 3 ? colorOf(color) : '#ffffff',
        bend: (i % 2 ? 1 : -1) * (20 + (i % 4) * 14),
        age: 0,
        life: 0.42,
      });
    });
    this.shake.add(0.3);
    this.white = Math.max(this.white, 0.18);
  }

  number(x: number, y: number, text: string, size = 24): void {
    if (this.floats.length > 8) this.floats.shift();
    this.floats.push({ x, y, text, size, age: 0, life: 0.85 });
  }

  shout(text: string, color: string, size: number): void {
    this.word = { text, color, size, age: 0, life: 1.1 };
    this.shake.add(0.16);
  }

  drawStains(ctx: Ctx): void {
    // A blast leaves the tray dark for a moment.
    for (const s of this.scorches) {
      ctx.fillStyle = `rgba(10, 2, 8, ${0.55 * (1 - s.age / s.life)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.reach, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const s of this.stains) {
      ctx.fillStyle = withAlpha(s.color, 0.34 * (1 - s.age / s.life));
      ctx.beginPath();
      ctx.arc(s.x, s.y, 17, 0, Math.PI * 2);
      for (let i = 0; i < 4; i++) {
        const a = s.seed + i * 1.7;
        ctx.moveTo(s.x + Math.cos(a) * 24 + 5, s.y + Math.sin(a) * 24);
        ctx.arc(
          s.x + Math.cos(a) * 24,
          s.y + Math.sin(a) * 24,
          3 + (i % 2) * 2,
          0,
          Math.PI * 2
        );
      }
      ctx.fill();
    }
  }

  drawOver(ctx: Ctx): void {
    const { flashes } = getPlayerSettings();
    for (const b of this.beams) {
      const t = b.age / b.life;
      const reach = TRAY.size * Math.min(1, t * 2.6);
      const width = CELL * 0.7 * (1 - t);
      ctx.save();
      ctx.beginPath();
      ctx.rect(TRAY.x, TRAY.y, TRAY.size, TRAY.size);
      ctx.clip();
      const band = (w: number): [number, number, number, number] =>
        b.vertical
          ? [b.x - w / 2, b.y - reach, w, reach * 2]
          : [b.x - reach, b.y - w / 2, reach * 2, w];
      if (flashes) {
        ctx.fillStyle = withAlpha(b.color, 0.75);
        ctx.fillRect(...band(width));
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(...band(width * 0.36));
        // The two hot heads racing out along the line.
        for (const way of [-1, 1]) {
          ctx.beginPath();
          ctx.arc(
            b.x + (b.vertical ? 0 : way * reach),
            b.y + (b.vertical ? way * reach : 0),
            width * 0.62,
            0,
            Math.PI * 2
          );
          ctx.fill();
        }
      } else {
        // The row or column it clears, outlined instead of lit.
        ctx.strokeStyle = b.color;
        ctx.lineWidth = 4;
        ctx.strokeRect(...band(CELL * 0.8));
      }
      ctx.restore();
    }
    for (const r of this.rings) {
      const t = r.age / r.life;
      const radius = r.reach * (1 - (1 - t) * (1 - t));
      ctx.lineWidth = 12 * (1 - t) + 1;
      ctx.strokeStyle = withAlpha(r.color, 1 - t);
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      if (!flashes) continue;
      ctx.lineWidth = 3 * (1 - t) + 0.5;
      ctx.strokeStyle = `rgba(255, 255, 255, ${1 - t})`;
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius * 0.82, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.lineCap = 'round';
    for (const a of this.arcs) {
      const t = a.age / a.life;
      const head = Math.min(1, t * 2.4);
      const dx = a.tx - a.x;
      const dy = a.ty - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const mx = a.x + dx / 2 - (dy / len) * a.bend;
      const my = a.y + dy / 2 + (dx / len) * a.bend;
      ctx.strokeStyle = a.color;
      ctx.globalAlpha = 1 - t * t;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      // The part of the curve the arc has reached so far.
      for (let k = 1; k <= 12; k++) {
        const u = (k / 12) * head;
        const v = 1 - u;
        ctx.lineTo(
          v * v * a.x + 2 * v * u * mx + u * u * a.tx,
          v * v * a.y + 2 * v * u * my + u * u * a.ty
        );
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    this.pool.forEach((p, t) => {
      ctx.globalAlpha = Math.min(1, t * 2);
      ctx.fillStyle = p.color;
      if (p.kind === 1) {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7);
        ctx.restore();
        return;
      }
      // A flying drop stretches along its path.
      const stretch = 1 + Math.min(1.6, Math.hypot(p.vx, p.vy) / 260);
      ctx.beginPath();
      ctx.ellipse(
        p.x,
        p.y,
        p.size * stretch * 0.7,
        p.size * 0.6,
        Math.atan2(p.vy, p.vx),
        0,
        Math.PI * 2
      );
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    if (this.white > 0.01 && flashes) {
      ctx.fillStyle = `rgba(255, 240, 230, ${this.white})`;
      ctx.fillRect(TRAY.x, TRAY.y, TRAY.size, TRAY.size);
    }
  }

  /** The word for a hot chain, centred on (x, y). */
  drawShout(ctx: Ctx, x: number, y: number, maxSize = 80): void {
    const w = this.word;
    if (!w) return;
    const t = w.age / w.life;
    const pop = getPlayerSettings().reducedMotion
      ? 1
      : 1 + Math.max(0, 0.16 - w.age) * 2.6;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = t < 0.75 ? 1 : (1 - t) / 0.25;
    ctx.translate(x, y);
    ctx.rotate(-0.03);
    ctx.scale(pop, pop);
    ctx.font = displayFont(Math.min(maxSize, w.size), 800);
    ctx.lineWidth = 9;
    ctx.strokeStyle = 'rgba(30, 4, 24, 0.92)';
    ctx.strokeText(w.text, 0, 0, TRAY.size - 24);
    ctx.fillStyle = w.color;
    ctx.fillText(w.text, 0, 0, TRAY.size - 24);
    ctx.restore();
  }

  /** Lacquer flying to the order, over everything; canvas units. */
  drawBeads(ctx: Ctx): void {
    for (const b of this.beads) {
      if (b.age < 0) continue;
      const t = b.age / b.life;
      // Lifts away from the tray, then gathers speed into its target.
      const at = (k: number) => {
        const u = k * k * (1.6 - 0.6 * k);
        return {
          x: b.x + (b.tx - b.x) * u,
          y: b.y + (b.ty - b.y) * u - Math.sin(k * Math.PI) * 60,
        };
      };
      // The drop in a pale rim, with two smaller ones following it in.
      ctx.fillStyle = b.color;
      for (const [lag, r] of [
        [0.17, 4],
        [0.09, 6],
      ]) {
        const p = at(Math.max(0, t - lag));
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      const head = at(t);
      ctx.fillStyle = '#fff4e4';
      ctx.beginPath();
      ctx.arc(head.x, head.y, 13 - t * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(head.x, head.y, 9.5 - t * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawText(ctx: Ctx, shout = true): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    // The shout sits high and goes down first, so a payout stays readable.
    if (shout)
      this.drawShout(ctx, TRAY.x + TRAY.size / 2, TRAY.y + TRAY.size * 0.2);
    const climb = getPlayerSettings().reducedMotion ? 0 : 34;
    for (const f of this.floats) {
      const t = f.age / f.life;
      ctx.globalAlpha = t < 0.7 ? 1 : (1 - t) / 0.3;
      ctx.font = displayFont(f.size, 800);
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(30, 4, 24, 0.9)';
      ctx.strokeText(f.text, f.x, f.y - t * climb);
      ctx.fillStyle = '#fff4e4';
      ctx.fillText(f.text, f.x, f.y - t * climb);
    }
    ctx.restore();
    ctx.textAlign = 'left';
  }
}
