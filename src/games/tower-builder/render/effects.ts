// Confetti, dust, floating points, snap rings and the stamped banners.

import { ParticlePool } from '@/games/shared/fx/juice';
import { roundRectPath, sansFont } from '@/games/shared/hud/canvasUi';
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
  life: number;
  max: number;
  /** An ending or a last chance goes up at once and clears the rest. */
  urgent: boolean;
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

  /**
   * A banner. Only one is up at a time: the rest wait their turn, so two
   * pieces of news never print over each other.
   */
  stamp(
    title: string,
    sub = '',
    color: string = AMBER,
    seconds = 1.4,
    urgent = false
  ): void {
    const next = { title, sub, color, life: seconds, max: seconds, urgent };
    if (urgent) {
      this.stamps = [next];
      return;
    }
    this.stamps.push(next);
    // Old news is dropped rather than arriving late.
    if (this.stamps.length > 3) this.stamps.splice(1, 1);
  }

  /** The banner that is up now. */
  get banner(): string | null {
    return this.stamps[0]?.title ?? null;
  }

  /** Crumbs of mortar off a groaning joint. */
  crumbs(x: number, h: number): void {
    if (getPlayerSettings().reducedMotion) return;
    for (let i = 0; i < 4; i++) {
      this.pool.spawn({
        x: x + (Math.random() - 0.5) * 10,
        y: -h,
        vx: (Math.random() - 0.5) * 70,
        vy: -(Math.random() * 60),
        gravity: 520,
        life: 0.5 + Math.random() * 0.3,
        size: 2.5 + Math.random() * 2.5,
        color: i % 2 ? '#f4e3c1' : '#c9a57a',
        kind: DUST,
      });
    }
  }

  /** A billow of paper dust: the tower coming apart. */
  cloud(x: number, h: number, amount = 10): void {
    if (getPlayerSettings().reducedMotion) return;
    for (let i = 0; i < amount; i++) {
      const side = i % 2 ? 1 : -1;
      this.pool.spawn({
        x: x + side * Math.random() * 60,
        y: -h + (Math.random() - 0.5) * 30,
        vx: side * (40 + Math.random() * 200),
        vy: -(Math.random() * 90),
        drag: 2,
        life: 0.7 + Math.random() * 0.7,
        size: 15 + Math.random() * 22,
        color: ['#f4e3c1', '#e6d0ac', '#fff4dd'][i % 3],
        kind: DUST,
      });
    }
  }

  /** A paper firework. */
  firework(x: number, h: number, tone: number): void {
    if (getPlayerSettings().reducedMotion) return;
    const color = CONFETTI_TONES[tone % CONFETTI_TONES.length];
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const v = [130, 220, 300][i % 3];
      this.pool.spawn({
        x,
        y: -h,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        drag: 2.6,
        gravity: 90,
        life: 0.7 + (i % 3) * 0.12,
        size: 6,
        color,
        kind: STAR,
      });
    }
  }

  update(dt: number): void {
    this.pool.update(dt);
    const climb = getPlayerSettings().reducedMotion ? 0 : 46;
    for (const p of this.popups) {
      p.life -= dt;
      p.h += climb * dt;
    }
    for (const r of this.rings) r.life -= dt;
    if (this.stamps.length && (this.stamps[0].life -= dt) <= 0) {
      this.stamps.shift();
    }
    this.popups = this.popups.filter(p => p.life > 0);
    this.rings = this.rings.filter(r => r.life > 0);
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
      // A heavy edge: the small scores are read over brickwork.
      const size = Math.max(26, p.size) * this.textScale;
      cutText(ctx, p.text, x, base - p.h, size, p.color, 'center', size * 0.26);
    }
    ctx.globalAlpha = 1;
  }

  /**
   * The banner, with its title's baseline at `y`. `plate` backs it with a dark
   * card, for a banner that has to sit over the built floors.
   */
  drawStamps(ctx: Ctx, y: number, plate = false): void {
    const s = this.stamps[0];
    if (!s) return;
    const calm = getPlayerSettings().reducedMotion;
    const age = s.max - s.life;
    const pop = !calm && age < 0.16 ? 1.5 - (age / 0.16) * 0.5 : 1;
    ctx.save();
    ctx.globalAlpha = Math.min(1, s.life * 3.5);
    ctx.translate(C.CENTER, y);
    ctx.scale(pop, pop);
    const title = s.urgent ? 50 : 40;
    const size = 22 * this.textScale;
    const drop = 30 * this.textScale;
    if (plate) {
      ctx.font = sansFont(title, 900);
      let w = ctx.measureText(s.title).width;
      if (s.sub) {
        ctx.font = sansFont(size, 900);
        w = Math.max(w, ctx.measureText(s.sub).width);
      }
      const top = -title;
      const foot = s.sub ? drop + size * 0.5 : title * 0.34;
      ctx.fillStyle = 'rgba(43, 24, 48, 0.86)';
      roundRectPath(ctx, -w / 2 - 22, top, w + 44, foot - top, 12);
      ctx.fill();
    }
    cutText(ctx, s.title, 0, 0, title, s.color);
    if (s.sub) cutText(ctx, s.sub, 0, drop, size, CREAM);
    ctx.restore();
  }
}
