// Confetti, dust, floating points, snap rings and the stamped banners.

import { ParticlePool } from '@/games/shared/fx/juice';
import { getPlayerSettings } from '@/lib/playerSettings';
import * as C from '../core/constants';
import { AMBER, CREAM, cutText, type Ctx } from './paper';

const DUST = 0;
const CONFETTI = 1;
const STAR = 2;

interface Popup {
  text: string;
  x: number;
  h: number;
  color: string;
  size: number;
  life: number;
}

interface Ring {
  x: number;
  h: number;
  w: number;
  life: number;
}

interface Stamp {
  title: string;
  sub: string;
  color: string;
  y: number;
  life: number;
  max: number;
}

const CONFETTI_TONES = ['#f0b429', '#e2534a', '#2f8f8a', '#fff4dd', '#c86f8c'];

export class Effects {
  /** Lettering is larger on the upright cabinet, which shows it smaller. */
  textScale = 1;
  private readonly pool = new ParticlePool(260);
  private popups: Popup[] = [];
  private rings: Ring[] = [];
  private stamps: Stamp[] = [];

  clear(): void {
    this.pool.clear();
    this.popups = [];
    this.rings = [];
    this.stamps = [];
  }

  /** Particles live in world space: x in canvas px, y as minus the height. */
  dust(x: number, h: number, w: number, color: string, amount = 14): void {
    if (getPlayerSettings().reducedMotion) return;
    for (let i = 0; i < amount; i++) {
      const side = i % 2 ? 1 : -1;
      this.pool.spawn({
        x: x + side * (w / 2) * (0.5 + Math.random() * 0.5),
        y: -h,
        vx: side * (30 + Math.random() * 90),
        vy: -(10 + Math.random() * 50),
        life: 0.35 + Math.random() * 0.35,
        size: 3 + Math.random() * 5,
        drag: 3,
        color,
        kind: DUST,
      });
    }
  }

  confetti(x: number, h: number, w: number, amount: number): void {
    const count = getPlayerSettings().reducedMotion ? 0 : amount;
    for (let i = 0; i < count; i++) {
      this.pool.spawn({
        x: x + (Math.random() - 0.5) * w,
        y: -h,
        vx: (Math.random() - 0.5) * 240,
        vy: -(90 + Math.random() * 220),
        gravity: 520,
        drag: 1.4,
        life: 0.7 + Math.random() * 0.6,
        size: 4 + Math.random() * 5,
        rotation: Math.random() * 6,
        spin: (Math.random() - 0.5) * 16,
        color: CONFETTI_TONES[i % CONFETTI_TONES.length],
        kind: CONFETTI,
      });
    }
  }

  burst(x: number, h: number, color: string): void {
    if (getPlayerSettings().reducedMotion) return;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      this.pool.spawn({
        x,
        y: -h,
        vx: Math.cos(a) * 150,
        vy: Math.sin(a) * 150,
        drag: 3.5,
        life: 0.55,
        size: 5,
        color,
        kind: STAR,
      });
    }
  }

  popup(
    text: string,
    x: number,
    h: number,
    color: string = CREAM,
    size = 24
  ): void {
    this.popups.push({ text, x, h, color, size, life: 1.1 });
  }

  ring(x: number, h: number, w: number): void {
    this.rings.push({ x, h, w, life: 0.42 });
  }

  stamp(
    title: string,
    sub = '',
    color: string = AMBER,
    y = 252,
    seconds = 1.4
  ): void {
    this.stamps = this.stamps.filter(s => Math.abs(s.y - y) > 40);
    this.stamps.push({ title, sub, color, y, life: seconds, max: seconds });
  }

  update(dt: number): void {
    this.pool.update(dt);
    const climb = getPlayerSettings().reducedMotion ? 0 : 46;
    for (const p of this.popups) {
      p.life -= dt;
      p.h += climb * dt;
    }
    for (const r of this.rings) r.life -= dt;
    for (const s of this.stamps) s.life -= dt;
    this.popups = this.popups.filter(p => p.life > 0);
    this.rings = this.rings.filter(r => r.life > 0);
    this.stamps = this.stamps.filter(s => s.life > 0);
  }

  /** Effects tied to the tower. */
  drawWorld(ctx: Ctx, cam: number): void {
    const base = C.GROUND_Y + cam;
    const calm = getPlayerSettings().reducedMotion;
    for (const r of this.rings) {
      const k = 1 - r.life / 0.42;
      const grow = calm ? 4 : k * 26;
      // Squared, so the outline is gone before it turns muddy on a dark sky.
      ctx.strokeStyle = `rgba(255, 238, 170, ${(1 - k) ** 2})`;
      ctx.lineWidth = 4 * (1 - k) + 1;
      ctx.strokeRect(
        r.x - r.w / 2 - grow,
        base - r.h - grow * 0.6,
        r.w + grow * 2,
        C.FLOOR_H + grow * 1.2
      );
    }
    this.pool.forEach((p, t) => {
      const y = base + p.y;
      ctx.globalAlpha = Math.min(1, t * 2);
      ctx.fillStyle = p.color;
      if (p.kind === DUST) {
        ctx.beginPath();
        ctx.arc(p.x, y, p.size * (1.4 - t * 0.6), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === CONFETTI) {
        ctx.save();
        ctx.translate(p.x, y);
        ctx.rotate(p.rotation);
        ctx.fillRect(
          -p.size / 2,
          -p.size / 3,
          p.size,
          p.size * 0.66 * Math.abs(Math.cos(p.rotation * 2))
        );
        ctx.restore();
      } else {
        const s = p.size * t + 1;
        ctx.fillRect(p.x - s / 2, y - s * 1.4, s, s * 2.8);
        ctx.fillRect(p.x - s * 1.4, y - s / 2, s * 2.8, s);
      }
    });
    ctx.globalAlpha = 1;
    for (const p of this.popups) {
      ctx.globalAlpha = Math.min(1, p.life * 2.5);
      const x = Math.max(100, Math.min(C.WIDTH - 100, p.x));
      cutText(ctx, p.text, x, base - p.h, p.size * this.textScale, p.color);
    }
    ctx.globalAlpha = 1;
  }

  drawStamps(ctx: Ctx): void {
    const calm = getPlayerSettings().reducedMotion;
    for (const s of this.stamps) {
      const age = s.max - s.life;
      const pop = !calm && age < 0.16 ? 1.5 - (age / 0.16) * 0.5 : 1;
      ctx.save();
      ctx.globalAlpha = Math.min(1, s.life * 3.5);
      ctx.translate(C.CENTER, s.y);
      ctx.scale(pop, pop);
      cutText(ctx, s.title, 0, 0, 40, s.color);
      if (s.sub) {
        const size = 22 * this.textScale;
        cutText(ctx, s.sub, 0, 30 * this.textScale, size, CREAM);
      }
      ctx.restore();
    }
  }
}
