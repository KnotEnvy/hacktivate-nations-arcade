// Dust, sparks, paint and shouted words. All in screen space.

import { ParticlePool } from '@/games/shared/fx/juice';
import { displayFont } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { CREAM, INK, view, type View } from './view';

const DUST = 0;
const SPARK = 1;
const PAINT = 2;
const PAPER = 3;
const RING = 4;
const STAR = 5;

interface Callout {
  text: string;
  x: number;
  y: number;
  t: number;
  life: number;
  color: string;
  size: number;
}

export class Effects {
  private readonly pool = new ParticlePool(420);
  private readonly callouts: Callout[] = [];
  private decals: HTMLCanvasElement | null = null;
  /** The projection the blots were painted for. */
  private painted: View = view;

  private decalCtx(): CanvasRenderingContext2D {
    if (!this.decals || this.painted.height !== view.height) {
      const old = this.decals;
      const from = this.painted;
      this.decals = document.createElement('canvas');
      this.decals.width = 800;
      this.decals.height = view.height;
      this.painted = view;
      if (old) {
        // A turned phone: the blots move with the sand under them.
        const ctx = this.decals.getContext('2d')!;
        const k = view.squash / from.squash;
        ctx.save();
        ctx.transform(1, 0, 0, k, 0, view.cy - from.cy * k);
        ctx.drawImage(old, 0, 0);
        ctx.restore();
      }
    }
    return this.decals.getContext('2d')!;
  }

  /** Takes the words down and leaves everything else in the air. */
  hush(): void {
    this.callouts.length = 0;
  }

  clear(): void {
    this.pool.clear();
    this.callouts.length = 0;
    if (this.decals) this.decalCtx().clearRect(0, 0, 800, view.height);
  }

  dust(x: number, y: number, count: number, spread = 1): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (20 + Math.random() * 60) * spread;
      this.pool.spawn({
        x: x + Math.cos(a) * 6 * spread,
        y: y + Math.sin(a) * 4 * spread,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v * 0.5 - 14,
        life: 0.35 + Math.random() * 0.35,
        size: 4 + Math.random() * 5 * spread,
        drag: 4,
        color: '#f7e6c2',
        kind: DUST,
      });
    }
  }

  sparks(
    x: number,
    y: number,
    angle: number,
    count: number,
    color: string = CREAM
  ): void {
    for (let i = 0; i < count; i++) {
      const a = angle + (Math.random() - 0.5) * 1.9;
      const v = 150 + Math.random() * 260;
      this.pool.spawn({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v * 0.7,
        life: 0.16 + Math.random() * 0.2,
        size: 1.6 + Math.random() * 1.8,
        drag: 6,
        gravity: 200,
        color,
        kind: SPARK,
      });
    }
  }

  /** The poster's answer to a wound: the fighter's own colour, flung. */
  paint(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 40 + Math.random() * 170;
      this.pool.spawn({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v * 0.6 - 80,
        life: 0.35 + Math.random() * 0.3,
        size: 2 + Math.random() * 4,
        gravity: 460,
        color,
        kind: PAINT,
      });
    }
  }

  /** A blot left on the sand where someone fell. */
  splat(x: number, y: number, color: string): void {
    const ctx = this.decalCtx();
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, 0.6);
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.42;
    ctx.beginPath();
    for (let i = 0; i <= 18; i++) {
      const t = (i / 18) * Math.PI * 2;
      const r = 13 + Math.random() * (i % 3 === 0 ? 17 : 7);
      ctx.lineTo(Math.cos(t) * r, Math.sin(t) * r);
    }
    ctx.fill();
    for (let i = 0; i < 9; i++) {
      const t = Math.random() * Math.PI * 2;
      const d = 26 + Math.random() * 22;
      ctx.beginPath();
      ctx.arc(
        Math.cos(t) * d,
        Math.sin(t) * d,
        1.5 + Math.random() * 3,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.restore();
  }

  confetti(x: number, y: number, count: number, colors: string[]): void {
    if (getPlayerSettings().reducedMotion) return;
    for (let i = 0; i < count; i++) {
      this.pool.spawn({
        x: x + (Math.random() - 0.5) * 160,
        y: y + (Math.random() - 0.5) * 30,
        vx: (Math.random() - 0.5) * 80,
        vy: -30 - Math.random() * 70,
        life: 1.1 + Math.random(),
        size: 3 + Math.random() * 3,
        gravity: 90,
        drag: 1.2,
        spin: (Math.random() - 0.5) * 16,
        color: colors[i % colors.length],
        kind: PAPER,
      });
    }
  }

  ring(x: number, y: number, radius: number, color: string = CREAM): void {
    this.pool.spawn({ x, y, life: 0.34, size: radius, color, kind: RING });
  }

  star(x: number, y: number, size: number, color: string = CREAM): void {
    this.pool.spawn({
      x,
      y,
      life: 0.14,
      size,
      color,
      rotation: Math.random() * 3,
      kind: STAR,
    });
  }

  say(
    text: string,
    x: number,
    y: number,
    color: string = CREAM,
    size = 15,
    life = 0.75
  ): void {
    if (this.callouts.length > 14) this.callouts.shift();
    // Words said close together climb over one another instead of piling up.
    let at = y;
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      if (c.t > 0.45 || Math.abs(c.x - x) > (c.size + size) * 2) continue;
      const other = c.y - (c.t / c.life) * 20;
      if (Math.abs(other - at) < Math.max(c.size, size)) at = other - size - 2;
    }
    this.callouts.push({ text, x, y: at, t: 0, life, color, size });
  }

  update(dt: number): void {
    this.pool.update(dt);
    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.t += dt;
      if (c.t >= c.life) this.callouts.splice(i, 1);
    }
  }

  drawDecals(ctx: CanvasRenderingContext2D): void {
    if (!this.decals) return;
    if (this.painted.height !== view.height) this.decalCtx();
    ctx.drawImage(this.decals, 0, 0);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    // Read as it draws, so the pause card's frame changes at once.
    const { reducedMotion, flashes } = getPlayerSettings();
    this.pool.forEach((p, t) => {
      if (
        reducedMotion &&
        (p.kind === DUST || p.kind === PAINT || p.kind === PAPER)
      ) {
        return;
      }
      if (!flashes && p.kind === STAR) return;
      if (p.kind === DUST) {
        ctx.globalAlpha = t * 0.6;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.6 - t), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === SPARK) {
        ctx.globalAlpha = Math.min(1, t * 1.6);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size * t + 0.6;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03);
        ctx.stroke();
      } else if (p.kind === PAINT) {
        ctx.globalAlpha = Math.min(1, t * 2);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.5 + t * 0.5), 0, Math.PI * 2);
        ctx.fill();
      } else if (p.kind === PAPER) {
        ctx.globalAlpha = Math.min(1, t * 2);
        ctx.fillStyle = p.color;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.fillRect(-p.size, -p.size * 0.4, p.size * 2, p.size * 0.8);
        ctx.restore();
      } else if (p.kind === RING) {
        const k = 1 - t;
        const r = p.size * (0.35 + 0.65 * Math.sqrt(k));
        ctx.globalAlpha = t;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2 + 7 * t;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, r, r * 0.66, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.globalAlpha = 1;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        for (let i = 0; i < 8; i++) {
          const a = p.rotation + (i / 8) * Math.PI * 2;
          const r = i % 2 ? p.size * 0.28 : p.size * (1.3 - t * 0.4);
          ctx.lineTo(p.x + Math.cos(a) * r, p.y + Math.sin(a) * r);
        }
        ctx.fill();
      }
    });
    ctx.globalAlpha = 1;
  }

  drawCallouts(ctx: CanvasRenderingContext2D): void {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    const still = getPlayerSettings().reducedMotion;
    for (const c of this.callouts) {
      const k = c.t / c.life;
      const pop = !still && c.t < 0.08 ? 1.35 - (c.t / 0.08) * 0.35 : 1;
      ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      ctx.font = displayFont(Math.round(c.size * pop), 900);
      const y = c.y - (still ? 0 : k * 20);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.strokeText(c.text, c.x, y);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, c.x, y);
    }
    ctx.globalAlpha = 1;
    ctx.textBaseline = 'alphabetic';
  }
}
