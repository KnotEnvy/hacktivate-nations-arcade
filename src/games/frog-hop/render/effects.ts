// Splashes, petals, rain and the floating words. Fixed pools, no allocation
// while the pond is running. Everything is kept in field units and placed by
// the view as it is drawn, so a phone can turn mid-splash.

import { HEIGHT, WIDTH } from '../content/layout';
import type { Weather } from '../content/places';
import { createRng, flashAlpha, HitStop, ParticlePool, Shake, type Particle } from '@/games/shared/fx/juice';
import { screenFlash } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { sansFont } from '@/games/shared/hud/canvasUi';
import { ellipse, line, type Ctx } from './draw';
import { WIDE_VIEW, type View } from './view';

const DROP = 0;
const RING = 1;
const DUST = 2;
const SPARK = 3;
const CROWN = 4;
const BUBBLE = 5;
const BLOOM = 6;
const WHOOSH = 7;

/** How long a raft gives under a landing frog, and by how far at most. */
const DIP_TIME = 0.28;
const DIP = 3.6;
export const CHEER_TIME = 0.9;

interface Popup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  age: number;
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
  /** Seconds the frog still looks alarmed after a close call. */
  startled = 0;
  private readonly pool = new ParticlePool(220);
  private readonly popups: Popup[] = [];
  private readonly motes: Mote[];
  private readonly dips = new Map<number, number>();
  private readonly cheers = [9, 9, 9, 9, 9];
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
    this.dips.clear();
    this.cheers.fill(9);
    this.startled = 0;
    this.flash = 0;
  }

  update(dt: number): void {
    this.pool.update(dt);
    this.shake.update(dt);
    this.flash = Math.max(0, this.flash - dt * 3);
    this.startled = Math.max(0, this.startled - dt);
    for (let i = 0; i < this.cheers.length; i++) this.cheers[i] += dt;
    for (const [id, age] of this.dips) {
      if (age + dt >= DIP_TIME) this.dips.delete(id);
      else this.dips.set(id, age + dt);
    }
    const rise = getPlayerSettings().reducedMotion ? 0 : 26;
    for (const p of this.popups) {
      p.life -= dt;
      p.age += dt;
      p.y -= dt * rise;
    }
    while (this.popups.length && this.popups[0].life <= 0) this.popups.shift();
  }

  /** A raft takes the frog's weight. */
  dip(platform: number): void {
    this.dips.set(platform, 0);
  }

  /** How far that raft sits below the waterline just now. */
  dipOf(platform: number): number {
    const age = this.dips.get(platform);
    if (age === undefined || getPlayerSettings().reducedMotion) return 0;
    const k = age / DIP_TIME;
    return Math.sin(k * Math.PI * 1.5) * DIP * (1 - k);
  }

  cheer(cove: number): void {
    this.cheers[cove] = 0;
  }

  /** Seconds since the frog in this cove got there. */
  cheerAge(cove: number): number {
    return this.cheers[cove] ?? 9;
  }

  say(x: number, y: number, text: string, color = '#ffffff', size = 20): void {
    if (this.popups.length >= 7) this.popups.shift();
    this.popups.push({ x: Math.max(90, Math.min(WIDTH - 90, x)), y, text, color, life: 1.4, age: 0, size });
  }

  flashScreen(color: string, strength: number): void {
    this.flashColor = color;
    this.flash = strength;
  }

  splash(x: number, y: number): void {
    this.pool.spawn({ x, y, life: 0.5, kind: CROWN, size: 10, color: '#effcff' });
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2;
      const s = 60 + this.rng() * 110;
      this.pool.spawn({
        x, y, life: 0.5 + this.rng() * 0.3, kind: DROP, size: 2 + this.rng() * 3,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s * 0.6 - 70, gravity: 260,
        color: i % 3 ? '#cdf3ff' : '#7fd0ee',
      });
    }
    // Bubbles come up where it went under.
    for (let i = 0; i < 9; i++) {
      this.pool.spawn({
        x: x + (this.rng() - 0.5) * 30, y: y + 4 + this.rng() * 8, life: 0.55 + this.rng() * 0.6,
        kind: BUBBLE, size: 2 + this.rng() * 3.5, vx: (this.rng() - 0.5) * 12, vy: -10 - this.rng() * 22,
        color: '#e6fbff',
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
    for (let i = 0; i < 9; i++) {
      const side = i % 2 ? 1 : -1;
      this.pool.spawn({
        x: x + side * 8, y: y + 12, life: 0.24 + this.rng() * 0.14, kind: DUST, size: 2 + this.rng() * 3,
        vx: side * (20 + this.rng() * 60), vy: -this.rng() * 24, drag: 4, color,
      });
    }
  }

  /** Petals open round a frog that has made it home. */
  bloom(x: number, y: number): void {
    this.pool.spawn({ x, y, life: 0.95, kind: BLOOM, size: 14, color: '#ffd3e6' });
  }

  /** The wind of something that only just missed. */
  whoosh(x: number, y: number, dir: number): void {
    this.startled = 0.5;
    this.pool.spawn({ x, y, life: 0.32, kind: WHOOSH, size: 1, vx: dir * 150, color: '#ffffff' });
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

  /** The wind of a near miss sweeps past under the frog, not over its face. */
  drawUnder(g: Ctx, view: View = WIDE_VIEW): void {
    if (getPlayerSettings().reducedMotion) return;
    this.pool.forEach((p, t) => {
      if (p.kind !== WHOOSH) return;
      const y = view.y(p.y);
      const back = -Math.sign(p.vx) * view.s;
      g.globalAlpha = Math.min(1, t * 1.8);
      for (let i = -1; i <= 1; i++) {
        const head = p.x + back * (4 + Math.abs(i) * 8);
        const gap = i * 13 * view.s;
        line(g, head, y + gap, head + back * (30 + 44 * t), y + gap, p.color, 3 * view.s);
      }
    });
    g.globalAlpha = 1;
  }

  drawParticles(g: Ctx, view: View = WIDE_VIEW): void {
    // Reduce motion keeps only the ripples, which say where something landed.
    const calm = getPlayerSettings().reducedMotion;
    this.pool.forEach((p, t) => {
      if (p.kind === WHOOSH || (calm && p.kind !== RING)) return;
      const y = view.y(p.y);
      const size = p.size * view.s;
      g.globalAlpha = Math.min(1, t * 1.6);
      if (p.kind === RING) {
        g.strokeStyle = p.color;
        g.lineWidth = 2 * view.s;
        g.beginPath();
        const r = size + (1 - t) * 26 * view.s;
        g.ellipse(p.x, y, r, r * 0.55, 0, 0, Math.PI * 2);
        g.stroke();
      } else if (p.kind === SPARK) {
        g.save();
        g.translate(p.x, y);
        g.rotate(p.rotation);
        g.fillStyle = p.color;
        g.fillRect(-size / 2, -size / 4, size, size / 2 + 1);
        g.restore();
      } else if (p.kind === CROWN) {
        crown(g, p, y, t, view.s);
      } else if (p.kind === BUBBLE) {
        g.strokeStyle = p.color;
        g.lineWidth = 1.6;
        g.beginPath();
        g.arc(p.x, y, size, 0, Math.PI * 2);
        g.stroke();
      } else if (p.kind === BLOOM) {
        bloom(g, p, y, t, view.s);
      } else {
        ellipse(g, p.x, y, size * (p.kind === DUST ? 1 + (1 - t) : 1), size, p.color);
      }
    });
    g.globalAlpha = 1;
  }

  drawPopups(g: Ctx, view: View = WIDE_VIEW): void {
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    const calm = getPlayerSettings().reducedMotion;
    for (const p of this.popups) {
      g.globalAlpha = Math.min(1, p.life * 2);
      // Words arrive a touch large and settle, so a new one catches the eye.
      const pop = calm ? 1 : 1 + Math.max(0, 0.14 - p.age) * 2.2;
      const size = Math.round((view.tall ? Math.max(30, p.size * 1.5) : p.size) * pop);
      g.font = sansFont(size, 800);
      g.lineWidth = view.tall ? 7 : 5;
      g.strokeStyle = 'rgba(14,28,22,0.85)';
      let x = p.x;
      if (view.tall) {
        const half = (g.measureText(p.text)?.width ?? 0) / 2 + 8;
        x = Math.max(half, Math.min(WIDTH - half, x));
      }
      const y = view.y(p.y);
      g.strokeText(p.text, x, y);
      g.fillStyle = p.color;
      g.fillText(p.text, x, y);
    }
    g.globalAlpha = 1;
    g.textBaseline = 'alphabetic';
  }

  drawFlash(g: Ctx, view: View = WIDE_VIEW): void {
    const alpha = screenFlash(flashAlpha(this.flash));
    if (alpha <= 0) return;
    g.globalAlpha = alpha;
    g.fillStyle = this.flashColor;
    g.fillRect(0, 0, WIDTH, view.height);
    g.globalAlpha = 1;
  }

  drawWeather(g: Ctx, kind: Weather, time: number, view: View = WIDE_VIEW): void {
    // Weather only drifts, so Reduce motion leaves it out.
    if (getPlayerSettings().reducedMotion) return;
    const count = kind === 'rain' ? 90 : kind === 'snow' ? 70 : kind === 'petals' ? 22 : 30;
    const t = time;
    const H = view.height;
    const spread = H / HEIGHT;
    const s = view.s;
    for (let i = 0; i < count; i++) {
      const m = this.motes[i];
      const my = m.y * spread;
      if (kind === 'rain') {
        const y = (my + t * 620 * m.speed) % H;
        const x = (m.x - t * 90) % WIDTH;
        const px = x < 0 ? x + WIDTH : x;
        line(g, px, y, px - 3 * s, y + 14 * s, 'rgba(210,232,255,0.45)', 1.3 * s);
        if (i % 6 === 0) {
          const r = ((t * 20 * m.speed + i) % 12) * s;
          g.strokeStyle = `rgba(220,240,255,${0.4 - r / (34 * s)})`;
          g.lineWidth = 1;
          g.beginPath();
          g.ellipse(m.x, view.y(120 + (m.y % 195)), r, r * 0.5, 0, 0, Math.PI * 2);
          g.stroke();
        }
      } else if (kind === 'snow') {
        const y = (my + t * 40 * m.speed) % H;
        const x = (m.x + Math.sin(t * m.speed + m.phase) * 18 + WIDTH) % WIDTH;
        ellipse(g, x, y, (1.6 + m.speed) * s, (1.6 + m.speed) * s, 'rgba(255,255,255,0.85)');
      } else if (kind === 'petals') {
        const x = (m.x + t * 26 * m.speed) % WIDTH;
        const y = (my + t * 14 * m.speed + Math.sin(t + m.phase) * 14) % H;
        ellipse(g, x, y, 4 * s, 2.2 * s, i % 3 ? '#ffd9e8' : '#fff3c4', Math.sin(t * 2 + m.phase));
      } else {
        const x = (m.x + Math.sin(t * 0.5 * m.speed + m.phase) * 30 + WIDTH) % WIDTH;
        const rise = kind === 'lanterns' ? t * 16 * m.speed : 0;
        const y = (((my - rise + Math.cos(t * 0.7 + m.phase) * 20) % H) + H) % H;
        const glow = 0.45 + 0.45 * Math.sin(t * 2.4 * m.speed + m.phase);
        const rgb = kind === 'lanterns' ? '255,186,110' : '214,255,130';
        ellipse(g, x, y, 6 * s, 6 * s, `rgba(${rgb},${glow * 0.2})`);
        ellipse(g, x, y, 1.8 * s, 1.8 * s, `rgba(${rgb},${glow})`);
      }
    }
  }
}

/** A ring of foam thrown open with the water standing up round it. */
function crown(g: Ctx, p: Particle, y: number, t: number, s: number): void {
  const done = 1 - t;
  const r = (p.size + done * 30) * s;
  g.strokeStyle = p.color;
  g.lineWidth = 5 * s * t + 1;
  g.beginPath();
  g.ellipse(p.x, y + 4 * s, r, r * 0.5, 0, 0, Math.PI * 2);
  g.stroke();
  const height = Math.sin(Math.min(1, done * 1.25) * Math.PI) * 30 * s;
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.3;
    const x = p.x + Math.cos(a) * r * 0.82;
    const base = y + 4 * s + Math.sin(a) * r * 0.4;
    const tip = base - height * (i % 2 ? 1 : 0.65);
    line(g, x, base, x + Math.cos(a) * 5 * s, tip, p.color, 4 * s * t + 1);
    ellipse(g, x + Math.cos(a) * 5 * s, tip, 3 * s, 3 * s, p.color);
  }
}

function bloom(g: Ctx, p: Particle, y: number, t: number, s: number): void {
  const open = Math.min(1, (1 - t) * 2.4);
  const reach = (p.size + open * 30) * s;
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2 + open * 0.5;
    ellipse(
      g,
      p.x + Math.cos(a) * reach,
      y + Math.sin(a) * reach * 0.72,
      10 * s * open,
      4.5 * s * open,
      i % 2 ? p.color : '#fffaf0',
      a
    );
  }
}
