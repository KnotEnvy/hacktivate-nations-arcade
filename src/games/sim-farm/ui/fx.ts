// Feedback for what just happened: dirt, drops, leaves, coins, numbers and the
// line of news. Every effect has a sound beside it.

import { ParticlePool, Shake, createRng } from '@/games/shared/fx/juice';
import { getPlayerSettings } from '@/lib/playerSettings';
import type { SfxName } from '../audio/sfx';
import { ANIMALS } from '../content/farm';
import { GOODS, type GoodId } from '../content/goods';
import { GOALS } from '../content/town';
import { UPGRADES, type UpgradeId } from '../content/farm';
import { dab, place, type Ctx } from '../render/brush';
import { coinIcon, goodIcon } from '../render/icons';
import { card, text, textWidth } from '../render/kit';
import type { Rect } from '../render/layout';
import { stageFor, type Stage } from '../render/stage';
import { seasonOf } from '../sim/rules';
import {
  PEST_NEWS,
  SEASON_NAMES,
  type Farm,
  type FarmEvent,
  type Tone,
} from '../sim/types';

interface Float {
  x: number;
  y: number;
  value: string;
  good: GoodId | null;
  color: string;
  life: number;
  /** A refusal stays where it was put, so it never climbs into a card. */
  stays?: boolean;
}

interface Coin {
  x: number;
  y: number;
  t: number;
  delay: number;
}

const FLOATS = 24;
const COINS = 18;
const CROPS_IN_FLIGHT = 12;
const BANNER_SECONDS = 1.9;

interface Ring {
  x: number;
  y: number;
  r: number;
  life: number;
}

/** A picked crop on its way to the barn. */
interface Carry {
  x: number;
  y: number;
  good: GoodId;
  t: number;
}

interface Banner {
  title: string;
  sub: string;
  life: number;
  /** About this page only: it goes when the player turns away. */
  here?: boolean;
}

const CONFETTI = ['#e2452f', '#ffd45e', '#7cc4ea', '#8fbf4a', '#f29ac0'];
const SEASON_BITS = [
  ['#ffd6e0', '#f7b0c8', '#fff0f4'],
  ['#ffd23a', '#ffe9a0', '#f2a81c'],
  ['#d4622c', '#e7b539', '#b23f2a'],
  ['#ffffff', '#cfe0f4', '#e9f2fc'],
] as const;
const SEASON_WORDS = [
  'Sow fresh: new seeds are in',
  'Long days: keep them watered',
  'Gather in before the cold',
  'Quiet fields: tend the stock',
] as const;

const centre = (r: Rect): [number, number] => [r.x + r.w / 2, r.y + r.h / 2];

const animalSpot = {
  chicken: 'coop',
  cow: 'pasture',
  sheep: 'pasture',
  hive: 'hives',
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
  /** Where things are on this shape of screen; set by the game. */
  stage: Stage = stageFor(600, 0);
  /** Where coins fly when a page shows its own purse; null for the farm's. */
  purse: { x: number; y: number } | null = null;
  /** The payout on show, so a barn sold off at once reads as one figure. */
  private takings: { float: Float; money: number; x: number } | null = null;
  private readonly rings: Ring[] = [];
  private readonly carried: Carry[] = [];
  private banners: Banner[] = [];
  /** The season to announce once the farm is on show again. */
  private turned: number | null = null;
  private picked = 0;
  private purseBump = 0;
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
    this.rings.length = 0;
    this.carried.length = 0;
    this.banners.length = 0;
    this.turned = null;
    this.picked = 0;
    this.purseBump = 0;
    this.toastLeft = 0;
    this.takings = null;
    this.pop.fill(0);
    this.shake.reset();
    this.wag = 0;
    this.flash = 0;
  }

  /** Words and coins belong to the screen they rose from. */
  leaveScreen(): void {
    this.banners = this.banners.filter(b => !b.here);
    this.takings = null;
    this.floats.length = 0;
    this.coins.length = 0;
    this.rings.length = 0;
    this.carried.length = 0;
  }

  /** A big moment, written across the screen for a second or two. */
  announce(title: string, sub: string, here = false): void {
    if (this.banners.some(b => b.title === title)) return;
    this.banners.push({ title, sub, life: BANNER_SECONDS, here });
    // Only the latest couple wait their turn.
    if (this.banners.length > 2) this.banners.splice(0, this.banners.length - 2);
    const { field } = this.stage;
    const x = field.x + field.w / 2;
    const y = field.y + field.h * (here ? 0.76 : 0.5);
    for (let i = 0; i < 5; i++) {
      this.burst(x + (i - 2) * 110, y - 40, CONFETTI[i], 9, 3, 260);
    }
  }

  get announcing(): string | null {
    return this.banners[0]?.title ?? null;
  }

  /** The farm is on show: say what has been waiting. */
  onFarm(): void {
    if (this.turned === null) return;
    const season = this.turned;
    this.turned = null;
    this.announce(`${SEASON_NAMES[season]}!`, SEASON_WORDS[season]);
    const colours = SEASON_BITS[season];
    for (let i = 0; i < 9; i++) {
      this.burst(50 + i * 88, this.stage.field.y, colours[i % 3], 7, 3, 190);
    }
  }

  /** A drag has ended: a good armful gets a word. */
  strokeDone(): void {
    const n = this.picked;
    this.picked = 0;
    if (n < 4) return;
    const { field } = this.stage;
    this.float(
      field.x + field.w / 2,
      field.y + field.h / 2,
      `${n} picked in one sweep!`,
      null,
      '#ffe28a'
    );
    this.ring(field.x + field.w / 2, field.y + field.h / 2, 120);
    this.sfx('order');
  }

  private ring(x: number, y: number, r: number): void {
    if (this.rings.length >= 16) this.rings.shift();
    this.rings.push({ x, y, r, life: 0.45 });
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

  private float(x: number, y: number, value: string, good: GoodId | null, color = '#fffaf0'): Float {
    if (this.floats.length >= FLOATS) this.floats.shift();
    const float = { x, y, value, good, color, life: 1.15 };
    this.floats.push(float);
    return float;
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

  /** Several sales at once add up on one figure, with a word if it is a haul. */
  private sale(x: number, y: number, money: number): void {
    const running = this.takings;
    if (!running || running.x !== x || running.float.life < 1.05) {
      const float = this.pay(x, y, money);
      this.takings = { float, money, x };
      return;
    }
    running.money += money;
    running.float.value = `+$${running.money}`;
    if (running.money < 200) return;
    const words = `+$${running.money} in the tin`;
    const banner = this.banners.find(b => b.title === 'Sold!');
    if (banner) banner.sub = words;
    else this.announce('Sold!', words, true);
  }

  private pay(x: number, y: number, money: number): Float {
    const float = this.float(x, y, `+$${money}`, null, '#ffe28a');
    this.ring(x, y, money >= 100 ? 110 : 60);
    if (money >= 100) this.burst(x, y, '#ffd45e', 14, 2, 190);
    const n = Math.min(10, 2 + Math.floor(money / 25));
    for (let i = 0; i < n && this.coins.length < COINS; i++) {
      this.coins.push({
        x: x + (this.rng() - 0.5) * 70,
        y: y + (this.rng() - 0.5) * 40,
        t: 0,
        delay: i * 0.05,
      });
    }
    return float;
  }

  /** Where on screen a sale or order was made. */
  private handle(event: FarmEvent, farm: Farm, at: [number, number], played: Set<string>): void {
    const once = (name: SfxName, rate = 1) => {
      if (played.has(name)) return;
      played.add(name);
      this.sfx(name, rate);
    };
    if ('tile' in event) {
      const [x, y] = centre(this.stage.bed(event.tile));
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
          this.burst(x, y, '#8fbf4a', 12, 3, 170);
          this.burst(x, y, '#ffe27a', 7, 2, 140);
          // Neighbours in a swept row step up and down so each can be read.
          const step = event.tile % 2 ? (this.stage.tall ? 46 : 30) : 0;
          this.float(x, y - 14 + step, `+${event.qty}`, event.good);
          this.ring(x, y, this.stage.bed(event.tile).w * 0.8);
          if (this.carried.length < CROPS_IN_FLIGHT) {
            this.carried.push({ x, y, good: event.good, t: 0 });
          }
          this.picked++;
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
        this.sale(at[0], at[1], event.money);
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
        const [x, y] = centre(this.stage.spots[animalSpot[event.animal]]);
        this.burst(x, y, '#ffe9b0', 8, 2, 80);
        if (event.qty) this.float(x, y - 24, `+${event.qty}`, event.good);
        else this.float(x, y - 24, `${ANIMALS[event.animal].name} fed`, null);
        once(animalCall[event.animal]);
        break;
      }
      case 'build': {
        const land = event.id === 'land';
        const upgrade = UPGRADES[event.id as UpgradeId];
        this.shake.add(0.45);
        this.ring(at[0], at[1], 130);
        this.burst(at[0], at[1], '#ffe9b0', 22, 2, 220);
        this.announce(
          land ? 'More land!' : `New: ${upgrade?.name ?? 'work done'}`,
          land ? 'The farm grows' : (upgrade?.blurb ?? '')
        );
        once('build');
        break;
      }
      case 'goal':
        this.say(`${GOALS[event.id].name}: done!`, 'good');
        this.announce(GOALS[event.id].name, 'The valley is waking');
        this.shake.add(0.35);
        once('goal');
        break;
      case 'news':
        this.say(event.text, event.tone);
        break;
      case 'season':
        this.turned = seasonOf(farm.day);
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
    const { lesson, tall } = this.stage;
    // Under Hazel's words and the farm card, with a gap.
    const floor = lesson.y + lesson.h + (tall ? 25 : 17) + 12;
    this.float(x, Math.max(y, floor), why, null, '#ffd0c4').stays = true;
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
      if (!f.stays) f.y -= dt * 30;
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
        this.purseBump = 0.22;
        if (this.coinClock <= 0) {
          this.coinClock = 0.06;
          this.sfx('coin', 1.3);
        }
      }
    }
    this.purseBump = Math.max(0, this.purseBump - dt);
    for (let i = this.rings.length - 1; i >= 0; i--) {
      this.rings[i].life -= dt;
      if (this.rings[i].life <= 0) this.rings.splice(i, 1);
    }
    for (let i = this.carried.length - 1; i >= 0; i--) {
      this.carried[i].t += dt * 1.7;
      if (this.carried[i].t >= 1) this.carried.splice(i, 1);
    }
    if (this.banners.length) {
      this.banners[0].life -= dt;
      if (this.banners[0].life <= 0) this.banners.shift();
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
    const { tall, spots } = this.stage;
    const purse = this.purse ?? this.stage.purse;
    const big = tall ? 1.5 : 1;
    this.particles.forEach((p, t) => {
      if (still) return;
      const a = Math.min(1, t * 2);
      const size = p.size * big;
      if (p.kind === 1) dab(ctx, p.x, p.y, size * 0.8, size * 1.5, 0, p.color, a);
      else if (p.kind === 2) {
        dab(ctx, p.x, p.y, size * 1.8, size * 0.5, p.rotation, p.color, a);
        dab(ctx, p.x, p.y, size * 0.5, size * 1.8, p.rotation, p.color, a);
      } else if (p.kind === 3) {
        dab(ctx, p.x, p.y, size * 2, size, p.rotation, p.color, a);
      } else dab(ctx, p.x, p.y, size, size * 0.8, p.rotation, p.color, a);
    });
    for (const ring of this.rings) {
      const k = still ? 1 : 1 - ring.life / 0.45;
      ctx.globalAlpha = Math.min(1, ring.life / 0.3) * 0.9;
      ctx.strokeStyle = '#fff3a8';
      ctx.lineWidth = 3 * big;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.r * (0.35 + 0.65 * k), 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    if (!still) {
      const barn = spots.barn;
      const tx = barn.x + barn.w / 2;
      const ty = barn.y + barn.h * 0.7;
      for (const c of this.carried) {
        const k = c.t * c.t;
        const size = (44 - c.t * 16) * big;
        const x = c.x + (tx - c.x) * k;
        const y = c.y + (ty - c.y) * k - Math.sin(c.t * Math.PI) * 90;
        place(ctx, goodIcon(c.good).canvas, x - size / 2, y - size / 2, size, size);
      }
    }
    const coin = coinIcon();
    const across = 26 * big;
    for (const c of this.coins) {
      if (still || c.delay > 0) continue;
      const k = c.t * c.t;
      const x = c.x + (purse.x - c.x) * k;
      const y = c.y + (purse.y - c.y) * k - Math.sin(c.t * Math.PI) * 60;
      place(ctx, coin.canvas, x - across / 2, y - across / 2, across, across);
    }
    if (this.purseBump > 0 && !still) {
      // The purse swallows each coin with a little swell.
      const grow = this.purseBump / 0.22;
      const size = across * (1.3 + grow * 0.7);
      place(ctx, coin.canvas, purse.x - size / 2, purse.y - size / 2, size, size);
    }
    const font = tall ? 30 : 21;
    const icon = tall ? 46 : 32;
    const half = tall ? 25 : 17;
    for (const f of this.floats) {
      ctx.globalAlpha = Math.min(1, f.life * 2);
      const w = textWidth(ctx, f.value, font, 800) + (f.good ? icon : 0);
      const x = Math.max(16, Math.min(784 - w, f.x - w / 2));
      // Undo the rise they are given as they age.
      const y = still && !f.stays ? f.y + (1.15 - f.life) * 30 : f.y;
      ctx.fillStyle = 'rgba(52,32,24,0.82)';
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y, w / 2 + 12, half, 0, 0, Math.PI * 2);
      ctx.fill();
      if (f.good) {
        place(ctx, goodIcon(f.good).canvas, x - 2, y - icon / 2, icon, icon);
      }
      text(ctx, f.value, x + (f.good ? icon : 0), y + 1, {
        size: font,
        weight: 800,
        color: f.color,
      });
    }
    ctx.globalAlpha = 1;
    this.drawBanner(ctx, still);
  }

  private drawBanner(ctx: Ctx, still: boolean): void {
    const banner = this.banners[0];
    if (!banner) return;
    const { tall, field } = this.stage;
    const title = tall ? 54 : 38;
    const sub = tall ? 30 : 21;
    const h = tall ? 132 : 96;
    const w = Math.min(
      tall ? 760 : 520,
      Math.max(
        textWidth(ctx, banner.title, title, 900),
        textWidth(ctx, banner.sub, sub, 700)
      ) + 72
    );
    const age = BANNER_SECONDS - banner.life;
    // Springs in, then holds; no spring with Reduce motion on.
    const pop = still ? 1 : 1 + Math.max(0, 0.16 - age) * 1.6;
    ctx.save();
    ctx.globalAlpha = Math.min(1, banner.life / 0.3, age / 0.08 + 0.2);
    // A word about a page sits low, clear of what the page is saying.
    ctx.translate(field.x + field.w / 2, field.y + field.h * (banner.here ? 0.76 : 0.4));
    ctx.scale(pop, pop);
    const wide = Math.round(w / 8) * 8;
    card(ctx, -wide / 2, -h / 2, wide, h, 'active');
    text(ctx, banner.title, 0, banner.sub ? -h * 0.16 : 0, {
      size: title,
      weight: 800,
      align: 'center',
      max: wide - 30,
    });
    if (banner.sub) {
      text(ctx, banner.sub, 0, h * 0.28, {
        size: sub,
        align: 'center',
        max: wide - 30,
      });
    }
    ctx.restore();
  }

  drawToast(ctx: Ctx, y: number): void {
    const toast = this.toast;
    if (!toast) return;
    const tall = this.stage.tall;
    const size = tall ? 31 : 22;
    const h = tall ? 56 : 40;
    const w = Math.min(tall ? 776 : 560, textWidth(ctx, toast.text, size, 800) + 46);
    const style = toast.tone === 'bad' ? 'bad' : toast.tone === 'good' ? 'good' : 'paper';
    card(ctx, 400 - w / 2, y, Math.round(w / 8) * 8, h, style);
    text(ctx, toast.text, 400, y + h / 2, {
      size,
      weight: 800,
      align: 'center',
      max: w - 24,
    });
  }
}
