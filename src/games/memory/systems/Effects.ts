// ===== src/games/memory/systems/Effects.ts =====
//
// The table's small celebrations: emerald rings off a matched pair, a few
// sparks, paper confetti for a streak, and score slips that rise and fade.
// All counts are capped; everything advances with dt in update and render
// only reads.

import {
  sansFont,
  displayFont,
  roundRectPath,
  withAlpha,
} from '@/games/shared/hud/canvasUi';
import { screenFlash } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { CONFETTI, P } from './palette';

interface Ring {
  x: number;
  y: number;
  r0: number;
  t: number;
  life: number;
  color: string;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  t: number;
  life: number;
  color: string;
}

interface Paper {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vr: number;
  t: number;
  life: number;
  color: string;
  w: number;
  h: number;
}

/** A thread of light drawn between the two cards of a found pair. */
interface Link {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  t: number;
}

/** Lamplight running across a card of a found pair. */
interface Shimmer {
  x: number;
  y: number;
  w: number;
  h: number;
  t: number;
}

const LINK_LIFE = 0.34;
const SHIMMER_LIFE = 0.62;
const MAX_SHIMMERS = 4;
/** Where the two glints stand on a card, as fractions of it. */
const GLINTS: ReadonlyArray<readonly [number, number, number]> = [
  [0.24, 0.2, 0.1],
  [0.78, 0.72, 0.42],
];
const FLARE_LIFE = 0.32;

interface Slip {
  x: number;
  y: number;
  text: string;
  tag: string;
  t: number;
  life: number;
}

const MAX_RINGS = 12;
const MAX_SPARKS = 120;
const MAX_PAPER = 90;
const MAX_SLIPS = 5;
const MAX_LINKS = 3;
const MOTES = 8;

export class Effects {
  private rings: Ring[] = [];
  private sparks: Spark[] = [];
  private paper: Paper[] = [];
  private slips: Slip[] = [];
  private links: Link[] = [];
  private shimmers: Shimmer[] = [];
  /** The lamp flaring over the table: strength left, 0..1. */
  private flareT = 0;
  private flareStrength = 0;
  /** Score slips are enlarged on a phone screen. */
  slipScale = 1;

  clear(): void {
    this.links = [];
    this.shimmers = [];
    this.flareT = 0;
    this.rings = [];
    this.sparks = [];
    this.paper = [];
    this.slips = [];
  }

  /** Live particle count, for the cap tests. */
  count(): number {
    return this.rings.length + this.sparks.length + this.paper.length;
  }

  ring(x: number, y: number, r0: number, color: string = P.good): void {
    this.rings.push({ x, y, r0, t: 0, life: 0.55, color });
    if (this.rings.length > MAX_RINGS) this.rings.shift();
  }

  sparksAt(x: number, y: number, n: number, color: string = P.good): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 70 + Math.random() * 120;
      this.sparks.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s - 30,
        t: 0,
        life: 0.45 + Math.random() * 0.3,
        color,
      });
    }
    if (this.sparks.length > MAX_SPARKS) {
      this.sparks.splice(0, this.sparks.length - MAX_SPARKS);
    }
  }

  /** Join a found pair with a thread of light that draws in to its middle. */
  link(ax: number, ay: number, bx: number, by: number): void {
    this.links.push({ ax, ay, bx, by, t: 0 });
    if (this.links.length > MAX_LINKS) this.links.shift();
  }

  /** A card of a found pair catches the lamp: a sheen, a rim, two glints. */
  shimmer(x: number, y: number, w: number, h: number): void {
    this.shimmers.push({ x, y, w, h, t: 0 });
    if (this.shimmers.length > MAX_SHIMMERS) this.shimmers.shift();
  }

  /** The lamp flares, `strength` 0..1: a streak, or a table cleared. */
  flare(strength: number): void {
    this.flareT = FLARE_LIFE;
    this.flareStrength = Math.max(0, Math.min(1, strength));
  }

  confetti(x: number, y: number, n: number): void {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
      const s = 180 + Math.random() * 200;
      this.paper.push({
        x,
        y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        rot: Math.random() * Math.PI,
        vr: (Math.random() - 0.5) * 14,
        t: 0,
        life: 0.9 + Math.random() * 0.5,
        color: CONFETTI[i % CONFETTI.length],
        w: 4 + Math.random() * 4,
        h: 2 + Math.random() * 3,
      });
    }
    if (this.paper.length > MAX_PAPER) {
      this.paper.splice(0, this.paper.length - MAX_PAPER);
    }
  }

  slip(x: number, y: number, text: string, tag = ''): void {
    this.slips.push({ x, y, text, tag, t: 0, life: 1.1 });
    if (this.slips.length > MAX_SLIPS) this.slips.shift();
  }

  /** Keep slips still in the air above `limit`, clear of a card laid there. */
  liftSlips(limit: number): void {
    for (const s of this.slips) s.y = Math.min(s.y, limit);
  }

  update(dt: number): void {
    for (const l of this.links) l.t += dt;
    this.links = this.links.filter(l => l.t < LINK_LIFE);
    if (this.shimmers.length > 0) {
      for (const s of this.shimmers) s.t += dt;
      this.shimmers = this.shimmers.filter(s => s.t < SHIMMER_LIFE);
    }
    this.flareT = Math.max(0, this.flareT - dt);
    for (const r of this.rings) r.t += dt;
    this.rings = this.rings.filter(r => r.t < r.life);

    for (const s of this.sparks) {
      s.t += dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 1 - 2.5 * dt;
      s.vy += 260 * dt;
    }
    this.sparks = this.sparks.filter(s => s.t < s.life);

    for (const p of this.paper) {
      p.t += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 1.8 * dt;
      p.vy += 420 * dt;
      p.vy *= 1 - 1.2 * dt;
      p.rot += p.vr * dt;
    }
    this.paper = this.paper.filter(p => p.t < p.life);

    for (const s of this.slips) s.t += dt;
    this.slips = this.slips.filter(s => s.t < s.life);
  }

  /**
   * Dust adrift in the lamplight: a dozen motes that only decorate. They have
   * no state: each is a pure function of `time`, so nothing is kept or capped.
   */
  motes(
    ctx: CanvasRenderingContext2D,
    clip: { x: number; y: number; w: number; h: number },
    time: number
  ): void {
    const { reducedMotion, highContrast } = getPlayerSettings();
    if (reducedMotion || highContrast) return;
    ctx.fillStyle = P.lamp;
    for (let i = 0; i < MOTES; i++) {
      const a = i * 2.399;
      const drift = time * (5 + (i % 4) * 2.5);
      const x = clip.x + ((((i * 97.3 + drift) % clip.w) + clip.w) % clip.w);
      const y =
        clip.y +
        ((((i * 61.7 - drift * 0.6 + Math.sin(time * 0.7 + a) * 14) % clip.h) +
          clip.h) %
          clip.h);
      ctx.globalAlpha = 0.1 + 0.1 * Math.sin(time * 1.3 + a);
      const size = i % 3 === 0 ? 2 : 1.5;
      ctx.fillRect(x, y, size, size);
    }
    ctx.globalAlpha = 1;
  }

  /** Draw everything, clipped to `clip` so nothing lands on the rails. */
  render(
    ctx: CanvasRenderingContext2D,
    clip?: { x: number; y: number; w: number; h: number }
  ): void {
    ctx.save();
    if (clip) {
      ctx.beginPath();
      ctx.rect(clip.x, clip.y, clip.w, clip.h);
      ctx.clip();
    }
    const calm = getPlayerSettings().reducedMotion;
    // The lamp's flare: warm light over the felt, never with flashes off.
    const flare = screenFlash(
      (this.flareT / FLARE_LIFE) * 0.16 * this.flareStrength
    );
    if (flare > 0 && clip) {
      ctx.fillStyle = withAlpha(P.lamp, flare);
      ctx.fillRect(clip.x, clip.y, clip.w, clip.h);
    }
    for (const s of this.shimmers) this.renderShimmer(ctx, s, calm);
    for (const l of this.links) {
      const k = l.t / LINK_LIFE;
      // Both ends draw in toward the middle as it fades.
      const pull = calm ? 0 : k * k * 0.5;
      const ax = l.ax + (l.bx - l.ax) * pull;
      const ay = l.ay + (l.by - l.ay) * pull;
      const bx = l.bx + (l.ax - l.bx) * pull;
      const by = l.by + (l.ay - l.by) * pull;
      ctx.lineCap = 'round';
      ctx.strokeStyle = withAlpha(P.good, 0.28 * (1 - k));
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      ctx.strokeStyle = withAlpha(P.ivory, 0.9 * (1 - k));
      ctx.lineWidth = 2.5;
      ctx.stroke();
    }
    for (const r of this.rings) {
      const k = r.t / r.life;
      ctx.strokeStyle = withAlpha(r.color, 0.85 * (1 - k));
      ctx.lineWidth = 3 * (1 - k) + 1;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r0 * (calm ? 1.15 : 1 + k * 0.9), 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const s of calm ? [] : this.sparks) {
      const k = 1 - s.t / s.life;
      ctx.fillStyle = withAlpha(s.color, k);
      ctx.fillRect(s.x - 2, s.y - 2, 4, 4);
    }
    for (const p of calm ? [] : this.paper) {
      const k = 1 - p.t / p.life;
      ctx.save();
      ctx.globalAlpha = Math.min(1, k * 2);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.scale(1, Math.cos(p.rot * 1.7));
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    }
    for (const s of this.slips) this.renderSlip(ctx, s);
    ctx.restore();
  }

  /**
   * The prize on a found pair: a warm rim round the card, a band of lamplight
   * that runs across it once, and two glints. Reduce motion keeps the rim
   * and drops the run of light; with flashes off the band is not drawn.
   */
  private renderShimmer(
    ctx: CanvasRenderingContext2D,
    s: Shimmer,
    calm: boolean
  ): void {
    const k = s.t / SHIMMER_LIFE;
    const r = Math.max(4, s.w * 0.08);
    const fade = 1 - k;
    ctx.strokeStyle = withAlpha(P.glint, 0.95 * fade);
    ctx.lineWidth = Math.max(2.5, s.w * 0.03);
    roundRectPath(ctx, s.x + 1, s.y + 1, s.w - 2, s.h - 2, r);
    ctx.stroke();
    const band = calm ? 0 : screenFlash(0.62 * Math.sin(Math.PI * k));
    if (band > 0) {
      // A slanted band, wider than it is bright, crossing left to right.
      const at = s.x + (-0.35 + 1.7 * k) * s.w;
      const half = s.w * 0.3;
      const g = ctx.createLinearGradient(
        at - half,
        s.y,
        at + half,
        s.y + s.h * 0.35
      );
      g.addColorStop(0, withAlpha(P.glint, 0));
      g.addColorStop(0.5, withAlpha(P.glint, band));
      g.addColorStop(1, withAlpha(P.glint, 0));
      ctx.save();
      roundRectPath(ctx, s.x, s.y, s.w, s.h, r);
      ctx.clip();
      ctx.fillStyle = g;
      ctx.fillRect(s.x, s.y, s.w, s.h);
      ctx.restore();
    }
    if (calm) return;
    // Two four-point glints, one after the other.
    for (const [gx, gy, at] of GLINTS) {
      const q = (k - at) / 0.3;
      if (q <= 0 || q >= 1) continue;
      const size = Math.sin(Math.PI * q) * s.w * 0.13;
      const cx = s.x + gx * s.w;
      const cy = s.y + gy * s.h;
      ctx.fillStyle = withAlpha('#ffffff', 0.95);
      ctx.fillRect(cx - size, cy - 1, size * 2, 2);
      ctx.fillRect(cx - 1, cy - size, 2, size * 2);
    }
  }

  /** A score slip: an ivory ticket with the points, the streak in rose. */
  private renderSlip(ctx: CanvasRenderingContext2D, s: Slip): void {
    const k = s.t / s.life;
    const rise = getPlayerSettings().reducedMotion
      ? 1
      : 1 - Math.pow(1 - Math.min(1, k * 2.2), 3);
    const alpha = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
    ctx.save();
    ctx.translate(s.x, s.y - rise * 26);
    ctx.scale(this.slipScale, this.slipScale);
    const y = 0;
    ctx.globalAlpha = alpha;
    ctx.textBaseline = 'middle';
    ctx.font = displayFont(15);
    const tw = ctx.measureText(s.text).width;
    ctx.font = sansFont(10, 700);
    const gw = s.tag ? ctx.measureText(s.tag).width + 12 : 0;
    const w = tw + gw + 20;
    const x = -w / 2;
    ctx.fillStyle = 'rgba(18, 9, 15, 0.88)';
    ctx.beginPath();
    ctx.moveTo(x + 6, y - 13);
    ctx.lineTo(x + w - 6, y - 13);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w - 6, y + 13);
    ctx.lineTo(x + 6, y + 13);
    ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = withAlpha(P.ivory, 0.28);
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.fillStyle = P.ivory;
    ctx.font = displayFont(15);
    ctx.fillText(s.text, x + 10, y + 1);
    if (s.tag) {
      ctx.fillStyle = P.rose;
      ctx.font = sansFont(10, 700);
      ctx.fillText(s.tag, x + 10 + tw + 10, y + 1);
    }
    ctx.restore();
  }
}
