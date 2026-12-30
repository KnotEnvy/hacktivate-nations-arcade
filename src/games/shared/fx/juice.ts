// Small, optional feedback helpers. They respect the player's comfort settings
// so games do not have to. Art style stays with each game: particles are drawn
// by the caller.

import { getPlayerSettings } from '@/lib/playerSettings';

/** Trauma-based camera shake: add trauma on impact, apply before drawing. */
export class Shake {
  private trauma = 0;
  private time = 0;
  x = 0;
  y = 0;
  angle = 0;

  constructor(
    private readonly maxOffset = 10,
    private readonly maxAngle = 0.02,
    private readonly decay = 1.8
  ) {}

  add(amount: number): void {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  update(dt: number): void {
    this.time += dt;
    this.trauma = Math.max(0, this.trauma - this.decay * dt);
    const k = this.trauma * this.trauma * getPlayerSettings().screenShake;
    const t = this.time * 34;
    this.x = this.maxOffset * k * Math.sin(t * 1.13);
    this.y = this.maxOffset * k * Math.sin(t * 0.91 + 1.7);
    this.angle = this.maxAngle * k * Math.sin(t * 0.77 + 4.1);
  }

  apply(ctx: CanvasRenderingContext2D, cx = 400, cy = 300): void {
    if (!this.x && !this.y && !this.angle) return;
    // Turned off from the pause card: the frame behind it is still at once.
    if (!getPlayerSettings().screenShake) return;
    ctx.translate(cx + this.x, cy + this.y);
    ctx.rotate(this.angle);
    ctx.translate(-cx, -cy);
  }

  reset(): void {
    this.trauma = this.x = this.y = this.angle = 0;
  }
}

/** A brief freeze on impact: pass dt through `filter` before simulating. */
export class HitStop {
  private left = 0;

  trigger(seconds: number): void {
    this.left = Math.max(this.left, Math.min(0.15, seconds));
  }

  filter(dt: number): number {
    if (this.left <= 0) return dt;
    const used = Math.min(this.left, dt);
    this.left -= used;
    return dt - used;
  }

  reset(): void {
    this.left = 0;
  }
}

/**
 * Opacity for a flash, softened when the player asks. A flash of the whole
 * screen wants `screenFlash` from ./comfort instead: none at all.
 */
export const flashAlpha = (wanted: number): number =>
  getPlayerSettings().flashes ? wanted : Math.min(wanted, 0.12);

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  rotation: number;
  spin: number;
  gravity: number;
  drag: number;
  color: string;
  kind: number;
}

/** Fixed-size pool: no garbage mid-run, and the oldest particle is reused. */
export class ParticlePool {
  private readonly items: Particle[];
  private cursor = 0;

  constructor(capacity = 256) {
    this.items = Array.from({ length: capacity }, () => ({
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      size: 1,
      rotation: 0,
      spin: 0,
      gravity: 0,
      drag: 0,
      color: '#fff',
      kind: 0,
    }));
  }

  spawn(
    init: Partial<Particle> & { x: number; y: number; life: number }
  ): void {
    const p = this.items[this.cursor];
    this.cursor = (this.cursor + 1) % this.items.length;
    p.vx = p.vy = p.rotation = p.spin = p.gravity = p.drag = p.kind = 0;
    p.size = 2;
    p.color = '#fff';
    Object.assign(p, init);
    p.maxLife = init.life;
  }

  update(dt: number): void {
    for (const p of this.items) {
      if (p.life <= 0) continue;
      p.life -= dt;
      p.vy += p.gravity * dt;
      if (p.drag) {
        const k = Math.exp(-p.drag * dt);
        p.vx *= k;
        p.vy *= k;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.spin * dt;
    }
  }

  /** `t` runs 1 -> 0 over the particle's life. */
  forEach(draw: (p: Particle, t: number) => void): void {
    for (const p of this.items) {
      if (p.life > 0) draw(p, p.life / p.maxLife);
    }
  }

  clear(): void {
    for (const p of this.items) p.life = 0;
  }
}

/** Seeded RNG for anything a test or a daily seed must reproduce. */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
