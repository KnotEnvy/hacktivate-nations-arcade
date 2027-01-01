// Splashes, petals, rain and the floating words. Fixed pools, no allocation
// while the pond is running.

import { HEIGHT, WIDTH } from '../content/layout';
import type { Weather } from '../content/places';
import { createRng, flashAlpha, HitStop, ParticlePool, Shake } from '@/games/shared/fx/juice';
import { screenFlash } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { sansFont } from '@/games/shared/hud/canvasUi';
import { ellipse, line, type Ctx } from './draw';

const DROP = 0;
const RING = 1;
const DUST = 2;
const SPARK = 3;

interface Popup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  size: number;
}

interface Mote {
  x: number;
  y: number;
  phase: number;
  speed: number;
}

export class Effects {
  readonly shake = new Shake(9, 0.012);
  readonly hitStop = new HitStop();
  private readonly pool = new ParticlePool(220);
  private readonly popups: Popup[] = [];
  private readonly motes: Mote[];
  private flash = 0;
  private flashColor = '#ffffff';
  private readonly rng = createRng(77);

  constructor() {
    this.motes = Array.from({ length: 90 }, () => ({
      x: this.rng() * WIDTH,
      y: this.rng() * HEIGHT,
      phase: this.rng() * Math.PI * 2,
      speed: 0.6 + this.rng() * 0.8,
    }));
  }

  reset(): void {
    this.pool.clear();
    this.popups.length = 0;
    this.shake.reset();
    this.hitStop.reset();
    this.flash = 0;
  }

  update(dt: number): void {
    this.pool.update(dt);
    this.shake.update(dt);
    this.flash = Math.max(0, this.flash - dt * 3);
    const rise = getPlayerSettings().reducedMotion ? 0 : 26;
    for (const p of this.popups) {
      p.life -= dt;
      p.y -= dt * rise;
    }
    while (this.popups.length && this.popups[0].life <= 0) this.popups.shift();
  }

  say(x: number, y: number, text: string, color = '#ffffff', size = 20): void {
    if (this.popups.length >= 7) this.popups.shift();
    this.popups.push({ x: Math.max(90, Math.min(WIDTH - 90, x)), y, text, color, life: 1.4, size });
  }

  flashScreen(color: string, strength: number): void {
    this.flashColor = color;
    this.flash = strength;
  }

  splash(x: number, y: number): void {
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      const s = 60 + this.rng() * 90;
      this.pool.spawn({
        x, y, life: 0.6, kind: DROP, size: 2 + this.rng() * 3,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6 - 60, gravity: 240,
        color: i % 3 ? '#cdf3ff' : '#7fd0ee',
      });
    }
    this.ripple(x, y, 3);
  }

  ripple(x: number, y: number, count = 1): void {
    for (let i = 0; i < count; i++) {
      this.pool.spawn({ x, y, life: 0.55 + i * 0.18, kind: RING, size: 8 + i * 6, color: '#e6fbff' });
    }
  }

  dust(x: number, y: number, color = '#e8d8b0'): void {
    for (let i = 0; i < 7; i++) {
      this.pool.spawn({
        x, y: y + 12, life: 0.3, kind: DUST, size: 2 + this.rng() * 3,
        vx: (this.rng() - 0.5) * 90, vy: -this.rng() * 30, color,
      });
    }
  }

  burst(x: number, y: number, colors: readonly string[], count: number, speed = 120): void {
    for (let i = 0; i < count; i++) {
      const a = this.rng() * Math.PI * 2;
      const s = speed * (0.4 + this.rng());
      this.pool.spawn({
        x, y, life: 0.5 + this.rng() * 0.5, kind: SPARK, size: 2.5 + this.rng() * 3,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, gravity: 220,
        color: colors[i % colors.length], spin: 8,
      });
    }
  }

  confetti(): void {
    for (let i = 0; i < 70; i++) {
      this.pool.spawn({
        x: this.rng() * WIDTH, y: -10 - this.rng() * 80, life: 2.6, kind: SPARK,
        size: 3 + this.rng() * 3, vx: (this.rng() - 0.5) * 60, vy: 90 + this.rng() * 120,
        gravity: 30, spin: 6, color: ['#ffd35c', '#ff7aa8', '#8fe043', '#6fd0ff'][i % 4],
      });
    }
  }

  drawParticles(g: Ctx): void {
    // Reduce motion keeps only the ripples, which say where something landed.
    const calm = getPlayerSettings().reducedMotion;
    this.pool.forEach((p, t) => {
      if (calm && p.kind !== RING) return;
      g.globalAlpha = Math.min(1, t * 1.6);
      if (p.kind === RING) {
        g.strokeStyle = p.color;
        g.lineWidth = 2;
        g.beginPath();
        const r = p.size + (1 - t) * 26;
        g.ellipse(p.x, p.y, r, r * 0.55, 0, 0, Math.PI * 2);
        g.stroke();
      } else if (p.kind === SPARK) {
        g.save();
        g.translate(p.x, p.y);
        g.rotate(p.rotation);
        g.fillStyle = p.color;
        g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2 + 1);
        g.restore();
      } else {
        ellipse(g, p.x, p.y, p.size * (p.kind === DUST ? 1 + (1 - t) : 1), p.size, p.color);
      }
    });
    g.globalAlpha = 1;
  }

  drawPopups(g: Ctx): void {
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    for (const p of this.popups) {
      g.globalAlpha = Math.min(1, p.life * 2);
      g.font = sansFont(p.size, 800);
      g.lineWidth = 5;
      g.strokeStyle = 'rgba(14,28,22,0.85)';
      g.strokeText(p.text, p.x, p.y);
      g.fillStyle = p.color;
      g.fillText(p.text, p.x, p.y);
    }
    g.globalAlpha = 1;
    g.textBaseline = 'alphabetic';
  }

  drawFlash(g: Ctx): void {
    const alpha = screenFlash(flashAlpha(this.flash));
    if (alpha <= 0) return;
    g.globalAlpha = alpha;
    g.fillStyle = this.flashColor;
    g.fillRect(0, 0, WIDTH, HEIGHT);
    g.globalAlpha = 1;
  }

  drawWeather(g: Ctx, kind: Weather, time: number): void {
    // Weather only drifts, so Reduce motion leaves it out.
    if (getPlayerSettings().reducedMotion) return;
    const count = kind === 'rain' ? 90 : kind === 'snow' ? 70 : kind === 'petals' ? 22 : 30;
    const t = time;
    for (let i = 0; i < count; i++) {
      const m = this.motes[i];
      if (kind === 'rain') {
        const y = (m.y + t * 620 * m.speed) % HEIGHT;
        const x = (m.x - t * 90) % WIDTH;
        const px = x < 0 ? x + WIDTH : x;
        line(g, px, y, px - 3, y + 14, 'rgba(210,232,255,0.45)', 1.3);
        if (i % 6 === 0) {
          const r = (t * 20 * m.speed + i) % 12;
          g.strokeStyle = `rgba(220,240,255,${0.4 - r / 34})`;
          g.lineWidth = 1;
          g.beginPath();
          g.ellipse(m.x, 120 + (m.y % 195), r, r * 0.5, 0, 0, Math.PI * 2);
          g.stroke();
        }
      } else if (kind === 'snow') {
        const y = (m.y + t * 40 * m.speed) % HEIGHT;
        const x = (m.x + Math.sin(t * m.speed + m.phase) * 18 + WIDTH) % WIDTH;
        ellipse(g, x, y, 1.6 + m.speed, 1.6 + m.speed, 'rgba(255,255,255,0.85)');
      } else if (kind === 'petals') {
        const x = (m.x + t * 26 * m.speed) % WIDTH;
        const y = (m.y + t * 14 * m.speed + Math.sin(t + m.phase) * 14) % HEIGHT;
        ellipse(g, x, y, 4, 2.2, i % 3 ? '#ffd9e8' : '#fff3c4', Math.sin(t * 2 + m.phase));
      } else {
        const x = (m.x + Math.sin(t * 0.5 * m.speed + m.phase) * 30 + WIDTH) % WIDTH;
        const rise = kind === 'lanterns' ? t * 16 * m.speed : 0;
        const y = (((m.y - rise + Math.cos(t * 0.7 + m.phase) * 20) % HEIGHT) + HEIGHT) % HEIGHT;
        const glow = 0.45 + 0.45 * Math.sin(t * 2.4 * m.speed + m.phase);
        const rgb = kind === 'lanterns' ? '255,186,110' : '214,255,130';
        ellipse(g, x, y, 6, 6, `rgba(${rgb},${glow * 0.2})`);
        ellipse(g, x, y, 1.8, 1.8, `rgba(${rgb},${glow})`);
      }
    }
  }
}
