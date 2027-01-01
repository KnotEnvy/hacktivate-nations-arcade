// Snow off the blades, breath in the cold, ice off the boards, confetti and the
// red lamp.

import { screenFlash } from '@/games/shared/fx/comfort';
import { ParticlePool, Shake } from '@/games/shared/fx/juice';
import { getPlayerSettings } from '@/lib/playerSettings';
import { CY, GOAL_DEPTH, GOAL_LINE, RINK_W, type Side } from '../sim/rink';
import { INK, makeLayer, type Ctx } from './kit';

const enum Kind {
  Snow,
  Fog,
  Confetti,
  Spark,
}

export class Effects {
  readonly shake = new Shake(9, 0.012, 1.9);
  private readonly pool = new ParticlePool(360);
  private readonly puff: HTMLCanvasElement | null;
  /** Seconds each goal lamp stays lit, indexed by the side that was scored on. */
  private readonly lamps: [number, number] = [0, 0];
  private flash = 0;
  private time = 0;

  constructor(private readonly rng: () => number) {
    this.puff = makeLayer(32, 32, 1, ctx => {
      const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      g.addColorStop(0.6, 'rgba(238, 246, 255, 0.55)');
      g.addColorStop(1, 'rgba(238, 246, 255, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 32, 32);
    });
  }

  spray(x: number, y: number, vx: number, vy: number, amount = 14): void {
    for (let i = 0; i < amount; i++) {
      this.pool.spawn({
        x,
        y,
        life: 0.25 + this.rng() * 0.3,
        vx: vx * (0.4 + this.rng() * 0.6) + (this.rng() - 0.5) * 120,
        vy: vy * (0.4 + this.rng() * 0.6) + (this.rng() - 0.5) * 120,
        drag: 5,
        size: 1.4 + this.rng() * 1.8,
        color: this.rng() < 0.5 ? '#ffffff' : '#a8cdee',
        kind: Kind.Snow,
      });
    }
  }

  /** A breath, drifting from the mouth. */
  fog(x: number, y: number, dx: number, dy: number): void {
    this.pool.spawn({
      x: x + dx * 9,
      y: y + dy * 9 - 4,
      life: 0.75 + this.rng() * 0.35,
      vx: dx * 22 + (this.rng() - 0.5) * 8,
      vy: dy * 22 - 9,
      drag: 2,
      size: 4 + this.rng() * 2,
      kind: Kind.Fog,
    });
  }

  confetti(x: number, y: number, colors: readonly string[]): void {
    const calm = getPlayerSettings().reducedMotion;
    for (let i = 0; i < (calm ? 30 : 130); i++) {
      const a = this.rng() * Math.PI * 2;
      const v = 60 + this.rng() * 300;
      this.pool.spawn({
        x,
        y,
        life: 1.2 + this.rng() * 1.3,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        drag: 2.6,
        gravity: 26,
        size: 3 + this.rng() * 3,
        spin: (this.rng() - 0.5) * 16,
        rotation: this.rng() * 6,
        color: colors[i % colors.length],
        kind: Kind.Confetti,
      });
    }
  }

  spark(x: number, y: number, color = '#ffffff'): void {
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + this.rng() * 0.3;
      this.pool.spawn({
        x,
        y,
        life: 0.18 + this.rng() * 0.12,
        vx: Math.cos(a) * 190,
        vy: Math.sin(a) * 190,
        drag: 7,
        size: 2,
        color,
        kind: Kind.Spark,
      });
    }
  }

  goalLamp(scoredOn: Side): void {
    this.lamps[scoredOn] = 3.2;
    this.flash = 0.5;
    this.shake.add(0.85);
  }

  update(dt: number): void {
    this.time += dt;
    this.pool.update(dt);
    this.shake.update(dt);
    this.lamps[0] = Math.max(0, this.lamps[0] - dt);
    this.lamps[1] = Math.max(0, this.lamps[1] - dt);
    this.flash = Math.max(0, this.flash - dt * 1.6);
  }

  clear(): void {
    this.pool.clear();
    this.shake.reset();
    this.lamps[0] = this.lamps[1] = 0;
    this.flash = 0;
  }

  /** In rink coordinates, over the players. */
  draw(ctx: Ctx): void {
    // Reduce motion keeps the sparks of a hit; no breath, ice spray or streamers.
    const calm = getPlayerSettings().reducedMotion;
    this.pool.forEach((p, t) => {
      if (calm && p.kind !== Kind.Spark) return;
      if (p.kind === Kind.Fog) {
        if (!this.puff) return;
        const r = p.size + (1 - t) * 9;
        ctx.globalAlpha = Math.min(1, (1 - t) * 6) * t * 0.85;
        ctx.drawImage(this.puff, p.x - r, p.y - r, r * 2, r * 2);
      } else if (p.kind === Kind.Confetti) {
        // Streamers: long, turning and catching the light edge-on.
        const flip = 0.25 + 0.75 * Math.abs(Math.cos(p.rotation * 1.7));
        ctx.save();
        ctx.globalAlpha = Math.min(1, t * 2.4);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation * 0.35);
        ctx.fillStyle = 'rgba(8, 17, 34, 0.45)';
        ctx.fillRect(-p.size * 1.3, 1, p.size * 2.6, p.size * flip);
        ctx.fillStyle = p.color;
        ctx.fillRect(
          -p.size * 1.3,
          -p.size * flip * 0.5,
          p.size * 2.6,
          p.size * flip
        );
        ctx.restore();
      } else {
        ctx.globalAlpha = Math.min(1, t * 1.6);
        // Round grains: squares read as broken pixels this close up.
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.58, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    ctx.globalAlpha = 1;
  }

  /** The lamps behind each net, in rink coordinates. */
  drawLamps(ctx: Ctx): void {
    for (const side of [0, 1] as const) {
      const x =
        side === 0
          ? GOAL_LINE - GOAL_DEPTH - 12
          : RINK_W - GOAL_LINE + GOAL_DEPTH + 12;
      const lit = this.lamps[side] > 0;
      // With flashes off the lamp is simply on: no throb, glow or beams.
      const { flashes, reducedMotion } = getPlayerSettings();
      const pulse = !lit
        ? 0
        : flashes && !reducedMotion
          ? 0.6 + 0.4 * Math.sin(this.time * 14)
          : 1;
      if (lit) {
        const g = ctx.createRadialGradient(x, CY, 4, x, CY, 150);
        g.addColorStop(0, `rgba(255, 40, 40, ${screenFlash(0.55) * pulse})`);
        g.addColorStop(1, 'rgba(255, 40, 40, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(x - 150, CY - 150, 300, 300);
        // Two beams sweeping round the lamp.
        if (!reducedMotion) {
          ctx.fillStyle = `rgba(255, 60, 50, ${screenFlash(0.28)})`;
          for (const turn of [0, Math.PI]) {
            const a = this.time * 5.5 + turn;
            ctx.beginPath();
            ctx.moveTo(x, CY);
            ctx.arc(x, CY, 260, a - 0.17, a + 0.17);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
      ctx.fillStyle = INK.outline;
      ctx.beginPath();
      ctx.arc(x, CY, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = lit && pulse > 0.55 ? '#ff5a5a' : '#6d1f2c';
      ctx.beginPath();
      ctx.arc(x, CY, 5.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** The horn: both lamps lit and the boards shaking. */
  horn(): void {
    this.lamps[0] = this.lamps[1] = 1.8;
    this.shake.add(0.35);
  }

  /** A white-hot blink over the whole picture at the moment of a goal. */
  drawFlash(ctx: Ctx, height = 600): void {
    if (this.flash <= 0) return;
    ctx.fillStyle = `rgba(255, 246, 226, ${screenFlash(this.flash * 0.7)})`;
    ctx.fillRect(0, 0, 800, height);
  }
}
