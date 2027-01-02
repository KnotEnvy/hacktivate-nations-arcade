// Vector shatter, sparks, shock rings and score pops. Driven by world events.
import { screenFlash } from '@/games/shared/fx/comfort';
import {
  HitStop,
  ParticlePool,
  Shake,
  createRng,
} from '@/games/shared/fx/juice';
import { getPlayerSettings } from '@/lib/playerSettings';
import { POWERS, VIEW } from '../data/constants';
import type { GameEvent, Tone } from '../sim/types';
import type { Beam, Ctx, Point } from './beam';
import { layoutFor, toScreen, type Layout } from './layout';
import { INK } from './palette';
import { EMBER, SHIP_LINES } from './scene';
import { textWidth } from './vectorFont';

const SEGMENT = 0;
const SPARK = 1;
const RING = 2;
const LINK = 3;
const DUST = 4;
/** Notices are lettered this much larger on a tall canvas. */
const TALL_LETTERS = 1.4;

/** Strokes drawn together. */
interface Run {
  color: string;
  width: number;
  alpha: number;
  ends: Array<[number, number, number, number]>;
}

interface Popup {
  /** The field point it belongs to, and how far up the screen from it. */
  x: number;
  y: number;
  lift: number;
  /** A notice for the whole field: it sits under the top of it instead. */
  banner: boolean;
  text: string;
  color: string;
  size: number;
  t: number;
  /** Seconds it stays up. */
  life: number;
  /** Extra canvas units it was lifted to clear the pops already there. */
  clear?: number;
}

const TONES: Record<Tone, [string, number]> = {
  score: [INK.text, 20],
  good: [INK.text, 24],
  bad: [INK.foe, 22],
  power: [INK.power, 20],
};

export class Effects {
  private readonly pool = new ParticlePool(420);
  private readonly popups: Popup[] = [];
  private readonly rng = createRng(31);
  readonly shake = new Shake(10, 0.012);
  readonly hitStop = new HitStop();
  private flash = 0;
  private flashRgb = '150, 255, 200';

  clear(): void {
    this.pool.clear();
    this.popups.length = 0;
    this.shake.reset();
    this.hitStop.reset();
    this.flash = 0;
  }

  popup(
    x: number,
    y: number,
    text: string,
    tone: Tone,
    lift = 0,
    banner = false,
    size = TONES[tone][1],
    life = 0.9
  ): void {
    const color = TONES[tone][0];
    if (this.popups.length > 24) this.popups.shift();
    this.popups.push({ x, y, lift, banner, text, color, size, t: 0, life });
  }

  /** Dust that hangs where something broke up. */
  private dust(
    x: number,
    y: number,
    count: number,
    reach: number,
    color: string
  ): void {
    for (let i = 0; i < count; i++) {
      const a = this.rng() * Math.PI * 2;
      const v = reach * (0.2 + this.rng());
      this.pool.spawn({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0.5 + this.rng() * 0.8,
        drag: 2.6,
        size: 1.2 + this.rng() * 1.6,
        color,
        kind: DUST,
      });
    }
  }

  /** An outline flying apart edge by edge. */
  private shatter(
    x: number,
    y: number,
    points: readonly Point[],
    color: string,
    force: number
  ): void {
    for (let i = 0; i < points.length; i++) {
      const [ax, ay] = points[i];
      const [bx, by] = points[(i + 1) % points.length];
      const mx = (ax + bx) / 2;
      const my = (ay + by) / 2;
      const out = Math.hypot(mx, my) || 1;
      const speed = force * (0.6 + this.rng() * 0.8);
      this.pool.spawn({
        x: x + mx,
        y: y + my,
        vx: (mx / out) * speed,
        vy: (my / out) * speed,
        rotation: Math.atan2(by - ay, bx - ax),
        spin: (this.rng() - 0.5) * 9,
        size: Math.hypot(bx - ax, by - ay),
        life: 0.45 + this.rng() * 0.5,
        drag: 1.4,
        color,
        kind: SEGMENT,
      });
    }
  }

  private sparks(
    x: number,
    y: number,
    count: number,
    speed: number,
    color: string
  ): void {
    for (let i = 0; i < count; i++) {
      const a = this.rng() * Math.PI * 2;
      const v = speed * (0.3 + this.rng());
      this.pool.spawn({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0.25 + this.rng() * 0.35,
        drag: 3,
        size: 2,
        color,
        kind: SPARK,
      });
    }
  }

  private shock(x: number, y: number, size: number, color: string, life = 0.4) {
    this.pool.spawn({ x, y, size, color, life, kind: RING });
  }

  private rough(n: number, r: number): Point[] {
    return Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      const k = r * (0.7 + this.rng() * 0.4);
      return [Math.cos(a) * k, Math.sin(a) * k];
    });
  }

  private light(rgb: string, amount: number): void {
    this.flashRgb = rgb;
    this.flash = Math.max(this.flash, amount);
  }

  handle(event: GameEvent): void {
    switch (event.type) {
      case 'hit':
        this.sparks(event.x, event.y, 7, 230, EMBER);
        this.sparks(event.x, event.y, 4, 120, INK.rock);
        break;
      case 'rock': {
        const color = event.crystal ? INK.crystal : INK.rock;
        const large = event.size === 'large';
        this.shatter(event.x, event.y, this.rough(8, event.r), color, 70);
        this.sparks(event.x, event.y, large ? 16 : 8, 190, color);
        // the break itself is hot
        this.sparks(event.x, event.y, large ? 10 : 4, 310, EMBER);
        this.dust(event.x, event.y, large ? 22 : 10, event.r * 3, color);
        if (event.size !== 'small') {
          this.shatter(
            event.x,
            event.y,
            this.rough(5, event.r * 0.5),
            color,
            130
          );
          this.shock(event.x, event.y, event.r * 1.9, color, 0.3);
        }
        this.shake.add(large ? 0.3 : 0.1);
        if (large) this.hitStop.trigger(0.05);
        break;
      }
      case 'monolith':
        this.shatter(event.x, event.y, this.rough(20, 90), INK.rock, 120);
        this.shatter(event.x, event.y, this.rough(12, 50), INK.text, 200);
        this.shock(event.x, event.y, 220, INK.rock, 0.7);
        this.shake.add(1);
        this.hitStop.trigger(0.14);
        this.light('150, 255, 200', 0.28);
        break;
      case 'saucer':
        this.shatter(event.x, event.y, this.rough(10, 18), INK.saucer, 130);
        this.sparks(event.x, event.y, 18, 240, INK.saucer);
        this.shock(event.x, event.y, 60, INK.saucer);
        this.shake.add(0.45);
        this.hitStop.trigger(0.08);
        break;
      case 'nodeDown':
        this.shatter(event.x, event.y, this.rough(6, 15), INK.crystal, 120);
        this.shake.add(0.4);
        this.hitStop.trigger(0.08);
        break;
      case 'mothershipDown':
        for (const r of [60, 40, 22]) {
          this.shatter(event.x, event.y, this.rough(14, r), INK.saucer, r * 3);
        }
        this.shock(event.x, event.y, 320, INK.text, 0.9);
        this.shake.add(1);
        this.hitStop.trigger(0.15);
        this.light('255, 150, 230', 0.35);
        break;
      case 'blast':
        this.shock(event.x, event.y, event.r, INK.mine, 0.35);
        this.sparks(event.x, event.y, 20, 260, INK.mine);
        this.shake.add(0.4);
        break;
      case 'chain':
        this.pool.spawn({
          x: event.x,
          y: event.y,
          vx: 0,
          vy: 0,
          // the far end travels in the two spare fields
          rotation: event.to.x,
          gravity: 0,
          spin: 0,
          size: event.to.y,
          life: 0.14,
          color: INK.crystal,
          kind: LINK,
        });
        break;
      case 'warp':
        this.shock(event.from.x, event.from.y, 46, INK.ship, 0.25);
        this.shock(event.to.x, event.to.y, 46, INK.ship, 0.4);
        this.sparks(event.to.x, event.to.y, 14, 160, INK.ship);
        break;
      case 'deflect':
        this.shock(event.x, event.y, 70, INK.crystal);
        this.popup(event.x, event.y, 'DEFLECTED: CHAIN LOST', 'power', 30);
        this.shake.add(0.4);
        this.hitStop.trigger(0.08);
        break;
      case 'death':
        this.shatter(event.x, event.y, SHIP_LINES, INK.ship, 80);
        this.sparks(event.x, event.y, 30, 220, INK.ship);
        this.popup(event.x, event.y, `LOST TO ${event.cause}`, 'bad', 34);
        this.shake.add(1);
        this.hitStop.trigger(0.14);
        this.light('255, 90, 110', 0.14);
        break;
      case 'respawn':
        this.shock(event.x, event.y, 70, INK.ship, 0.5);
        break;
      case 'collect':
        this.sparks(event.x, event.y, 12, 140, INK.power);
        this.shock(event.x, event.y, 46, INK.power, 0.35);
        this.popup(
          event.x,
          event.y,
          POWERS[event.kind].label,
          'power',
          34,
          false,
          24,
          1.4
        );
        break;
      case 'camper':
        this.popup(event.x, event.y, 'THEY FOUND YOU', 'bad', 44);
        break;
      case 'stolen':
        this.popup(event.x, event.y, 'STOLEN!', 'bad', 24);
        break;
      case 'bomb':
        this.shock(event.x, event.y, 620, INK.text, 0.6);
        this.shock(event.x, event.y, 420, INK.power, 0.5);
        this.shake.add(1);
        this.hitStop.trigger(0.1);
        this.light('200, 255, 230', 0.35);
        break;
      case 'extraShip':
        // a collected one has just said so where it was taken
        if (this.popups.some(p => p.t === 0 && p.text === 'EXTRA SHIP')) break;
        this.popup(VIEW.w / 2, 140, 'EXTRA SHIP', 'power', 0, true);
        break;
      case 'popup':
        this.popup(event.x, event.y, event.text, event.tone);
        break;
    }
  }

  update(dt: number): void {
    this.shake.update(dt);
    this.pool.update(dt);
    this.flash = Math.max(0, this.flash - dt * 2);
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      p.t += dt;
      p.lift += 26 * dt;
      if (p.t > p.life) this.popups.splice(i, 1);
    }
  }

  draw(beam: Beam): void {
    // Reduce motion keeps the chain arc, which says what hit what, and drops
    // the flying debris, sparks and rings.
    const still = getPlayerSettings().reducedMotion;
    // Flying strokes of one colour and strength share a path, so a burst of
    // them costs little more than one.
    const runs = new Map<string, Run>();
    const streak = (
      color: string,
      width: number,
      alpha: number,
      ...ends: [number, number, number, number]
    ) => {
      const step = Math.ceil(alpha * 3) / 3;
      const key = `${color}:${width}:${step}`;
      let run = runs.get(key);
      if (!run) runs.set(key, (run = { color, width, alpha: step, ends: [] }));
      run.ends.push(ends);
    };
    this.pool.forEach((p, t) => {
      if (still && p.kind !== LINK) return;
      const alpha = Math.min(1, t * 1.8);
      if (p.kind === DUST) {
        const ctx = beam.ctx;
        ctx.globalAlpha = alpha * 0.85;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x, p.y, p.size, p.size);
        ctx.globalAlpha = 1;
      } else if (p.kind === SEGMENT) {
        const dx = (Math.cos(p.rotation) * p.size) / 2;
        const dy = (Math.sin(p.rotation) * p.size) / 2;
        streak(p.color, 1.6, alpha, p.x - dx, p.y - dy, p.x + dx, p.y + dy);
      } else if (p.kind === SPARK) {
        const tx = p.x - p.vx * 0.025;
        const ty = p.y - p.vy * 0.025;
        streak(p.color, 1.4, alpha, p.x, p.y, tx, ty);
      } else if (p.kind === RING) {
        beam.circle(p.x, p.y, p.size * (1 - t * t) + 4, p.color, 2, t);
      } else if (p.kind === LINK) {
        const tx = p.rotation;
        const ty = p.size;
        beam.line(
          [
            [p.x, p.y],
            [(p.x + tx) / 2 + 9, (p.y + ty) / 2 - 9],
            [tx, ty],
          ],
          p.color,
          false,
          1.6,
          t
        );
      }
    });
    const ctx = beam.ctx;
    for (const run of runs.values()) {
      ctx.beginPath();
      for (const [ax, ay, bx, by] of run.ends) {
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
      }
      beam.ink(run.color, run.width, run.alpha);
    }
  }

  /** In canvas units: words stay level however the field is drawn. */
  drawPopups(beam: Beam, layout: Layout = layoutFor(VIEW.h)): void {
    const placed: Array<{ x: number; y: number; half: number; size: number }> =
      [];
    for (const p of this.popups) {
      const pop = p.t < 0.1 ? 1 + (0.1 - p.t) * 3 : 1;
      const base = p.size * (layout.tall ? TALL_LETTERS : 1);
      const at = p.banner
        ? { x: layout.w / 2, y: layout.field.y + p.y - p.lift }
        : toScreen(layout, p.x, p.y);
      // room for the pop, when the text is at its largest
      const half = (textWidth(p.text, base) * 1.3) / 2 + 10;
      const x = Math.max(half, Math.min(layout.w - half, at.x));
      const low = p.banner ? at.y : at.y - p.lift;
      // settled once, on its first frame: pops rise together and stay apart
      if (p.clear === undefined) {
        let y = low;
        for (let pass = 0; pass < 6; pass++) {
          const under = placed.find(
            q =>
              Math.abs(q.y - y) < (q.size + base) / 2 + 4 &&
              Math.abs(q.x - x) < q.half + half
          );
          if (!under) break;
          y = under.y - (under.size + base) / 2 - 16;
        }
        p.clear = low - y;
      }
      const y = low - p.clear;
      placed.push({ x, y, half, size: base });
      beam.text(
        p.text,
        x,
        y,
        base * pop,
        p.color,
        'center',
        Math.min(1, (p.life - p.t) * 3)
      );
    }
  }

  drawFlash(ctx: Ctx, layout: Layout = layoutFor(VIEW.h)): void {
    const alpha = screenFlash(this.flash);
    if (alpha <= 0.01) return;
    ctx.fillStyle = `rgba(${this.flashRgb}, ${alpha})`;
    ctx.fillRect(0, 0, layout.w, layout.h);
  }
}
