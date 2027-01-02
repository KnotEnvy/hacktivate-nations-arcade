// Explosions, sparks, score pops, shake and flash. Driven by world events;
// nothing here feeds back into the rules.
import { screenFlash } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import {
  createRng,
  HitStop,
  ParticlePool,
  Shake,
} from '@/games/shared/fx/juice';
import { displayFont } from '@/games/shared/hud/canvasUi';
import { VIEW } from '../data/constants';
import type { GameEvent, PickupKind, PopupTone } from '../sim/types';
import { dab, disc, makeLayer, poly, stamp, turned, type Layer } from './layer';
import { PICKUP_COLOR } from './scene';

type Ctx = CanvasRenderingContext2D;

const SPARK = 0;
const SMOKE = 1;
const SHARD = 2;
const FIRE = 3;
const RING = 4;
const BOMBER = 5;
const BURST = 6;
/** Score pops are lettered this much larger on a tall canvas. */
const TALL_LETTERS = 1.35;
/** Fire and wreckage are this much fuller on a phone's tall sky. */
const TALL_BODY = 1.3;
/** Kills this close together in space and time share one score. */
const SAME_BURST = { x: 90, y: 60, seconds: 0.35 };
/** Field units between two lines of pops. */
const LINE = 25;

const TONES: Record<PopupTone, [string, number]> = {
  score: ['#f4f1e6', 20],
  combo: ['#ffc9a0', 21],
  elite: ['#e7ccff', 23],
  good: ['#a9f2d0', 22],
  bad: ['#ff9aa4', 22],
};

interface Popup {
  x: number;
  y: number;
  text: string;
  tone: PopupTone;
  t: number;
  /** A run of kills added into one figure. */
  sum?: number;
  /** A pickup's name, plated in its own colour. */
  plate?: string;
}

const sizeOf = (p: { tone: PopupTone; plate?: string }) =>
  p.plate ? 25 : TONES[p.tone][1];
/** Roughly how wide a pop is lettered, in field units. */
const widthOf = (text: string, size: number) => text.length * size * 0.66;

export class Effects {
  readonly shake = new Shake(12, 0.014);
  readonly hitStop = new HitStop();
  private readonly pool = new ParticlePool(520);
  private readonly popups: Popup[] = [];
  private readonly rng = createRng(5);
  private flash = 0;
  private flashRgb = '255, 255, 255';
  private pending: Array<{ at: number; x: number; y: number; r: number }> = [];
  private time = 0;
  private fire: Layer | null = null;
  private smoke: Layer | null = null;
  private shard: Layer | null = null;
  private burst: Layer | null = null;
  private taken: { kind: PickupKind; x: number; y: number } | null = null;

  paint(): void {
    this.fire = makeLayer(64, 64, ctx => {
      const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255, 252, 224, 1)');
      g.addColorStop(0.3, 'rgba(255, 184, 74, 0.95)');
      g.addColorStop(0.65, 'rgba(214, 66, 36, 0.6)');
      g.addColorStop(1, 'rgba(90, 20, 20, 0)');
      disc(ctx, 32, 32, 32, g);
    });
    this.shard = makeLayer(20, 20, ctx => {
      poly(ctx, [
        [0, 6],
        [20, 4],
        [12, 20],
      ]);
      ctx.fillStyle = '#c99274';
      ctx.fill();
      ctx.strokeStyle = '#ffd9a8';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
    // the instant of the blast: a jagged white star with an orange skirt
    this.burst = makeLayer(96, 96, ctx => {
      const rng = createRng(9);
      dab(ctx, 48, 48, 48, '255, 150, 60', 0.75);
      for (const [reach, color] of [
        [46, 'rgba(255, 190, 90, 0.9)'],
        [27, 'rgba(255, 253, 232, 1)'],
      ] as const) {
        poly(
          ctx,
          Array.from({ length: 22 }, (_, i): [number, number] => {
            const a = (i / 22) * Math.PI * 2;
            const r = reach * (i % 2 ? 0.34 + rng() * 0.12 : 0.6 + rng() * 0.4);
            return [48 + Math.cos(a) * r, 48 + Math.sin(a) * r];
          })
        );
        ctx.fillStyle = color;
        ctx.fill();
      }
    });
    this.smoke = makeLayer(64, 64, ctx => {
      const rng = createRng(3);
      for (let i = 0; i < 9; i++) {
        dab(
          ctx,
          20 + rng() * 24,
          20 + rng() * 24,
          10 + rng() * 12,
          '58, 46, 50',
          0.55
        );
      }
    });
  }

  clear(): void {
    this.pool.clear();
    this.popups.length = 0;
    this.pending.length = 0;
    this.flash = 0;
    this.taken = null;
    this.shake.reset();
    this.hitStop.reset();
  }

  private scatter(
    x: number,
    y: number,
    count: number,
    speed: number,
    kind: number,
    color: string,
    life: number,
    size: number
  ): void {
    for (let i = 0; i < count; i++) {
      const a = this.rng() * Math.PI * 2;
      const v = speed * (0.35 + this.rng() * 0.65);
      this.pool.spawn({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: life * (0.6 + this.rng() * 0.6),
        kind,
        color,
        size: size * (0.6 + this.rng() * 0.8),
        spin: (this.rng() - 0.5) * 12,
        drag: kind === SMOKE ? 1.5 : 2.4,
      });
    }
  }

  explode(x: number, y: number, r: number): void {
    this.pool.spawn({
      x,
      y,
      life: 0.22,
      kind: BURST,
      size: r * 4.2,
      rotation: this.rng() * Math.PI * 2,
    });
    this.pool.spawn({ x, y, life: 0.38, kind: FIRE, size: r * 2.8 });
    this.scatter(x, y, 4, r * 3, FIRE, '#fff', 0.44, r * 1.15);
    this.scatter(x, y, 3, r * 2, SMOKE, '#000', 0.9, r * 1.6);
    this.scatter(x, y, 9, 340, SPARK, '#ffd08a', 0.45, 2.8);
    this.scatter(x, y, 6, 180, SHARD, '#b9856a', 0.8, r * 0.28);
    this.pool.spawn({
      x,
      y,
      life: 0.3,
      kind: RING,
      size: r * 2.4,
      color: '#ffe2b8',
    });
  }

  /**
   * Pops never pile up: a run of kills in one place adds into one figure, and
   * anything else steps above whatever is already there.
   */
  popup(
    x: number,
    y: number,
    text: string,
    tone: PopupTone,
    plate?: string
  ): void {
    const score =
      !plate && (tone === 'score' || tone === 'combo') && /^\+\d+$/.test(text)
        ? Number(text)
        : undefined;
    if (score !== undefined) {
      const near = this.popups.find(
        p =>
          p.sum !== undefined &&
          p.t < SAME_BURST.seconds &&
          Math.abs(p.x - x) < SAME_BURST.x &&
          Math.abs(p.y - y) < SAME_BURST.y
      );
      if (near && near.sum !== undefined) {
        near.sum += score;
        near.text = `+${near.sum}`;
        if (tone === 'combo') near.tone = tone;
        near.t = 0;
        return;
      }
    }
    if (this.popups.length > 14) this.popups.shift();
    const size = sizeOf({ tone, plate });
    const half = widthOf(text, size) / 2 + 12;
    const at = Math.max(half, Math.min(VIEW.w - half, x));
    let line = Math.max(40, y);
    for (let pass = 0; pass < 8; pass++) {
      const under = this.popups.find(
        p =>
          Math.abs(p.y - line) < LINE &&
          Math.abs(p.x - at) < half + widthOf(p.text, sizeOf(p)) / 2
      );
      if (!under) break;
      line = under.y - LINE;
    }
    this.popups.push({ x: at, y: line, text, tone, t: 0, sum: score, plate });
  }

  private light(rgb: string, amount: number): void {
    this.flashRgb = rgb;
    this.flash = Math.max(this.flash, amount);
  }

  handle(event: GameEvent): void {
    switch (event.type) {
      case 'fire':
        break;
      case 'hit':
        this.scatter(
          event.x,
          event.y,
          3,
          220,
          SPARK,
          event.armoured ? '#a8ccff' : '#fff2c4',
          0.18,
          2
        );
        break;
      case 'kill':
        this.explode(event.x, event.y, event.r);
        this.shake.add(event.elite ? 0.35 : event.r > 25 ? 0.3 : 0.12);
        if (event.elite || event.r > 27) this.hitStop.trigger(0.05);
        break;
      case 'popup': {
        // the words that follow a pickup are its name
        const took = this.taken;
        const name =
          took && event.tone === 'good' && event.x === took.x
            ? PICKUP_COLOR[took.kind]
            : undefined;
        if (name) this.taken = null;
        // a name starts clear of the ship that took it
        const y = name ? event.y - 26 : event.y;
        this.popup(event.x, y, event.text, event.tone, name);
        break;
      }
      case 'hurt':
        this.scatter(event.x, event.y, 22, 300, SPARK, '#ff8f80', 0.5, 3);
        this.scatter(event.x, event.y, 3, 80, SMOKE, '#000', 0.8, 30);
        this.shake.add(0.7);
        this.hitStop.trigger(0.11);
        this.light('255, 60, 70', 0.34);
        break;
      case 'shielded':
        this.pool.spawn({
          x: event.x,
          y: event.y,
          life: 0.28,
          kind: RING,
          size: 66,
          color: '#a8ccff',
        });
        break;
      case 'wingLost':
        this.explode(event.x, event.y, 14);
        this.popup(event.x, event.y - 18, 'WINGMAN DOWN', 'bad');
        break;
      case 'pickup':
        this.taken = { kind: event.kind, x: event.x, y: event.y };
        this.scatter(
          event.x,
          event.y,
          12,
          190,
          SPARK,
          PICKUP_COLOR[event.kind],
          0.4,
          2.6
        );
        this.pool.spawn({
          x: event.x,
          y: event.y,
          life: 0.35,
          kind: RING,
          size: 54,
          color: PICKUP_COLOR[event.kind],
        });
        break;
      case 'bomb':
        this.light('255, 236, 204', 0.42);
        this.shake.add(1);
        this.hitStop.trigger(0.09);
        for (let i = 0; i < 2; i++) {
          this.pool.spawn({
            x: event.x,
            y: event.y,
            life: 0.55 + i * 0.2,
            kind: RING,
            size: 640,
            color: i ? '#ffd9a0' : '#ffffff',
          });
        }
        // the air strike: three of ours streak up the screen
        for (const [dx, lag] of [
          [0, 0],
          [-150, 60],
          [150, 60],
        ]) {
          this.pool.spawn({
            x: event.x + dx,
            y: VIEW.h + 30 + lag,
            vy: -1100,
            life: 0.75,
            kind: BOMBER,
            size: 1,
          });
        }
        break;
      case 'groupClear':
        this.popup(VIEW.w / 2, 262, 'SQUADRON DOWN', 'good');
        this.popup(VIEW.w / 2, 288, `+${event.bonus}`, 'score');
        break;
      case 'partDown':
        this.explode(event.x, event.y, 34);
        this.shake.add(0.55);
        this.hitStop.trigger(0.1);
        break;
      case 'bossPhase':
        this.explode(event.x, event.y, 40);
        this.shake.add(0.6);
        this.hitStop.trigger(0.12);
        this.light('255, 230, 200', 0.18);
        break;
      case 'bossDown':
        this.shake.add(1);
        this.hitStop.trigger(0.15);
        this.light('255, 245, 220', 0.45);
        // three shock rings and a shower of gold
        for (const [size, life] of [
          [180, 0.5],
          [340, 0.85],
          [520, 1.2],
        ]) {
          this.pool.spawn({
            x: event.x,
            y: event.y,
            life,
            kind: RING,
            size,
            color: '#ffe6a8',
          });
        }
        this.scatter(event.x, event.y, 46, 460, SPARK, '#ffd36a', 1.3, 3.4);
        for (let i = 0; i < 14; i++) {
          this.pending.push({
            at: this.time + i * 0.11,
            x: event.x + (this.rng() - 0.5) * 240,
            y: event.y + (this.rng() - 0.5) * 140,
            r: 18 + this.rng() * 30,
          });
        }
        break;
      case 'blast':
        this.explode(event.x, event.y, event.r);
        break;
      case 'death':
        this.shake.add(1);
        this.hitStop.trigger(0.15);
        this.light('255, 120, 90', 0.5);
        for (let i = 0; i < 9; i++) {
          this.pending.push({
            at: this.time + i * 0.13,
            x: event.x + (this.rng() - 0.5) * 60,
            y: event.y + (this.rng() - 0.5) * 60,
            r: 14 + this.rng() * 26,
          });
        }
        break;
      case 'strike':
        this.shake.add(0.22);
        break;
    }
  }

  update(dt: number): void {
    this.time += dt;
    this.shake.update(dt);
    this.pool.update(dt);
    this.flash = Math.max(0, this.flash - dt * 2.4);
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i];
      if (p.at > this.time) continue;
      this.explode(p.x, p.y, p.r);
      this.shake.add(0.3);
      this.pending.splice(i, 1);
    }
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.t += dt;
      // one speed for all of them, so lines that start apart stay apart
      p.y -= 34 * dt;
      if (p.t > (p.plate ? 1.4 : 1.1)) this.popups.splice(i, 1);
    }
  }

  /** `k` spreads positions down a tall sky; every piece keeps its shape. */
  draw(ctx: Ctx, k = 1): void {
    // Reduce motion keeps the fireball and the bombers, and drops the smoke,
    // sparks, shards and rings that fly off.
    const settings = getPlayerSettings();
    const still = settings.reducedMotion;
    const body = k > 1 ? TALL_BODY : 1;
    this.pool.forEach((p, t) => {
      if (still && p.kind !== FIRE && p.kind !== BOMBER) return;
      const y = p.y * k;
      if (p.kind === BURST) {
        // a flash by another name: gone when flashes are off
        if (!settings.flashes) return;
        const s = p.size * body * (1.2 - t * 0.5);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = Math.min(1, t * 1.3);
        stamp(ctx, turned(this.burst, p.rotation, 12), p.x, y, s, s);
        ctx.globalCompositeOperation = 'source-over';
      } else if (p.kind === SMOKE && this.smoke) {
        const s = p.size * body * (1.7 - t);
        ctx.globalAlpha = Math.min(1, t * 1.4);
        ctx.drawImage(this.smoke.canvas, p.x - s / 2, y - s / 2, s, s);
      } else if (p.kind === FIRE && this.fire) {
        const s = p.size * body * (1.35 - t * 0.55);
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = t;
        ctx.drawImage(this.fire.canvas, p.x - s / 2, y - s / 2, s, s);
        ctx.globalCompositeOperation = 'source-over';
      } else if (p.kind === SPARK) {
        ctx.globalAlpha = t;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size * t + 0.5;
        ctx.beginPath();
        ctx.moveTo(p.x, y);
        ctx.lineTo(p.x - p.vx * 0.035, y - p.vy * k * 0.035);
        ctx.stroke();
      } else if (p.kind === SHARD) {
        const s = p.size * body * 2.4;
        ctx.globalAlpha = Math.min(1, t * 2);
        stamp(ctx, turned(this.shard, p.rotation, 24), p.x, y, s, s);
      } else if (p.kind === RING) {
        ctx.globalAlpha = t;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1 + t * 5;
        ctx.beginPath();
        ctx.arc(p.x, y, (p.size * (1 - t * t) + 4) * body, 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === BOMBER) {
        ctx.globalAlpha = 0.95;
        ctx.fillStyle = 'rgba(255, 226, 190, 0.5)';
        ctx.fillRect(p.x - 3, y + 20, 6, 120);
        poly(ctx, [
          [p.x, y - 34],
          [p.x + 9, y - 6],
          [p.x + 36, y + 14],
          [p.x + 8, y + 14],
          [p.x, y + 24],
          [p.x - 8, y + 14],
          [p.x - 36, y + 14],
          [p.x - 9, y - 6],
        ]);
        ctx.fillStyle = '#0d1420';
        ctx.fill();
        ctx.strokeStyle = '#dff6ff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    });
    ctx.globalAlpha = 1;
  }

  drawPopups(ctx: Ctx, k = 1): void {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const p of this.popups) {
      const color = p.plate ?? TONES[p.tone][0];
      const base = sizeOf(p);
      const size = k > 1 ? base * TALL_LETTERS : base;
      const punch = p.t < 0.12 && !getPlayerSettings().reducedMotion;
      const pop = punch ? 1 + (0.12 - p.t) * 3 : 1;
      const y = p.y * k;
      ctx.globalAlpha = Math.min(1, ((p.plate ? 1.4 : 1.1) - p.t) * 2.5);
      ctx.font = displayFont(Math.round(size * pop), 800);
      if (p.plate) {
        const wide = widthOf(p.text, size) + 18;
        ctx.fillStyle = 'rgba(8, 8, 18, 0.84)';
        ctx.fillRect(p.x - wide / 2, y - size * 0.68, wide, size * 1.3);
        ctx.fillStyle = color;
        ctx.fillRect(p.x - wide / 2, y + size * 0.62, wide, 3);
      } else {
        ctx.fillStyle = 'rgba(8, 6, 14, 0.8)';
        ctx.fillText(p.text, p.x + 1.5, y + 1.5);
        ctx.fillStyle = color;
      }
      ctx.fillText(p.text, p.x, y);
    }
    ctx.globalAlpha = 1;
  }

  drawFlash(ctx: Ctx, height: number = VIEW.h): void {
    const alpha = screenFlash(this.flash);
    if (alpha <= 0.01) return;
    ctx.fillStyle = `rgba(${this.flashRgb}, ${alpha})`;
    ctx.fillRect(0, 0, VIEW.w, height);
  }
}
