// Feedback for what just happened: dirt, drops, leaves, coins, numbers and the
// line of news. Every effect has a sound beside it.

import { ParticlePool, Shake, createRng } from '@/games/shared/fx/juice';
import { getPlayerSettings } from '@/lib/playerSettings';
import type { SfxName } from '../audio/sfx';
import { ANIMALS } from '../content/farm';
import { GOODS, type GoodId } from '../content/goods';
import { GOALS } from '../content/town';
import { dab, place, type Ctx } from '../render/brush';
import { coinIcon, goodIcon } from '../render/icons';
import { card, text, textWidth } from '../render/kit';
import { SPOTS, tileRect, type Rect } from '../render/layout';
import { PEST_NEWS, type Farm, type FarmEvent, type Tone } from '../sim/types';

interface Float {
  x: number;
  y: number;
  value: string;
  good: GoodId | null;
  color: string;
  life: number;
}

interface Coin {
  x: number;
  y: number;
  t: number;
  delay: number;
}

const PURSE = { x: 506, y: 31 };
const FLOATS = 24;
const COINS = 18;

const centre = (r: Rect): [number, number] => [r.x + r.w / 2, r.y + r.h / 2];

const animalSpot = {
  chicken: SPOTS.coop,
  cow: SPOTS.pasture,
  sheep: SPOTS.pasture,
  hive: SPOTS.hives,
} as const;

const animalCall = {
  chicken: 'egg',
  cow: 'moo',
  sheep: 'baa',
  hive: 'buzz',
} as const;

export class Fx {
  /** Seconds of squash left for each bed. */
  readonly pop = new Float32Array(40);
  readonly shake = new Shake(7, 0.006);
  wag = 0;
  flash = 0;
  private readonly particles = new ParticlePool(360);
  private readonly floats: Float[] = [];
  private readonly coins: Coin[] = [];
  private queue: Array<{ text: string; tone: Tone }> = [];
  private toastLeft = 0;
  private coinClock = 0;
  private rng = createRng(11);

  constructor(private readonly sfx: (name: SfxName, rate?: number) => void) {}

  reset(): void {
    this.particles.clear();
    this.floats.length = 0;
    this.coins.length = 0;
    this.queue.length = 0;
    this.toastLeft = 0;
    this.pop.fill(0);
    this.shake.reset();
    this.wag = 0;
    this.flash = 0;
  }

  /** Words and coins belong to the screen they rose from. */
  leaveScreen(): void {
    this.floats.length = 0;
    this.coins.length = 0;
  }

  say(value: string, tone: Tone): void {
    if (this.queue.some(q => q.text === value)) return;
    this.queue.push({ text: value, tone });
    // Old news gives way rather than queueing for ages.
    if (this.queue.length > 4) this.queue.splice(1, this.queue.length - 4);
    if (this.queue.length === 1) this.toastLeft = 2.4;
  }

  /** Drop news that has stopped being true. */
  retract(value: string): void {
    const i = this.queue.findIndex(q => q.text === value);
    if (i < 0) return;
    this.queue.splice(i, 1);
    if (i === 0) this.toastLeft = 2.4;
  }

  get toast(): { text: string; tone: Tone } | null {
    return this.queue[0] ?? null;
  }

  private float(x: number, y: number, value: string, good: GoodId | null, color = '#fffaf0'): void {
    if (this.floats.length >= FLOATS) this.floats.shift();
    this.floats.push({ x, y, value, good, color, life: 1.15 });
  }

  private burst(
    x: number,
    y: number,
    color: string,
    count: number,
    kind: number,
    speed = 90
  ): void {
    for (let i = 0; i < count; i++) {
      const a = -Math.PI * (0.1 + this.rng() * 0.8);
      const v = speed * (0.35 + this.rng() * 0.9);
      this.particles.spawn({
        x: x + (this.rng() - 0.5) * 30,
        y: y + (this.rng() - 0.5) * 12,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        gravity: kind === 2 ? 0 : 300,
        drag: kind === 2 ? 2 : 0,
        life: 0.4 + this.rng() * 0.45,
        size: 3 + this.rng() * 4,
        spin: (this.rng() - 0.5) * 10,
        color,
        kind,
      });
    }
  }

  private pay(x: number, y: number, money: number): void {
    this.float(x, y, `+$${money}`, null, '#ffe28a');
    const n = Math.min(10, 2 + Math.floor(money / 25));
    for (let i = 0; i < n && this.coins.length < COINS; i++) {
      this.coins.push({
        x: x + (this.rng() - 0.5) * 70,
        y: y + (this.rng() - 0.5) * 40,
        t: 0,
        delay: i * 0.05,
      });
    }
  }

  /** Where on screen a sale or order was made. */
  private handle(event: FarmEvent, farm: Farm, at: [number, number], played: Set<string>): void {
    const once = (name: SfxName, rate = 1) => {
      if (played.has(name)) return;
      played.add(name);
      this.sfx(name, rate);
    };
    if ('tile' in event) {
      const [x, y] = centre(tileRect(event.tile, farm.land));
      switch (event.t) {
        case 'till':
          this.burst(x, y + 8, '#7a5132', 10, 0);
          this.pop[event.tile] = 0.25;
          once('till');
          break;
        case 'sow':
          this.burst(x, y, '#f3dfa0', 6, 0, 60);
          this.pop[event.tile] = 0.3;
          once('sow');
          break;
        case 'water':
          this.burst(x, y - 12, '#7cc4ea', 9, 1, 60);
          once('water');
          break;
        case 'harvest': {
          this.burst(x, y, '#8fbf4a', 9, 3, 130);
          this.burst(x, y, '#ffe27a', 5, 2, 110);
          this.float(x, y - 14, `+${event.qty}`, event.good);
          this.pop[event.tile] = 0.35;
          once('harvest');
          break;
        }
        case 'clear':
          this.burst(x, y, '#9a7048', 8, 0);
          once('till', 0.8);
          break;
        case 'soil':
          this.burst(x, y, '#b9e070', 8, 2, 70);
          once('soil');
          break;
        case 'cover':
          this.pop[event.tile] = 0.25;
          once('cover');
          break;
        case 'ripe':
          once('ripe');
          break;
        case 'die':
          this.say('A crop withered', 'bad');
          once('nope');
          break;
        // Sent when a pest is shooed, not when one arrives.
        case 'pest':
          this.burst(x, y, '#9a7048', 6, 0);
          once('till', 1.2);
          break;
        case 'sprout':
          break;
      }
      return;
    }
    switch (event.t) {
      case 'sale':
        this.pay(at[0], at[1], event.money);
        once('coin');
        break;
      case 'order':
        this.pay(at[0], at[1], event.money);
        this.burst(at[0], at[1], '#ffd45e', 24, 2, 200);
        once('order');
        break;
      case 'spend':
        once(event.money > 0 ? 'buy' : 'coin');
        break;
      case 'collect': {
        const [x, y] = centre(animalSpot[event.animal]);
        this.burst(x, y, '#ffe9b0', 8, 2, 80);
        if (event.qty) this.float(x, y - 24, `+${event.qty}`, event.good);
        else this.float(x, y - 24, `${ANIMALS[event.animal].name} fed`, null);
        once(animalCall[event.animal]);
        break;
      }
      case 'build':
        this.shake.add(0.3);
        once('build');
        break;
      case 'goal':
        this.say(`${GOALS[event.id].name}: done!`, 'good');
        for (let i = 0; i < 5; i++) {
          this.burst(160 + i * 120, 200, ['#e2452f', '#ffd45e', '#7cc4ea', '#8fbf4a', '#f29ac0'][i], 16, 3, 240);
        }
        once('goal');
        break;
      case 'news':
        this.say(event.text, event.tone);
        break;
      case 'season':
        once('season');
        break;
      case 'day':
      case 'over':
        break;
    }
  }

  events(events: FarmEvent[], farm: Farm, at: [number, number]): void {
    const played = new Set<string>();
    for (const event of events) this.handle(event, farm, at, played);
    if (!farm.tiles.some(t => t.crop && t.pest && !t.dead)) this.retract(PEST_NEWS);
  }

  good(x: number, y: number, good: GoodId, qty: number): void {
    this.float(x, y, `+${qty} ${GOODS[good].name}`, good);
  }

  nope(x: number, y: number, why: string): void {
    this.float(x, y, why, null, '#ffd0c4');
    this.sfx('nope');
  }

  update(dt: number): void {
    this.particles.update(dt);
    this.shake.update(dt);
    this.wag = Math.max(0, this.wag - dt);
    this.flash = Math.max(0, this.flash - dt);
    for (let i = 0; i < this.pop.length; i++) {
      if (this.pop[i] > 0) this.pop[i] = Math.max(0, this.pop[i] - dt);
    }
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i];
      f.life -= dt;
      f.y -= dt * 30;
      if (f.life <= 0) this.floats.splice(i, 1);
    }
    this.coinClock = Math.max(0, this.coinClock - dt);
    for (let i = this.coins.length - 1; i >= 0; i--) {
      const coin = this.coins[i];
      if (coin.delay > 0) {
        coin.delay -= dt;
        continue;
      }
      coin.t += dt * 1.9;
      if (coin.t >= 1) {
        this.coins.splice(i, 1);
        if (this.coinClock <= 0) {
          this.coinClock = 0.06;
          this.sfx('coin', 1.3);
        }
      }
    }
    if (this.queue.length) {
      this.toastLeft -= dt;
      if (this.toastLeft <= 0) {
        this.queue.shift();
        this.toastLeft = 2.4;
      }
    }
  }

  draw(ctx: Ctx): void {
    // Reduce motion: no flung dirt or flying coins; the numbers stand still.
    const still = getPlayerSettings().reducedMotion;
    this.particles.forEach((p, t) => {
      if (still) return;
      const a = Math.min(1, t * 2);
      if (p.kind === 1) dab(ctx, p.x, p.y, p.size * 0.8, p.size * 1.5, 0, p.color, a);
      else if (p.kind === 2) {
        dab(ctx, p.x, p.y, p.size * 1.8, p.size * 0.5, p.rotation, p.color, a);
        dab(ctx, p.x, p.y, p.size * 0.5, p.size * 1.8, p.rotation, p.color, a);
      } else if (p.kind === 3) {
        dab(ctx, p.x, p.y, p.size * 2, p.size, p.rotation, p.color, a);
      } else dab(ctx, p.x, p.y, p.size, p.size * 0.8, p.rotation, p.color, a);
    });
    const coin = coinIcon();
    for (const c of this.coins) {
      if (still || c.delay > 0) continue;
      const k = c.t * c.t;
      const x = c.x + (PURSE.x - c.x) * k;
      const y = c.y + (PURSE.y - c.y) * k - Math.sin(c.t * Math.PI) * 60;
      place(ctx, coin.canvas, x - 13, y - 13, 26, 26);
    }
    for (const f of this.floats) {
      ctx.globalAlpha = Math.min(1, f.life * 2);
      const w = textWidth(ctx, f.value, 21, 800) + (f.good ? 32 : 0);
      const x = Math.max(8, Math.min(792 - w, f.x - w / 2));
      // Undo the rise they are given as they age.
      const y = still ? f.y + (1.15 - f.life) * 30 : f.y;
      ctx.fillStyle = 'rgba(52,32,24,0.82)';
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y, w / 2 + 12, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      if (f.good) place(ctx, goodIcon(f.good).canvas, x - 2, y - 16, 32, 32);
      text(ctx, f.value, x + (f.good ? 32 : 0), y + 1, {
        size: 21,
        weight: 800,
        color: f.color,
      });
    }
    ctx.globalAlpha = 1;
  }

  drawToast(ctx: Ctx, y: number): void {
    const toast = this.toast;
    if (!toast) return;
    const w = Math.min(560, textWidth(ctx, toast.text, 22, 800) + 46);
    const style = toast.tone === 'bad' ? 'bad' : toast.tone === 'good' ? 'good' : 'paper';
    card(ctx, 400 - w / 2, y, Math.round(w / 8) * 8, 40, style);
    text(ctx, toast.text, 400, y + 20, {
      size: 22,
      weight: 800,
      align: 'center',
      max: w - 24,
    });
  }
}
