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

/** A spell poured over the window: flames, ink or rings of its colour. */
export type Flood = 'fire' | 'ink' | 'tide' | 'leaf';

interface Wash {
  kind: Flood;
  x: number;
  y: number;
  w: number;
  h: number;
  t: number;
}

/** A brush stroke across a wounded face, or a gilt rule along a long match. */
interface Stroke {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  color: string;
  width: number;
  t: number;
}

interface Seal {
  x: number;
  y: number;
  r: number;
  t: number;
}

const FLOOD_TIME = 0.9;
const STROKE_TIME = 0.45;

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
  private readonly strokes: Stroke[] = Array.from({ length: 6 }, () => ({
    x0: 0, y0: 0, x1: 0, y1: 0, color: '#fff', width: 8, t: 9,
  }));
  private wash: Wash | null = null;
  private wax: Seal | null = null;
  private stroke = 0;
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

  flood(kind: Flood, x: number, y: number, w: number, h: number): void {
    this.wash = { kind, x, y, w, h, t: 0 };
  }

  /** A painted line from (x0, y0) to (x1, y1). */
  paint(x0: number, y0: number, x1: number, y1: number, color: string, width: number): void {
    const s = this.strokes[this.stroke];
    this.stroke = (this.stroke + 1) % this.strokes.length;
    Object.assign(s, { x0, y0, x1, y1, color, width, t: 0 });
  }

  /** The wax that binds a beast, pressed onto its picture. */
  seal(x: number, y: number, r: number): void {
    this.wax = { x, y, r, t: 0 };
  }

  /** Gold leaf shaken down over the whole page. */
  rain(width: number): void {
    const n = calm() ? 10 : 70;
    for (let i = 0; i < n; i++) {
      this.particles.spawn({
        x: ((i * 131) % width) + 6,
        y: -10 - ((i * 47) % 140),
        vx: ((i * 29) % 70) - 35,
        vy: 230 + ((i * 53) % 260),
        gravity: 180,
        life: 1.5,
        size: (4 + (i % 3) * 1.5) * this.scale,
        spin: 5 + (i % 5),
        color: i % 3 ? GOLD_LIGHT : '#d7a73c',
        kind: FLAKE,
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
    f.size = Math.round(size * Math.min(1.35, this.scale));
    f.t = 0;
  }

  update(dt: number): void {
    this.particles.update(dt);
    for (const m of this.motes) if (m.t < m.dur) m.t += dt;
    for (const s of this.strokes) if (s.t < STROKE_TIME) s.t += dt;
    if (this.wash && (this.wash.t += dt) >= FLOOD_TIME) this.wash = null;
    if (this.wax && (this.wax.t += dt) >= 4) this.wax = null;
    for (const f of this.floaters) if (f.t < 1.1) f.t += dt;
  }

  private drawWash(c: Ctx): void {
    const wash = this.wash;
    if (!wash) return;
    const { x, y, w, h, t, kind } = wash;
    const k = t / FLOOD_TIME;
    const still = calm();
    const grow = still ? 1 : Math.sin(Math.min(1, k * 2.2) * (Math.PI / 2));
    const fade = k < 0.55 ? 1 : (1 - k) / 0.45;
    if (kind === 'fire') {
      // Two skins of flame rising off the foot of the window.
      for (const [reach, color, alpha] of [
        [0.38, '#d9391f', 0.72],
        [0.22, '#ffb547', 0.84],
      ] as const) {
        c.globalAlpha = alpha * fade;
        c.fillStyle = color;
        c.beginPath();
        const n = 11;
        for (let i = 0; i < n; i++) {
          const cx = x + ((i + 0.5) * w) / n;
          const flicker = still ? 1 : 1 + 0.16 * Math.sin(t * 34 + i * 2.1);
          const tall = h * reach * (0.55 + (0.45 * ((i * 7) % 5)) / 4) * grow * flicker;
          const half = w / n / 1.35;
          const lean = (i % 2 ? 1 : -1) * half * (still ? 0.5 : 0.5 + 0.35 * Math.sin(t * 19 + i));
          const foot = y + h;
          c.moveTo(cx - half, foot);
          c.bezierCurveTo(cx - half * 1.3, foot - tall * 0.42, cx + lean * 0.2, foot - tall * 0.52, cx + lean, foot - tall);
          c.bezierCurveTo(cx + lean * 0.1, foot - tall * 0.6, cx + half * 1.5, foot - tall * 0.34, cx + half, foot);
        }
        c.fill();
      }
    } else if (kind === 'ink') {
      // Blots dropped on the page, each with its spatter.
      c.globalAlpha = 0.72 * fade;
      c.fillStyle = '#8e46d0';
      c.beginPath();
      for (let i = 0; i < 6; i++) {
        const cx = x + w * (0.14 + ((i * 0.37) % 0.74));
        const cy = y + h * (0.16 + ((i * 0.53) % 0.7));
        const r = w * (0.06 + (i % 3) * 0.018) * grow;
        // A ragged edge: a wet drop, not a bubble.
        const edge = (j: number) => r * (0.78 + ((j * 7 + i * 3) % 5) * 0.14);
        c.moveTo(cx + edge(0), cy);
        for (let j = 1; j <= 11; j++) {
          const a = (j / 11) * Math.PI * 2;
          const mid = a - Math.PI / 11;
          const out = edge(j % 11) * 1.28;
          c.quadraticCurveTo(cx + Math.cos(mid) * out, cy + Math.sin(mid) * out, cx + Math.cos(a) * edge(j % 11) * 0.82, cy + Math.sin(a) * edge(j % 11) * 0.82);
        }
        for (let j = 0; j < 5; j++) {
          const a = j * 1.26 + i;
          const far = r * (1.35 + (j % 2) * 0.35);
          const dot = r * (0.16 + (j % 3) * 0.05);
          c.moveTo(cx + Math.cos(a) * far + dot, cy + Math.sin(a) * far);
          c.arc(cx + Math.cos(a) * far, cy + Math.sin(a) * far, dot, 0, Math.PI * 2);
        }
      }
      c.strokeStyle = '#ecd2ff';
      c.lineWidth = 5;
      c.stroke();
      c.fill();
    } else {
      // Water or sap rings spreading from the middle.
      c.strokeStyle = kind === 'tide' ? '#8cc4ff' : '#a6e27c';
      for (let i = 0; i < 3; i++) {
        const u = still ? 0.35 + i * 0.25 : Math.max(0, k * 1.5 - i * 0.18);
        if (u <= 0 || u >= 1) continue;
        c.globalAlpha = (1 - u) * 0.95;
        c.lineWidth = 16 * (1 - u) + 4;
        c.beginPath();
        c.arc(x + w / 2, y + h / 2, u * w * 0.62, 0, Math.PI * 2);
        c.stroke();
      }
    }
    c.globalAlpha = 1;
  }

  private drawStrokes(c: Ctx): void {
    for (const s of this.strokes) {
      if (s.t >= STROKE_TIME) continue;
      const k = s.t / STROKE_TIME;
      const grow = calm() ? 1 : Math.min(1, k * 4);
      const x1 = s.x0 + (s.x1 - s.x0) * grow;
      const y1 = s.y0 + (s.y1 - s.y0) * grow;
      const len = Math.hypot(s.x1 - s.x0, s.y1 - s.y0) || 1;
      const nx = (-(s.y1 - s.y0) / len) * s.width;
      const ny = ((s.x1 - s.x0) / len) * s.width;
      const mx = (s.x0 + x1) / 2;
      const my = (s.y0 + y1) / 2;
      c.globalAlpha = k > 0.6 ? (1 - k) / 0.4 : 1;
      c.beginPath();
      c.moveTo(s.x0, s.y0);
      c.quadraticCurveTo(mx + nx, my + ny, x1, y1);
      c.quadraticCurveTo(mx - nx * 0.35, my - ny * 0.35, s.x0, s.y0);
      c.fillStyle = s.color;
      c.fill();
      c.strokeStyle = LEAD;
      c.lineWidth = 2;
      c.stroke();
    }
    c.globalAlpha = 1;
  }

  private drawSeal(c: Ctx): void {
    const wax = this.wax;
    if (!wax) return;
    // Pressed down from above, then it stays.
    const k = calm() ? 1 : Math.min(1, wax.t / 0.22);
    const r = wax.r * (1.8 - 0.8 * k * k);
    c.globalAlpha = k;
    c.beginPath();
    for (let i = 0; i <= 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const b = a - Math.PI / 14;
      const x = wax.x + Math.cos(a) * r;
      const y = wax.y + Math.sin(a) * r;
      if (i === 0) c.moveTo(x, y);
      else c.quadraticCurveTo(wax.x + Math.cos(b) * r * 1.22, wax.y + Math.sin(b) * r * 1.22, x, y);
    }
    c.fillStyle = '#9e1b12';
    c.fill();
    c.strokeStyle = LEAD;
    c.lineWidth = 3;
    c.stroke();
    c.beginPath();
    c.arc(wax.x, wax.y, r * 0.68, 0, Math.PI * 2);
    c.fillStyle = '#c4361f';
    c.fill();
    c.strokeStyle = GOLD_LIGHT;
    c.lineWidth = 3;
    c.stroke();
    // A four-petalled stamp.
    c.fillStyle = GOLD_LIGHT;
    c.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const px = wax.x + Math.cos(a) * r * 0.25;
      const py = wax.y + Math.sin(a) * r * 0.25;
      c.moveTo(px + r * 0.19, py);
      c.arc(px, py, r * 0.19, 0, Math.PI * 2);
    }
    c.fill();
    c.globalAlpha = 1;
  }

  draw(c: Ctx): void {
    this.drawWash(c);
    this.drawStrokes(c);
    this.drawSeal(c);
    this.particles.forEach((p, t) => {
      c.globalAlpha = Math.min(1, t * 2.2);
      c.fillStyle = p.color;
      if (p.kind === INKDROP) {
        c.beginPath();
        c.arc(p.x, p.y, p.size * (0.5 + t * 0.5), 0, Math.PI * 2);
        c.fill();
        return;
      }
      if (p.kind === FLAKE) {
        // Gold leaf turns over and glints; flashes off keeps it face up. One
        // call a flake, so a shower of it costs little.
        const face = getPlayerSettings().flashes ? Math.abs(Math.cos(p.rotation * 2)) : 1;
        c.fillRect(p.x - p.size / 2, p.y - (p.size / 2) * face, p.size, p.size * face);
        return;
      }
      c.save();
      c.translate(p.x, p.y);
      c.rotate(p.rotation);
      c.beginPath();
      c.moveTo(-p.size, p.size * 0.6);
      c.lineTo(p.size * 0.9, p.size * 0.4);
      c.lineTo(-p.size * 0.1, -p.size);
      c.closePath();
      c.fill();
      c.strokeStyle = LEAD;
      c.lineWidth = 1;
      c.stroke();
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
    for (const s of this.strokes) s.t = 9;
    this.wash = null;
    this.wax = null;
  }
}
