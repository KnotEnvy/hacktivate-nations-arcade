// Glass shards, gold flakes, spilt ink, flying motes of mana and the numbers
// that float off a wound. All pooled; reduced motion thins them out.

import { ParticlePool } from '@/games/shared/fx/juice';
import { getPlayerSettings } from '@/lib/playerSettings';
import { text } from '../render/text';
import { GOLD_LIGHT, LEAD } from '../render/theme';

type Ctx = CanvasRenderingContext2D;

const SHARD = 0;
const FLAKE = 1;
const INKDROP = 2;

interface Mote {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  cx: number;
  cy: number;
  t: number;
  dur: number;
  color: string;
}

interface Floater {
  x: number;
  y: number;
  value: string;
  color: string;
  size: number;
  t: number;
}

const calm = () => getPlayerSettings().reducedMotion;

export class Fx {
  private readonly particles = new ParticlePool(220);
  private readonly motes: Mote[] = Array.from({ length: 64 }, () => ({
    x0: 0, y0: 0, x1: 0, y1: 0, cx: 0, cy: 0, t: 1, dur: 1, color: '#fff',
  }));
  private readonly floaters: Floater[] = Array.from({ length: 24 }, () => ({
    x: 0, y: 0, value: '', color: '#fff', size: 18, t: 9,
  }));
  private mote = 0;
  private floater = 0;
  private spread = 0;
  /** How much larger than the 4:3 page's the glass and sparks are. */
  scale = 1;

  shatter(x: number, y: number, color: string): void {
    const n = calm() ? 2 : 6;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (x + y) * 0.13;
      const v = (60 + ((i * 47 + x) % 90)) * this.scale;
      this.particles.spawn({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 70 * this.scale,
        gravity: 620 * this.scale,
        life: 0.42,
        size: (4 + (i % 3) * 1.6) * this.scale,
        rotation: a,
        spin: i % 2 ? 9 : -9,
        color,
        kind: SHARD,
      });
    }
  }

  gild(x: number, y: number, count: number): void {
    const n = calm() ? Math.ceil(count / 4) : count;
    for (let i = 0; i < n; i++) {
      const a = i * 2.399;
      const v = 30 + ((i * 37) % 130);
      this.particles.spawn({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 90,
        gravity: 190,
        drag: 1.4,
        life: 0.8 + (i % 4) * 0.12,
        size: (2.5 + (i % 3)) * this.scale,
        spin: 6 + (i % 5),
        color: i % 3 ? GOLD_LIGHT : '#d7a73c',
        kind: FLAKE,
      });
    }
  }

  splat(x: number, y: number, color: string, count = 12): void {
    const n = calm() ? 4 : count;
    for (let i = 0; i < n; i++) {
      const a = i * 2.399;
      const v = 50 + ((i * 53) % 160);
      this.particles.spawn({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 40,
        gravity: 420,
        life: 0.5,
        size: (2 + (i % 4)) * this.scale,
        color,
        kind: INKDROP,
      });
    }
  }

  /** A spark that arcs from a cleared gem to whoever gains from it. */
  stream(x0: number, y0: number, x1: number, y1: number, color: string): void {
    const m = this.motes[this.mote];
    this.mote = (this.mote + 1) % this.motes.length;
    this.spread = (this.spread + 1) % 7;
    m.x0 = x0;
    m.y0 = y0;
    m.x1 = x1;
    m.y1 = y1;
    m.cx = (x0 + x1) / 2 + (this.spread - 3) * 16;
    m.cy = Math.min(y0, y1) - 40 - this.spread * 8;
    m.t = 0;
    m.dur = 0.34 + this.spread * 0.02;
    m.color = color;
  }

  float(x: number, y: number, value: string, color: string, size = 20): void {
    const f = this.floaters[this.floater];
    this.floater = (this.floater + 1) % this.floaters.length;
    // Keep numbers that land together from covering each other.
    const stacked = this.floaters.filter(o => o.t < 0.25 && Math.abs(o.x - x) < 30 && Math.abs(o.y - y) < 40).length;
    f.x = x;
    f.y = y + stacked * (size + 2);
    f.value = value;
    f.color = color;
    f.size = size;
    f.t = 0;
  }

  update(dt: number): void {
    this.particles.update(dt);
    for (const m of this.motes) if (m.t < m.dur) m.t += dt;
    for (const f of this.floaters) if (f.t < 1.1) f.t += dt;
  }

  draw(c: Ctx): void {
    this.particles.forEach((p, t) => {
      c.globalAlpha = Math.min(1, t * 2.2);
      c.fillStyle = p.color;
      if (p.kind === INKDROP) {
        c.beginPath();
        c.arc(p.x, p.y, p.size * (0.5 + t * 0.5), 0, Math.PI * 2);
        c.fill();
        return;
      }
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.rotation);
      if (p.kind === FLAKE) {
        // Gold leaf turns over and glints; flashes off keeps it face up.
        const face = getPlayerSettings().flashes ? Math.abs(Math.cos(p.rotation * 2)) : 1;
        c.fillRect(-p.size / 2, (-p.size / 2) * face, p.size, p.size * face);
      } else {
        c.beginPath();
        c.moveTo(-p.size, p.size * 0.6);
        c.lineTo(p.size * 0.9, p.size * 0.4);
        c.lineTo(-p.size * 0.1, -p.size);
        c.closePath();
        c.fill();
        c.strokeStyle = LEAD;
        c.lineWidth = 1;
        c.stroke();
      }
      c.restore();
    });
    for (const m of this.motes) {
      if (m.t >= m.dur) continue;
      const k = m.t / m.dur;
      for (let tail = 0; tail < 3; tail++) {
        const u = Math.max(0, k - tail * 0.07);
        const e = u * u * (3 - 2 * u);
        const x = (1 - e) * (1 - e) * m.x0 + 2 * (1 - e) * e * m.cx + e * e * m.x1;
        const y = (1 - e) * (1 - e) * m.y0 + 2 * (1 - e) * e * m.cy + e * e * m.y1;
        c.globalAlpha = 0.95 - tail * 0.3;
        c.fillStyle = tail ? m.color : '#fff6dc';
        c.beginPath();
        c.arc(x, y, (5 - tail) * this.scale, 0, Math.PI * 2);
        c.fill();
      }
    }
    for (const f of this.floaters) {
      if (f.t >= 1.1) continue;
      const k = f.t / 1.1;
      const pop = f.t < 0.12 && !calm() ? 1 + (0.12 - f.t) * 4 : 1;
      c.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
      const y = f.y - (calm() ? 6 : 26) * Math.min(1, f.t * 2);
      const size = Math.round(f.size * pop);
      for (const [dx, dy] of [[-1.5, 0], [1.5, 0], [0, -1.5], [0, 1.8]]) {
        text(c, f.value, f.x + dx, y + dy, { size, weight: 800, align: 'center', color: '#1b0d06', mono: true });
      }
      text(c, f.value, f.x, y, { size, weight: 800, align: 'center', color: f.color, mono: true });
    }
    c.globalAlpha = 1;
  }

  clear(): void {
    this.particles.clear();
    for (const m of this.motes) m.t = m.dur;
    for (const f of this.floaters) f.t = 9;
  }
}
