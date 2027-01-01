// Court effects: a broken tile pops, throws glass shards and a spray of
// glints; sparks off a rail or a steel brick, shock rings, fireworks and
// confetti for a cleared set, score popups, and the amber coin that flies up
// to the scorebug when a brick pays out.
//
// Everything is dt-driven and capped; nothing here reads the clock. What was
// added for looks rolls its own dice (`fx`), so the game's Math.random is
// drawn from exactly as often as it always was. `sy` is how much taller than
// its own units the court is drawn; positions are kept in court units.

import { coinGlyph, displayFont, monoFont } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { blend, rgba } from './color';

const MAX_PARTICLES = 260;
const GRAVITY = 900;

interface Shard {
  kind: 'shard';
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  life: number;
  max: number;
  color: string;
  /** Quad corners around the centre. */
  pts: number[];
}

interface Spark {
  kind: 'spark';
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  color: string;
}

interface Confetti {
  kind: 'confetti';
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  life: number;
  max: number;
  color: string;
  w: number;
}

interface Ring {
  kind: 'ring';
  x: number;
  y: number;
  r0: number;
  r1: number;
  life: number;
  max: number;
  color: string;
}

/** The broken tile's own outline, swelling and gone in a blink. */
interface Pop {
  kind: 'pop';
  x: number;
  y: number;
  w: number;
  h: number;
  life: number;
  max: number;
  color: string;
}

/** A point of light: a glint off broken glass, or a firework's ember. */
interface Mote {
  kind: 'mote';
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Fraction of gravity it feels. */
  fall: number;
  size: number;
  /** An ember glows; a glint is a hard point. */
  ember?: boolean;
  life: number;
  max: number;
  color: string;
}

type Particle = Shard | Spark | Confetti | Ring | Pop | Mote;

interface Later {
  t: number;
  run: () => void;
}

interface Popup {
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
  life: number;
  max: number;
}

interface FlyingCoin {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  t: number;
  dur: number;
}

export class ParticleSystem {
  private parts: Particle[] = [];
  private popups: Popup[] = [];
  /** Popup type is enlarged on a phone screen. */
  textScale = 1;
  /** As textScale, for the coin that flies to the readout. */
  coinScale = 1;
  private coins: FlyingCoin[] = [];
  /** Vertical stretch of the drawing (an upright phone). */
  sy = 1;
  /** Shards, glints and embers are this much larger on a small screen. */
  size = 1;
  private later: Later[] = [];
  private seed = 0x9e3779b9;
  private glows = new Map<string, HTMLCanvasElement | null>();

  /** A soft round light in `color`, painted once. */
  private glow(color: string): HTMLCanvasElement | null {
    let art = this.glows.get(color);
    if (art !== undefined) return art;
    art = null;
    const g =
      typeof document === 'undefined' ? null : document.createElement('canvas');
    const c = g?.getContext('2d');
    if (g && c) {
      g.width = g.height = 32;
      const fill = c.createRadialGradient(16, 16, 0, 16, 16, 16);
      fill.addColorStop(0, '#ffffff');
      fill.addColorStop(0.22, blend(color, '#ffffff', 0.5));
      fill.addColorStop(0.5, rgba(color, 0.45));
      fill.addColorStop(1, rgba(color, 0));
      c.fillStyle = fill;
      c.fillRect(0, 0, 32, 32);
      art = g;
    }
    this.glows.set(color, art);
    return art;
  }

  /** Dice for decoration only: never Math.random, which the rules roll. */
  private fx(): number {
    this.seed = (this.seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(this.seed ^ (this.seed >>> 15), 1 | this.seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  update(dt: number): void {
    for (let i = this.later.length - 1; i >= 0; i--) {
      const l = this.later[i];
      l.t -= dt;
      if (l.t > 0) continue;
      this.later.splice(i, 1);
      l.run();
    }
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.parts.splice(i, 1);
        continue;
      }
      if (p.kind === 'ring' || p.kind === 'pop') continue;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.kind === 'shard') {
        p.vy += GRAVITY * dt;
        p.rot += p.vrot * dt;
      } else if (p.kind === 'confetti') {
        p.vy += GRAVITY * 0.28 * dt;
        p.vx *= Math.exp(-1.6 * dt);
        p.rot += p.vrot * dt;
      } else if (p.kind === 'mote') {
        p.vy += GRAVITY * p.fall * dt;
        p.vx *= Math.exp(-2.6 * dt);
        p.vy *= Math.exp(-2.6 * dt);
      } else {
        p.vx *= Math.exp(-6 * dt);
        p.vy *= Math.exp(-6 * dt);
      }
    }
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.life -= dt;
      if (!getPlayerSettings().reducedMotion) p.y -= 38 * dt;
      if (p.life <= 0) this.popups.splice(i, 1);
    }
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const c = this.coins[i];
      c.t += dt;
      if (c.t >= c.dur) this.coins.splice(i, 1);
    }
  }

  private add(p: Particle): void {
    if (this.parts.length >= MAX_PARTICLES) this.parts.shift();
    this.parts.push(p);
  }

  /**
   * A tile goes: its outline pops, 4–6 glass quads in its colour are thrown
   * up and out, and a spray of glints flies from the middle.
   */
  shards(x: number, y: number, w: number, h: number, color: string): void {
    const pale = blend(color, '#ffffff', 0.6);
    this.add({ kind: 'pop', x, y, w, h, life: 0.14, max: 0.14, color: pale });
    const n = 4 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const s = (5 + Math.random() * 7) * this.size;
      const pts: number[] = [];
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * Math.PI * 2 + Math.random() * 0.9;
        const r = s * (0.55 + Math.random() * 0.5);
        pts.push(Math.cos(a) * r, Math.sin(a) * r * 0.7);
      }
      this.add({
        kind: 'shard',
        x: x + (Math.random() - 0.5) * w * 0.8,
        y: y + (Math.random() - 0.5) * h * 0.6,
        vx: (Math.random() - 0.5) * 260,
        vy: -120 - Math.random() * 180,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 14,
        life: 0.55 + Math.random() * 0.35,
        max: 0.9,
        color: i % 2 === 0 ? blend(color, '#ffffff', 0.25) : pale,
        pts,
      });
    }
    for (let i = 0; i < 6; i++) {
      const a = this.fx() * Math.PI * 2;
      const sp = 150 + this.fx() * 260;
      this.add({
        kind: 'mote',
        x: x + Math.cos(a) * w * 0.2,
        y: y + Math.sin(a) * h * 0.2,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp * 0.8 - 40,
        fall: 0.35,
        size: (2 + this.fx() * 1.6) * this.size,
        life: 0.22 + this.fx() * 0.22,
        max: 0.44,
        color: i % 3 === 0 ? '#ffffff' : pale,
      });
    }
  }

  /** A fan of light thrown up from a point: a capsule taken. */
  spray(x: number, y: number, color: string, count: number): void {
    const pale = blend(color, '#ffffff', 0.5);
    for (let i = 0; i < count; i++) {
      const a = -Math.PI / 2 + (this.fx() - 0.5) * 2.2;
      const sp = 160 + this.fx() * 220;
      this.add({
        kind: 'mote',
        x: x + (this.fx() - 0.5) * 30,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        fall: 0.3,
        size: (2.4 + this.fx() * 1.6) * this.size,
        life: 0.35 + this.fx() * 0.25,
        max: 0.6,
        color: i % 3 === 0 ? '#ffffff' : pale,
      });
    }
  }

  /** A firework: embers thrown out in a ball, and the ring that threw them. */
  firework(x: number, y: number, color: string): void {
    const pale = blend(color, '#ffffff', 0.5);
    this.ring(x, y, 4, 58 * this.size, pale, 0.32);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2 + this.fx() * 0.3;
      const sp = 170 + this.fx() * 210;
      this.add({
        kind: 'mote',
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        fall: 0.14,
        size: (2.6 + this.fx() * 1.6) * this.size,
        ember: true,
        life: 0.55 + this.fx() * 0.35,
        max: 0.9,
        color: i % 2 === 0 ? color : pale,
      });
    }
  }

  /** A cleared set: fireworks go up over the far end, one after another. */
  celebrate(
    colors: readonly string[],
    left: number,
    right: number,
    top: number,
    bottom: number
  ): void {
    for (let i = 0; i < 6; i++) {
      const x =
        left + ((i * 2 + 1) / 12 + (this.fx() - 0.5) * 0.1) * (right - left);
      const y = top + this.fx() * (bottom - top);
      const color = colors[Math.floor(this.fx() * colors.length)];
      // Left, right, and in toward the middle.
      const order = [0, 5, 2, 3, 1, 4].indexOf(i);
      this.later.push({
        t: 0.04 + order * 0.19,
        run: () => this.firework(x, y, color),
      });
    }
  }

  /** Short additive streaks, e.g. off a rail or a steel brick. */
  sparks(
    x: number,
    y: number,
    color: string,
    count: number,
    dirX = 0,
    dirY = 0
  ): void {
    for (let i = 0; i < count; i++) {
      const a = Math.atan2(dirY, dirX) + (Math.random() - 0.5) * 2.2;
      const sp = 140 + Math.random() * 200;
      const aim = dirX !== 0 || dirY !== 0;
      const ang = aim ? a : Math.random() * Math.PI * 2;
      this.add({
        kind: 'spark',
        x,
        y,
        vx: Math.cos(ang) * sp,
        vy: Math.sin(ang) * sp,
        life: 0.18 + Math.random() * 0.14,
        max: 0.32,
        color,
      });
    }
  }

  ring(
    x: number,
    y: number,
    r0: number,
    r1: number,
    color: string,
    life = 0.35
  ): void {
    this.add({ kind: 'ring', x, y, r0, r1, life, max: life, color });
  }

  confetti(
    colors: readonly string[],
    left: number,
    right: number,
    y: number
  ): void {
    for (let i = 0; i < 70; i++) {
      this.add({
        kind: 'confetti',
        x: left + Math.random() * (right - left),
        y: y + Math.random() * 30,
        vx: (Math.random() - 0.5) * 220,
        vy: -80 - Math.random() * 220,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 12,
        life: 1.4 + Math.random() * 0.6,
        max: 2,
        color: colors[i % colors.length],
        w: 5 + Math.random() * 5,
      });
    }
  }

  popup(x: number, y: number, text: string, color: string, size = 13): void {
    if (this.popups.length > 24) this.popups.shift();
    const scaled = size * this.textScale;
    this.popups.push({
      x,
      y,
      text,
      color,
      size: scaled,
      life: 0.8,
      max: 0.8,
    });
  }

  /** An amber coin arcing from a paying brick up to the scorebug. */
  coin(x: number, y: number, toX: number, toY: number): void {
    if (this.coins.length > 12) this.coins.shift();
    this.coins.push({ x0: x, y0: y, x1: toX, y1: toY, t: 0, dur: 0.55 });
  }

  clear(): void {
    this.parts = [];
    this.popups = [];
    this.coins = [];
    this.later = [];
  }

  count(): number {
    return this.parts.length;
  }

  render(ctx: CanvasRenderingContext2D): void {
    // Reduce motion: no shards, sparks, rings, fireworks or confetti.
    const { reducedMotion, flashes } = getPlayerSettings();
    if (reducedMotion) return;
    const sy = this.sy;
    ctx.save();
    for (const p of this.parts) {
      const k = Math.max(0, p.life / p.max);
      if (p.kind === 'shard') {
        ctx.globalAlpha = Math.min(1, k * 1.6);
        ctx.fillStyle = p.color;
        const c = Math.cos(p.rot);
        const s = Math.sin(p.rot);
        const y = p.y * sy;
        const q = p.pts;
        ctx.beginPath();
        ctx.moveTo(p.x + q[0] * c - q[1] * s, y + q[0] * s + q[1] * c);
        for (let i = 2; i < q.length; i += 2) {
          ctx.lineTo(
            p.x + q[i] * c - q[i + 1] * s,
            y + q[i] * s + q[i + 1] * c
          );
        }
        ctx.fill();
      } else if (p.kind === 'confetti') {
        ctx.globalAlpha = Math.min(1, k * 2);
        ctx.fillStyle = p.color;
        ctx.save();
        ctx.translate(p.x, p.y * sy);
        ctx.rotate(p.rot);
        // Flutter: the strip turns edge-on and back as it spins.
        ctx.fillRect(
          -p.w / 2,
          -2,
          p.w * Math.abs(Math.cos(p.rot * 1.7)) + 1,
          4
        );
        ctx.restore();
      }
    }
    ctx.globalCompositeOperation = 'lighter';
    for (const p of this.parts) {
      const k = Math.max(0, p.life / p.max);
      if (p.kind === 'spark') {
        ctx.globalAlpha = k;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y * sy);
        ctx.lineTo(p.x - p.vx * 0.03, (p.y - p.vy * 0.03) * sy);
        ctx.stroke();
      } else if (p.kind === 'mote') {
        ctx.globalAlpha = Math.min(1, k * 1.8);
        const d = p.size * (0.5 + 0.5 * k);
        const lamp = p.ember ? this.glow(p.color) : null;
        if (lamp) {
          ctx.drawImage(
            lamp,
            p.x - d * 2.6,
            p.y * sy - d * 2.6,
            d * 5.2,
            d * 5.2
          );
        } else {
          ctx.fillStyle = p.color;
          ctx.fillRect(p.x - d / 2, p.y * sy - d / 2, d, d);
        }
      } else if (p.kind === 'pop') {
        // The tile's own shape, lit and swelling a little as it goes.
        const t = 1 - k;
        const w = p.w * (1 + 0.16 * t);
        const h = p.h * sy * (1 + 0.3 * t);
        const x = p.x - w / 2;
        const y = p.y * sy - h / 2;
        if (flashes) {
          ctx.globalAlpha = 0.7 * k * k;
          ctx.fillStyle = p.color;
          ctx.fillRect(x, y, w, h);
        }
        ctx.globalAlpha = 0.85 * k;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2;
        ctx.strokeRect(x, y, w, h);
      } else if (p.kind === 'ring') {
        const t = 1 - k;
        ctx.globalAlpha = k * 0.9;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1 + 4 * k;
        ctx.beginPath();
        ctx.arc(
          p.x,
          p.y * sy,
          p.r0 + (p.r1 - p.r0) * (1 - (1 - t) * (1 - t)),
          0,
          Math.PI * 2
        );
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /** Popups and flying coins sit above everything on the court. */
  renderOverlay(ctx: CanvasRenderingContext2D): void {
    const sy = this.sy;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const p of this.popups) {
      const k = p.life / p.max;
      const rise = 1 - k;
      ctx.globalAlpha = Math.min(1, k * 2.2);
      const calm = getPlayerSettings().reducedMotion;
      const scale = rise < 0.15 && !calm ? 0.7 + rise * 2 : 1;
      ctx.font =
        p.size >= 16
          ? displayFont(Math.round(p.size * scale))
          : monoFont(Math.round(p.size * scale), 700);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.fillText(p.text, p.x + 1, p.y * sy + 1);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y * sy);
    }
    // The coin's flight to the readout is decoration.
    for (const c of getPlayerSettings().reducedMotion ? [] : this.coins) {
      const t = c.t / c.dur;
      const e = 1 - (1 - t) * (1 - t);
      // Eased in x; in y a bezier that runs under the scorebug and only
      // rises into it at the counter.
      const y0 = c.y0 * sy;
      const y1 = c.y1 * sy;
      const midY = y1 + 70;
      const x = c.x0 + (c.x1 - c.x0) * e;
      const y = (1 - e) * (1 - e) * y0 + 2 * (1 - e) * e * midY + e * e * y1;
      ctx.globalAlpha = t > 0.85 ? (1 - t) / 0.15 : 1;
      coinGlyph(ctx, x, y, (5 - t * 1.5) * this.coinScale);
    }
    ctx.restore();
  }
}
