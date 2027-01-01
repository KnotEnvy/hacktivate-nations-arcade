// Sparks, fire, speed lines, floating words and the knock of an impact.

import { HitStop, ParticlePool, Shake } from '@/games/shared/fx/juice';
import { screenFlash } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { disc, HEIGHT, label, makeLayer, stroke, WIDTH, type Ctx } from './canvas';
import type { View } from './view';
import { puff } from './items';

const FIRE = 0;
const SPARK = 1;
const SMOKE = 2;
const DEBRIS = 3;
const SPRAY = 4;

interface Popup {
  x: number;
  y: number;
  text: string;
  colour: string;
  size: number;
  life: number;
}

export class Effects {
  readonly shake = new Shake(12, 0.016);
  readonly hitStop = new HitStop();
  private readonly pool = new ParticlePool(300);
  private readonly popups: Popup[] = [];
  private flash = 0;
  private flashColour = '#ffffff';
  private hurt = 0;
  private edge: HTMLCanvasElement | null = null;
  private time = 0;
  /** How much larger floating words are written, for a phone held upright. */
  grow = 1;

  /** The picture changed shape: what was placed on the old one goes. */
  clearScreen(): void {
    this.pool.clear();
    this.popups.length = 0;
  }

  reset(): void {
    this.pool.clear();
    this.popups.length = 0;
    this.shake.reset();
    this.hitStop.reset();
    this.flash = this.hurt = this.time = 0;
  }

  update(dt: number): void {
    this.time += dt;
    this.pool.update(dt);
    this.shake.update(dt);
    this.flash = Math.max(0, this.flash - dt * 2.4);
    this.hurt = Math.max(0, this.hurt - dt * 1.3);
    const rise = getPlayerSettings().reducedMotion ? 0 : 34;
    for (const p of this.popups) {
      p.life -= dt;
      p.y -= rise * dt;
    }
    while (this.popups.length && this.popups[0].life <= 0) this.popups.shift();
  }

  say(x: number, y: number, text: string, colour: string, size = 24): void {
    if (this.popups.length > 6) this.popups.shift();
    const margin = this.grow > 1 ? 150 : 90;
    this.popups.push({ x: Math.max(margin, Math.min(WIDTH - margin, x)), y, text, colour, size: size * this.grow, life: 1.1 });
  }

  flashScreen(colour: string, strength: number): void {
    this.flashColour = colour;
    this.flash = Math.max(this.flash, strength);
  }

  wound(): void {
    this.hurt = 1;
  }

  explode(x: number, y: number, size: number): void {
    const n = Math.ceil(14 * Math.min(2, size));
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = (40 + Math.random() * 190) * size;
      this.pool.spawn({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.7 - 40, life: 0.3 + Math.random() * 0.35, size: (14 + Math.random() * 20) * size, drag: 3.2, kind: FIRE });
    }
    for (let i = 0; i < n / 2; i++) {
      this.pool.spawn({ x: x + (Math.random() - 0.5) * 60 * size, y: y - Math.random() * 30 * size, vy: -30 - Math.random() * 60, life: 0.7 + Math.random() * 0.6, size: (16 + Math.random() * 22) * size, kind: SMOKE });
    }
    for (let i = 0; i < n; i++) {
      this.pool.spawn({ x, y, vx: (Math.random() - 0.5) * 460 * size, vy: -80 - Math.random() * 260, gravity: 700, life: 0.5 + Math.random() * 0.4, size: 3 + Math.random() * 5 * size, spin: (Math.random() - 0.5) * 16, color: Math.random() < 0.5 ? '#ffd35c' : '#2a2140', kind: DEBRIS });
    }
  }

  /** Bits of bodywork knocked off the player's car. */
  shards(x: number, y: number, k = 1): void {
    for (let i = 0; i < 12; i++) {
      this.pool.spawn({
        x: x + (Math.random() - 0.5) * 90 * k, y,
        vx: (Math.random() - 0.5) * 520 * k, vy: (-160 - Math.random() * 260) * k, gravity: 820 * k,
        life: 0.55 + Math.random() * 0.35, size: (9 + Math.random() * 11) * k, spin: (Math.random() - 0.5) * 18,
        color: i % 3 === 0 ? '#fff6dc' : i % 3 === 1 ? '#ff4a6a' : '#2a1c48', kind: DEBRIS,
      });
    }
  }

  sparks(x: number, y: number, n = 10, colour = '#ffe58a'): void {
    for (let i = 0; i < n; i++) {
      this.pool.spawn({ x, y, vx: (Math.random() - 0.5) * 420, vy: -40 - Math.random() * 220, gravity: 620, life: 0.18 + Math.random() * 0.25, color: colour, kind: SPARK });
    }
  }

  smoke(x: number, y: number, size: number, drift = 0): void {
    this.pool.spawn({ x, y, vx: drift + (Math.random() - 0.5) * 40, vy: 30 + Math.random() * 40, life: 0.35 + Math.random() * 0.25, size, kind: SMOKE });
  }

  spray(x: number, y: number, side: number): void {
    this.pool.spawn({ x, y, vx: side * (60 + Math.random() * 120), vy: -60 - Math.random() * 90, gravity: 460, life: 0.3 + Math.random() * 0.25, size: 3 + Math.random() * 4, color: '#e6fbff', kind: SPRAY });
  }

  drawParticles(g: Ctx): void {
    // Reduce motion keeps the blast and the sparks of a hit; nothing that drifts.
    const calm = getPlayerSettings().reducedMotion;
    this.pool.forEach((p, t) => {
      if (calm && p.kind !== FIRE && p.kind !== SPARK) return;
      if (p.kind === FIRE) puff(g, 'blast', p.x, p.y, p.size * (0.4 + t * 0.8));
      else if (p.kind === SMOKE) {
        g.globalAlpha = t * 0.8;
        puff(g, 'puff', p.x, p.y, p.size * (1.9 - t));
        g.globalAlpha = 1;
      } else if (p.kind === SPARK) stroke(g, [p.x, p.y, p.x - p.vx * 0.035, p.y - p.vy * 0.035], p.color, 2.5);
      else if (p.kind === SPRAY) {
        g.globalAlpha = t;
        disc(g, p.x, p.y, p.size * 0.7, p.color);
        g.globalAlpha = 1;
      } else {
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.rotation);
        g.fillStyle = p.color;
        g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        g.restore();
      }
    });
  }

  /** Streaks rushing out from the vanishing point, only at real speed. */
  speedLines(g: Ctx, strength: number, view: View, nitro = false): void {
    if (strength <= 0 || getPlayerSettings().reducedMotion) return;
    // Nitro burns pink and doubles up; a turbo or a downhill run stays white.
    g.strokeStyle = nitro ? `rgba(255,176,232,${0.42 * strength})` : `rgba(255,244,230,${0.24 * strength})`;
    g.lineWidth = (view.tall ? 2.4 : 1.6) * (nitro ? 1.4 : 1);
    const cy = view.horizon + 20;
    const reach = view.tall ? view.h / 760 : 1;
    g.beginPath();
    for (let i = 0; i < (nitro ? 40 : 22); i++) {
      const a = i * 2.39996;
      const phase = (this.time * (1.6 + (i % 5) * 0.2) + i * 0.137) % 1;
      // Nitro's streaks reach in further, where they are seen.
      const from = (nitro ? 290 + phase * 240 : 370 + phase * 200) * (view.tall ? 0.8 : 1);
      const to = from + (18 + 60 * strength * phase) * reach;
      const cos = Math.cos(a);
      const sin = Math.sin(a) * (view.tall ? 1.4 : 0.7);
      g.moveTo(400 + cos * from, cy + sin * from);
      g.lineTo(400 + cos * to, cy + sin * to);
    }
    g.stroke();
  }

  drawOverlay(g: Ctx, h = HEIGHT): void {
    if (this.hurt > 0) {
      this.edge ??= makeLayer(WIDTH, HEIGHT, c => {
        const red = c.createRadialGradient(400, 300, 220, 400, 300, 520);
        red.addColorStop(0, 'rgba(255,30,70,0)');
        red.addColorStop(1, 'rgba(255,30,70,0.85)');
        c.fillStyle = red;
        c.fillRect(0, 0, WIDTH, HEIGHT);
      }, 1);
      if (this.edge) {
        g.globalAlpha = screenFlash(this.hurt);
        g.drawImage(this.edge, 0, 0, WIDTH, h);
        g.globalAlpha = 1;
      }
    }
    if (this.flash > 0) {
      g.globalAlpha = screenFlash(this.flash);
      g.fillStyle = this.flashColour;
      g.fillRect(0, 0, WIDTH, h);
      g.globalAlpha = 1;
    }
  }

  drawPopups(g: Ctx): void {
    for (const p of this.popups) {
      g.globalAlpha = Math.min(1, p.life * 2.5);
      label(g, p.text, p.x, p.y, p.size, p.colour, 'center');
      g.globalAlpha = 1;
    }
  }
}
