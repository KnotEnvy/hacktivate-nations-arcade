// Turns simulation events into particles, shake, freeze frames and ghosts.
// Nothing here feeds back into the run.

import { HitStop, ParticlePool, Shake, createRng } from '@/games/shared/fx/juice';
import { screenFlash } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { monoFont } from '@/games/shared/hud/canvasUi';
import { VIEW_W } from '../core/constants';
import { STAGES } from '../content';
import { BOSSES } from '../sim/bosses';
import { comboMultiplier } from '../sim/combat';
import type { BossId, SimEvent, World } from '../sim/types';
import { WEAPONS } from '../sim/weapons';
import { light } from './cache';
import { card, outranks, type Card } from './cards';
import { ALLY, AMBER, BONE, DANGER, EMBER, FOE, INK, PARRY, SODIUM, STEEL } from './palette';

type Ctx = CanvasRenderingContext2D;

const Kind = { Spark: 0, Smoke: 1, Chunk: 2, Splat: 3, Ring: 4, Star: 5 } as const;

interface Popup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  age: number;
  /** Text size on a desktop view; a tall screen writes everything larger. */
  size: number;
  /** A smaller second line. */
  sub?: string;
}

/** A space words already hold, in world coordinates. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const touching = (a: Box, b: Box): boolean =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;

interface Arc {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  life: number;
  color: string;
}

export interface Ghost {
  x: number;
  y: number;
  life: number;
}

export class Effects {
  readonly shake = new Shake(9, 0.012, 2.2);
  readonly hitStop = new HitStop();
  private readonly particles = new ParticlePool(420);
  private readonly rng = createRng(99);
  private popups: Popup[] = [];
  private arcs: Arc[] = [];
  ghosts: Ghost[] = [];
  /** The moment being called out across the screen, if any. */
  card: Card | null = null;
  /** The health plate just knocked off, so the panel can break it. */
  lostPlate: { index: number; age: number } | null = null;
  private multiplier = 1;
  private scrapNote: { popup: Popup; count: number } | null = null;
  flash = 0;
  private flashColor: string = BONE;
  private ghostClock = 0;

  reset(): void {
    this.particles.clear();
    this.popups = [];
    this.arcs = [];
    this.ghosts = [];
    this.flash = 0;
    this.card = null;
    this.lostPlate = null;
    this.multiplier = 1;
    this.scrapNote = null;
    this.shake.reset();
    this.hitStop.reset();
  }

  private burst(x: number, y: number, n: number, speed: number, color: string, kind: number = Kind.Spark, gravity = 500): void {
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2;
      const v = speed * (0.35 + this.rng() * 0.65);
      this.particles.spawn({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - speed * 0.2,
        life: 0.22 + this.rng() * 0.35,
        size: 2 + this.rng() * 3,
        color,
        gravity,
        drag: 2.5,
        kind,
        rotation: a,
        spin: (this.rng() - 0.5) * 16,
      });
    }
  }

  private puff(x: number, y: number, n: number, color: string, size = 8, spread = 40): void {
    for (let i = 0; i < n; i++) {
      this.particles.spawn({
        x: x + (this.rng() - 0.5) * 12,
        y: y + (this.rng() - 0.5) * 8,
        vx: (this.rng() - 0.5) * spread,
        vy: -this.rng() * 46,
        life: 0.35 + this.rng() * 0.4,
        size: size * (0.6 + this.rng() * 0.7),
        color,
        drag: 2,
        kind: Kind.Smoke,
      });
    }
  }

  private ring(x: number, y: number, size: number, color: string): void {
    this.particles.spawn({ x, y, life: 0.28, size, color, kind: Kind.Ring });
  }

  private popup(x: number, y: number, text: string, color: string, size = 22, life = 0.85): Popup {
    const popup: Popup = { x, y, text, color, life, age: 0, size };
    this.popups.push(popup);
    if (this.popups.length > 14) this.popups.shift();
    return popup;
  }

  /** Puts a moment up across the screen, unless something weightier holds it. */
  show(next: Card): void {
    if (outranks(next, this.card)) this.card = next;
  }

  private star(x: number, y: number, size: number): void {
    this.particles.spawn({ x, y, life: 0.13, size, color: BONE, kind: Kind.Star, rotation: this.rng() * 0.8 });
  }

  /** Bolts and plate off a wreck. */
  private wreck(x: number, y: number, n: number, speed: number): void {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (this.rng() - 0.5) * 2.6;
      const v = speed * (0.5 + this.rng() * 0.5);
      this.particles.spawn({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0.45 + this.rng() * 0.35,
        size: 3 + this.rng() * 3,
        color: i % 3 === 0 ? STEEL : i % 3 === 1 ? '#43170f' : FOE,
        gravity: 1100,
        kind: Kind.Chunk,
        rotation: a,
        spin: (this.rng() - 0.5) * 22,
      });
    }
  }

  private pickedUp(e: SimEvent, world: World | undefined): void {
    const color = e.tag === 'health' ? '#5ef2b0' : e.tag === 'weapon' ? ALLY : AMBER;
    this.burst(e.x, e.y, 10, 170, color, Kind.Spark, 200);
    this.ring(e.x, e.y, e.tag === 'scrap' ? 20 : 34, color);
    switch (e.tag) {
      case 'scrap': {
        // One running count, so a trail of cogs does not bury the fight in words.
        const held = this.scrapNote;
        if (held && held.popup.life > 0 && held.popup.age < 0.7) {
          held.count += e.value;
          held.popup.text = `+${held.count} SCRAP`;
          held.popup.life = 0.85;
          held.popup.x = e.x;
        } else {
          this.scrapNote = { popup: this.popup(e.x, e.y - 20, `+${e.value} SCRAP`, AMBER), count: e.value };
        }
        break;
      }
      case 'health':
        this.popup(e.x, e.y - 22, '+ PLATE', color, 24, 1.1);
        break;
      case 'weapon': {
        const id = world?.player.slots[1]?.id;
        if (id) this.popup(e.x, e.y - 22, WEAPONS[id].name.toUpperCase(), color, 26, 1.4);
        break;
      }
      case 'tag':
        this.popup(e.x, e.y - 22, 'BRASS TAG +500', AMBER, 24, 1.2);
        break;
    }
  }

  /** Adds a second line to the gun's name just put up. */
  annotate(text: string): void {
    const named = [...this.popups].reverse().find(p => p.color === ALLY && p.age === 0);
    if (named) named.sub = text;
  }

  /** A floating line of text from outside the event stream. */
  note(x: number, y: number, text: string, color: string): void {
    this.popup(x, y, text, color);
  }

  private flashScreen(alpha: number, color: string): void {
    this.flash = Math.max(this.flash, alpha);
    this.flashColor = color;
  }

  handle(e: SimEvent, world?: World): void {
    switch (e.type) {
      case 'shot':
        if (e.tag === 'lance') this.shake.add(0.16);
        else if (e.tag === 'scatter') {
          this.shake.add(0.2);
          this.puff(e.x, e.y, 4, '#d9c2b0', 6, 90);
        }
        // Spent casing.
        if (e.tag === 'rivet' || e.tag === 'scatter') {
          this.particles.spawn({ x: e.x - e.x2 * 20, y: e.y, vx: -e.x2 * 60 - 20 + this.rng() * 40, vy: -170, life: 0.45, size: 3, color: '#ffd27a', gravity: 900, kind: Kind.Chunk, spin: 18 });
        }
        break;
      case 'arc':
        this.arcs.push({ x0: e.x, y0: e.y, x1: e.x2, y1: e.y2, life: e.tag === 'mend' ? 0.3 : 0.1, color: e.tag === 'mend' ? '#8dff7a' : ALLY });
        this.burst(e.x2, e.y2, 3, 150, e.tag === 'mend' ? '#8dff7a' : ALLY);
        break;
      case 'hit':
        this.burst(e.x, e.y, 4, 210, BONE);
        break;
      case 'clank':
        this.burst(e.x, e.y, 6, 250, SODIUM);
        if (e.tag === 'break') {
          this.hitStop.trigger(0.07);
          this.shake.add(0.35);
          this.popup(e.x, e.y - 30, 'SHIELD BROKEN', BONE);
        }
        break;
      case 'kill':
        this.hitStop.trigger(0.035);
        this.shake.add(0.18);
        this.star(e.x, e.y, 42);
        this.burst(e.x, e.y, 10, 280, INK, Kind.Splat, 700);
        this.burst(e.x, e.y, 10, 380, SODIUM);
        this.wreck(e.x, e.y, 7, 420);
        this.puff(e.x, e.y, 5, '#3a2024', 12);
        this.ring(e.x, e.y, 46, FOE);
        this.popup(e.x, e.y - 24, `${e.value}`, this.multiplier > 1 ? AMBER : BONE, this.multiplier > 1 ? 28 : 24);
        break;
      case 'explode': {
        const big = e.value > 0;
        this.burst(e.x, e.y, big ? 16 : 9, big ? 360 : 240, SODIUM);
        this.burst(e.x, e.y, big ? 7 : 3, 240, INK, Kind.Chunk, 800);
        this.puff(e.x, e.y, big ? 7 : 4, '#4a2418', big ? 16 : 10);
        this.ring(e.x, e.y, big ? 56 : 34, EMBER);
        this.shake.add(big ? 0.3 : 0.18);
        break;
      }
      case 'slam':
        this.puff(e.x, e.y - 4, e.tag === 'sweep' ? 0 : 6, '#8a5a40', 12, 160);
        if (e.tag !== 'sweep') this.shake.add(e.tag === 'hop' ? 0.12 : 0.3);
        break;
      case 'hurt':
        this.hitStop.trigger(0.1);
        this.shake.add(0.55);
        this.flashScreen(0.28, DANGER);
        this.burst(e.x, e.y, 14, 320, DANGER);
        this.star(e.x, e.y, 52);
        if (world) this.lostPlate = { index: world.player.hp, age: 0 };
        break;
      case 'death':
        this.hitStop.trigger(0.14);
        this.shake.add(0.8);
        this.burst(e.x, e.y, 24, 340, INK, Kind.Splat, 800);
        this.ring(e.x, e.y, 80, ALLY);
        this.star(e.x, e.y, 70);
        if (world && world.lives > 0) {
          this.show(card('death', 'RUNNER DOWN', world.lives > 90 ? '' : `${world.lives} spare left`, 1.1));
        }
        break;
      case 'respawn':
        this.ring(e.x, e.y - 24, 60, ALLY);
        this.puff(e.x, e.y - 6, 10, '#d9c2b0', 10, 120);
        break;
      case 'jump':
        this.puff(e.x, e.y, 3, '#a87058', 6, 70);
        break;
      case 'airjump':
        this.ring(e.x, e.y, 24, ALLY);
        this.puff(e.x, e.y, 4, '#d9c2b0', 6, 60);
        break;
      case 'land':
        this.puff(e.x - 8, e.y - 2, 3, '#a87058', 7, 90);
        this.puff(e.x + 8, e.y - 2, 3, '#a87058', 7, 90);
        break;
      case 'dash':
        this.puff(e.x - e.value * 14, e.y, 7, '#d9c2b0', 8, 60);
        break;
      case 'reflect':
        this.hitStop.trigger(0.08);
        this.shake.add(0.25);
        this.ring(e.x, e.y, 40, PARRY);
        this.burst(e.x, e.y, 10, 300, ALLY);
        this.popup(e.x, e.y - 22, 'PARRY', ALLY, 28);
        this.star(e.x, e.y, 40);
        break;
      case 'overheat':
        this.puff(e.x, e.y, 14, BONE, 10, 110);
        this.popup(e.x, e.y - 18, 'OVERHEAT', DANGER);
        break;
      case 'vented':
        this.puff(e.x, e.y, 8, BONE, 8, 90);
        this.popup(e.x, e.y - 18, 'VENTED', ALLY);
        break;
      case 'pickup':
        this.pickedUp(e, world);
        break;
      case 'checkpoint':
        this.ring(e.x, e.y - 74, 44, '#5ef2b0');
        this.popup(e.x, e.y - 108, 'CHECKPOINT', '#5ef2b0');
        break;
      case 'bossStart':
        this.show(card('boss', BOSSES[e.tag as BossId].name.toUpperCase(), '', 2.2, 'WARNING'));
        break;
      case 'bossPhase':
        this.hitStop.trigger(0.12);
        this.shake.add(0.6);
        this.flashScreen(0.22, BONE);
        this.ring(e.x, e.y, 150, FOE);
        this.show(card('phase', `PHASE ${e.value}`, BOSSES[e.tag as BossId].name, 1.3));
        break;
      case 'bossDown':
        this.hitStop.trigger(0.15);
        this.shake.add(1);
        this.flashScreen(0.3, BONE);
        this.star(e.x, e.y, 150);
        this.ring(e.x, e.y, 210, AMBER);
        this.ring(e.x, e.y, 130, BONE);
        this.wreck(e.x, e.y, 36, 640);
        this.burst(e.x, e.y, 30, 520, SODIUM, Kind.Spark, 600);
        this.show(card('down', 'SCRAPPED', `${BOSSES[e.tag as BossId].name}  +${e.value} SCRAP`, 2.1));
        break;
      case 'clear':
        this.show(
          card(
            'clear',
            world?.mode === 'rush' ? 'BOSS BEATEN' : 'STAGE CLEAR',
            world ? STAGES[world.stage].name : '',
            3
          )
        );
        break;
      case 'over':
        this.show(card('over', 'END OF THE LINE', '', 2));
        break;
      case 'crumble':
        this.burst(e.x, e.y + 8, 8, 120, INK, Kind.Chunk, 800);
        break;
      case 'hover':
        this.puff(e.x - 14, e.y - 24, 3, BONE, 5, 30);
        break;
      default:
        break;
    }
  }

  update(dt: number, world: World | null): void {
    if (this.card && (this.card.age += dt) >= this.card.life) this.card = null;
    if (this.lostPlate && (this.lostPlate.age += dt) > 0.7) this.lostPlate = null;
    if (world) {
      const multiplier = comboMultiplier(world.combo);
      if (multiplier > this.multiplier) this.show(card('chain', `CHAIN x${multiplier}`, `${world.combo} in a row`, 1.1));
      this.multiplier = multiplier;
    }
    this.shake.update(dt);
    this.particles.update(dt);
    this.flash = Math.max(0, this.flash - dt * 1.6);
    const rise = getPlayerSettings().reducedMotion ? 0 : 34;
    for (const p of this.popups) {
      p.life -= dt;
      p.age += dt;
      p.y -= rise * dt;
    }
    this.popups = this.popups.filter(p => p.life > 0);
    for (const a of this.arcs) a.life -= dt;
    this.arcs = this.arcs.filter(a => a.life > 0);
    for (const g of this.ghosts) g.life -= dt * 5;
    this.ghosts = this.ghosts.filter(g => g.life > 0);
    if (world && world.player.dashT > 0 && !getPlayerSettings().reducedMotion) {
      this.ghostClock -= dt;
      if (this.ghostClock <= 0) {
        this.ghostClock = 0.028;
        this.ghosts.push({ x: world.player.x, y: world.player.y, life: 1 });
      }
    }
  }

  /** Drawn in world space; `camX` keeps the words inside the view, off `taken`. */
  draw(ctx: Ctx, camX = 0, tall = false, taken: Box[] = []): void {
    // Reduce motion keeps the sparks of a hit; no smoke, splats or debris.
    const { reducedMotion: calm, flashes } = getPlayerSettings();
    this.particles.forEach((p, t) => {
      if (calm && p.kind !== Kind.Spark && p.kind !== Kind.Star) return;
      switch (p.kind) {
        case Kind.Star: {
          // The white pop of a hit landing: a flash, so the setting stills it.
          if (!flashes) break;
          const r = p.size * (0.55 + (1 - t) * 0.6);
          ctx.fillStyle = p.color;
          ctx.globalAlpha = Math.min(1, t * 1.6);
          ctx.beginPath();
          for (let i = 0; i < 8; i++) {
            const a = p.rotation + (i / 8) * Math.PI * 2;
            const reach = i % 2 ? r * 0.22 : r;
            ctx.lineTo(p.x + Math.cos(a) * reach, p.y + Math.sin(a) * reach);
          }
          ctx.closePath();
          ctx.fill();
          ctx.globalAlpha = 1;
          break;
        }
        case Kind.Spark: {
          const len = Math.min(14, Math.hypot(p.vx, p.vy) * 0.035) + 2;
          const a = Math.atan2(p.vy, p.vx);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size * t * 0.8 + 0.6;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - Math.cos(a) * len, p.y - Math.sin(a) * len);
          ctx.stroke();
          break;
        }
        case Kind.Smoke:
          ctx.globalAlpha = 0.45 * t;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (1.6 - t * 0.8), 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
          break;
        case Kind.Splat:
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.ellipse(p.x, p.y, p.size * (1 + t), p.size * 0.6, Math.atan2(p.vy, p.vx), 0, Math.PI * 2);
          ctx.fill();
          break;
        case Kind.Chunk:
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size, -p.size * 0.6, p.size * 2, p.size * 1.2);
          ctx.restore();
          break;
        case Kind.Ring:
          ctx.strokeStyle = p.color;
          ctx.globalAlpha = t;
          ctx.lineWidth = 3 * t + 1;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * (1.15 - t), 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
          break;
      }
    });

    for (const a of this.arcs) {
      light(ctx, a.x1, a.y1, 22, a.color === ALLY ? ALLY : '#8dff7a', 0.9);
      for (const [width, color] of [[5, a.color], [2, BONE]] as const) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(a.x0, a.y0);
        for (let i = 1; i < 6; i++) {
          const k = i / 6;
          const jag = (this.rng() - 0.5) * 22;
          ctx.lineTo(a.x0 + (a.x1 - a.x0) * k + jag * 0.4, a.y0 + (a.y1 - a.y0) * k + jag);
        }
        ctx.lineTo(a.x1, a.y1);
        ctx.stroke();
      }
    }

    this.words(ctx, camX, tall, calm, taken);
  }

  /** Oldest words keep their place; newer ones climb until they are clear. */
  private words(ctx: Ctx, camX: number, tall: boolean, calm: boolean, taken: Box[]): void {
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    const held = [...taken];
    for (const p of this.popups) {
      const size = tall ? Math.max(30, p.size + 8) : p.size;
      const under = tall ? 28 : 18;
      ctx.font = monoFont(size, 800);
      let half = ctx.measureText(p.text).width / 2 || 0;
      if (p.sub) {
        ctx.font = monoFont(under, 800);
        half = Math.max(half, ctx.measureText(p.sub).width / 2 || 0);
      }
      const x = Math.max(camX + half + 6, Math.min(camX + VIEW_W - half - 6, p.x));
      const box: Box = { x: x - half - 4, y: p.y - size, w: half * 2 + 8, h: size + 4 + (p.sub ? under + 6 : 0) };
      for (let tries = 0; tries < 10; tries++) {
        const other = held.find(b => touching(box, b));
        if (!other) break;
        box.y = other.y - box.h - 2;
      }
      held.push(box);
      // A short swell as the words land.
      const swell = calm ? 1 : 1 + Math.max(0, 1 - p.age / 0.14) * 0.45;
      const write = (text: string, px: number, y: number, color: string) => {
        ctx.font = monoFont(Math.round(px), 800);
        ctx.strokeText(text, x, y);
        ctx.fillStyle = color;
        ctx.fillText(text, x, y);
      };
      ctx.globalAlpha = Math.min(1, p.life * 3);
      ctx.lineWidth = 5;
      ctx.strokeStyle = INK;
      write(p.text, size * swell, box.y + size, p.color);
      if (p.sub) write(p.sub, under, box.y + size + under + 4, BONE);
    }
    ctx.globalAlpha = 1;
  }

  drawFlash(ctx: Ctx, width: number, height: number): void {
    if (screenFlash(this.flash) <= 0) return;
    ctx.globalAlpha = screenFlash(this.flash);
    ctx.fillStyle = this.flashColor;
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 1;
  }
}
