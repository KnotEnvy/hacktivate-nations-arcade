// Droplets, film rings, splashes, floating points and banners.

import { ParticlePool } from '@/games/shared/fx/juice';
import { getPlayerSettings } from '@/lib/playerSettings';
import { text, type Ctx } from './kit';

const DROP = 0;
const RING = 1;
const SPARK = 2;

interface Popup {
  value: string;
  x: number;
  y: number;
  size: number;
  color: string;
  life: number;
}

export interface Banner {
  title: string;
  sub: string;
  color: string;
  life: number;
  max: number;
}

export class Effects {
  private readonly pool = new ParticlePool(320);
  private popups: Popup[] = [];
  banner: Banner | null = null;

  clear(): void {
    this.pool.clear();
    this.popups = [];
    this.banner = null;
  }

  burst(x: number, y: number, color: string): void {
    this.pool.spawn({ x, y, life: 0.3, size: 16, color, kind: RING });
    const n = getPlayerSettings().reducedMotion ? 0 : 9;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random();
      const v = 70 + Math.random() * 150;
      this.pool.spawn({
        x: x + Math.cos(a) * 10,
        y: y + Math.sin(a) * 10,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 30,
        gravity: 520,
        life: 0.3 + Math.random() * 0.3,
        size: 2 + Math.random() * 3.5,
        color: i % 3 ? color : '#ffffff',
        kind: DROP,
      });
    }
  }

  splash(x: number, color: string): void {
    const drops = getPlayerSettings().reducedMotion ? 0 : 8;
    for (let i = 0; i < drops; i++) {
      this.pool.spawn({
        x: x + (Math.random() - 0.5) * 20,
        y: 584,
        vx: (Math.random() - 0.5) * 140,
        vy: -(90 + Math.random() * 190),
        gravity: 620,
        life: 0.4 + Math.random() * 0.25,
        size: 2 + Math.random() * 3,
        color: i % 2 ? color : '#c8f4ff',
        kind: DROP,
      });
    }
    this.pool.spawn({ x, y: 584, life: 0.35, size: 10, color, kind: RING });
  }

  sparks(x: number, y: number, color: string, count = 18): void {
    if (getPlayerSettings().reducedMotion) return;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2;
      this.pool.spawn({
        x,
        y,
        vx: Math.cos(a) * 260,
        vy: Math.sin(a) * 260,
        drag: 4,
        life: 0.5,
        size: 5,
        color,
        kind: SPARK,
      });
    }
  }

  popup(
    value: string,
    x: number,
    y: number,
    size = 22,
    color = '#ffffff'
  ): void {
    this.popups.push({ value, x, y, size, color, life: 1.1 });
  }

  announce(title: string, sub = '', color = '#ffffff', seconds = 1.6): void {
    this.banner = { title, sub, color, life: seconds, max: seconds };
  }

  update(dt: number): void {
    this.pool.update(dt);
    const climb = getPlayerSettings().reducedMotion ? 0 : 40;
    for (const p of this.popups) {
      p.life -= dt;
      p.y -= climb * dt;
    }
    this.popups = this.popups.filter(p => p.life > 0);
    if (this.banner) {
      this.banner.life -= dt;
      if (this.banner.life <= 0) this.banner = null;
    }
  }

  draw(ctx: Ctx): void {
    this.pool.forEach((p, t) => {
      ctx.globalAlpha = Math.min(1, t * 1.8);
      if (p.kind === RING) {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 3 * t + 0.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size + (1 - t) * 22, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === DROP) {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.5 + t * 0.5), 0, Math.PI * 2);
        ctx.fill();
      } else {
        const s = p.size * t + 1;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - s / 2, p.y - s * 1.6, s, s * 3.2);
        ctx.fillRect(p.x - s * 1.6, p.y - s / 2, s * 3.2, s);
      }
    });
    ctx.globalAlpha = 1;
    for (const p of this.popups) {
      ctx.globalAlpha = Math.min(1, p.life * 2.5);
      text(ctx, p.value, p.x, p.y, {
        size: p.size,
        color: p.color,
        align: 'center',
        display: true,
        outline: true,
      });
    }
    ctx.globalAlpha = 1;
  }

  drawBanner(ctx: Ctx, y = 318): void {
    const b = this.banner;
    if (!b) return;
    const age = b.max - b.life;
    const growing = !getPlayerSettings().reducedMotion && age < 0.18;
    const pop = growing ? 0.7 + (age / 0.18) * 0.3 : 1;
    ctx.save();
    ctx.globalAlpha = Math.min(1, b.life * 3);
    ctx.translate(400, y);
    ctx.scale(pop, pop);
    text(ctx, b.title, 0, 0, {
      size: 38,
      color: b.color,
      align: 'center',
      display: true,
      weight: 900,
      outline: true,
    });
    if (b.sub) {
      text(ctx, b.sub, 0, 32, {
        size: 21,
        color: '#ffffff',
        align: 'center',
        outline: true,
      });
    }
    ctx.restore();
  }
}
