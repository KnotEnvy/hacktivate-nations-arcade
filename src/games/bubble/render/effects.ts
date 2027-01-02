// Droplets, film rings, splashes, floating points and banners.

import { ParticlePool } from '@/games/shared/fx/juice';
import { getPlayerSettings } from '@/lib/playerSettings';
import { text, type Ctx } from './kit';

const DROP = 0;
const RING = 1;
const SPARK = 2;
const SKIN = 3;
const GLINT = 4;
const WAVE = 5;

/** A line of news under the lowest bubble. */
interface Message {
  value: string;
  size: number;
  color: string;
  life: number;
}

const MESSAGE_TIME = 1.3;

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
  private messages: Message[] = [];
  banner: Banner | null = null;

  clear(): void {
    this.pool.clear();
    this.popups = [];
    this.messages = [];
    this.banner = null;
  }

  /** A soap bubble bursting: its film flies apart and sheds droplets. */
  burst(x: number, y: number, color: string): void {
    this.pool.spawn({ x, y, life: 0.34, size: 18, color, kind: RING });
    const { reducedMotion, flashes } = getPlayerSettings();
    if (flashes) {
      this.pool.spawn({ x, y, life: 0.12, size: 22, kind: GLINT });
    }
    if (reducedMotion) return;
    const turn = Math.random() * Math.PI * 2;
    for (let i = 0; i < 3; i++) {
      const a = turn + (i / 3) * Math.PI * 2;
      this.pool.spawn({
        x: x + Math.cos(a) * 8,
        y: y + Math.sin(a) * 8,
        vx: Math.cos(a) * 150,
        vy: Math.sin(a) * 150,
        drag: 5,
        spin: 5,
        rotation: a - 0.7,
        life: 0.34,
        size: 17,
        color: i ? color : '#ffffff',
        kind: SKIN,
      });
    }
    const n = 7;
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
    const drops = getPlayerSettings().reducedMotion ? 0 : 10;
    for (let i = 0; i < drops; i++) {
      this.pool.spawn({
        x: x + (Math.random() - 0.5) * 20,
        y: 584,
        vx: (Math.random() - 0.5) * 140,
        vy: -(120 + Math.random() * 260),
        gravity: 620,
        life: 0.4 + Math.random() * 0.25,
        size: 2 + Math.random() * 3,
        color: i % 2 ? color : '#c8f4ff',
        kind: DROP,
      });
    }
    // A crown spreading across the water.
    this.pool.spawn({ x, y: 586, life: 0.45, size: 14, color, kind: WAVE });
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

  /** News too long to hang over the bubbles it is about. */
  say(value: string, color = '#ffffff', size = 28): void {
    this.messages.push({ value, size, color, life: MESSAGE_TIME });
    if (this.messages.length > 2) this.messages.shift();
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
    for (const m of this.messages) m.life -= dt;
    this.messages = this.messages.filter(m => m.life > 0);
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
      } else if (p.kind === SKIN) {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 4 * t + 0.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, p.rotation, p.rotation + 0.4 + t);
        ctx.stroke();
      } else if (p.kind === GLINT) {
        ctx.fillStyle = 'rgba(255,255,255,0.55)';
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.3 - t * 0.3), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === WAVE) {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 4 * t + 0.5;
        ctx.beginPath();
        const r = p.size + (1 - t) * 34;
        ctx.ellipse(p.x, p.y, r, r * 0.26, 0, 0, Math.PI * 2);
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

  /** The news, stacked downwards from `y`, no wider than `max`. */
  drawMessages(ctx: Ctx, y: number, max?: number): void {
    const calm = getPlayerSettings().reducedMotion;
    let at = y;
    for (const m of this.messages) {
      const age = MESSAGE_TIME - m.life;
      const pop = calm || age >= 0.16 ? 1 : 1.35 - (age / 0.16) * 0.35;
      ctx.save();
      ctx.globalAlpha = Math.min(1, m.life * 3);
      ctx.translate(400, at);
      ctx.scale(pop, pop);
      text(ctx, m.value, 0, 0, {
        size: m.size,
        color: m.color,
        align: 'center',
        display: true,
        weight: 900,
        outline: true,
        max,
      });
      ctx.restore();
      at += m.size * 0.92 + 2;
    }
  }

  /** Whether a banner is up, so the news can keep under it. */
  get announcing(): boolean {
    return !!this.banner;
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
