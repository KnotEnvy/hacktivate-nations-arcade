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
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(Math.atan2(p.vy, p.vx));
      ctx.beginPath();
      ctx.ellipse(
        0,
        0,
        p.size * stretch * 0.7,
        p.size * 0.6,
        0,
        0,
        Math.PI * 2
      );
      ctx.fill();
      ctx.restore();
    });
    ctx.globalAlpha = 1;
    if (this.white > 0.01 && flashes) {
      ctx.fillStyle = `rgba(255, 240, 230, ${this.white})`;
      ctx.fillRect(TRAY.x, TRAY.y, TRAY.size, TRAY.size);
    }
  }

  drawText(ctx: Ctx): void {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    // The shout sits high and goes down first, so a payout stays readable.
    const w = this.word;
    if (w) {
      const t = w.age / w.life;
      const pop = getPlayerSettings().reducedMotion
        ? 1
        : 1 + Math.max(0, 0.16 - w.age) * 2.6;
      ctx.save();
      ctx.globalAlpha = t < 0.75 ? 1 : (1 - t) / 0.25;
      ctx.translate(TRAY.x + TRAY.size / 2, TRAY.y + TRAY.size * 0.2);
      ctx.rotate(-0.05);
      ctx.scale(pop, pop);
      ctx.font = displayFont(w.size, 800);
      ctx.lineWidth = 9;
      ctx.strokeStyle = 'rgba(30, 4, 24, 0.92)';
      ctx.strokeText(w.text, 0, 0, TRAY.size - 24);
      ctx.fillStyle = w.color;
      ctx.fillText(w.text, 0, 0, TRAY.size - 24);
      ctx.restore();
    }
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
