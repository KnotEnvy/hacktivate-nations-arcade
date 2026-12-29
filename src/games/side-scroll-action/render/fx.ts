// Turns simulation events into particles, shake, freeze frames and ghosts.
// Nothing here feeds back into the run.

import { HitStop, ParticlePool, Shake, createRng } from '@/games/shared/fx/juice';
import { screenFlash } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { monoFont } from '@/games/shared/hud/canvasUi';
import type { SimEvent, World } from '../sim/types';
import { light } from './cache';
import { ALLY, AMBER, BONE, DANGER, EMBER, FOE, INK, PARRY, SODIUM } from './palette';

type Ctx = CanvasRenderingContext2D;

const Kind = { Spark: 0, Smoke: 1, Chunk: 2, Splat: 3, Ring: 4 } as const;

interface Popup {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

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
  flash = 0;
  private flashColor: string = BONE;
  private ghostClock = 0;

  reset(): void {
    this.particles.clear();
    this.popups = [];
    this.arcs = [];
    this.ghosts = [];
    this.flash = 0;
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

  private popup(x: number, y: number, text: string, color: string): void {
    this.popups.push({ x, y, text, color, life: 0.85 });
    if (this.popups.length > 14) this.popups.shift();
  }

  /** A floating line of text from outside the event stream. */
  note(x: number, y: number, text: string, color: string): void {
    this.popup(x, y, text, color);
  }

  private flashScreen(alpha: number, color: string): void {
    this.flash = Math.max(this.flash, alpha);
    this.flashColor = color;
  }

  handle(e: SimEvent): void {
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
        this.burst(e.x, e.y, 10, 280, INK, Kind.Splat, 700);
        this.burst(e.x, e.y, 8, 320, SODIUM);
        this.puff(e.x, e.y, 5, '#3a2024', 11);
        this.ring(e.x, e.y, 30, FOE);
        this.popup(e.x, e.y - 24, `${e.value}`, BONE);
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
        break;
      case 'death':
        this.hitStop.trigger(0.14);
        this.shake.add(0.8);
        this.burst(e.x, e.y, 24, 340, INK, Kind.Splat, 800);
        this.ring(e.x, e.y, 80, ALLY);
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
        this.popup(e.x, e.y - 22, 'PARRY', ALLY);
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
        this.burst(e.x, e.y, 6, 140, e.tag === 'health' ? '#5ef2b0' : e.tag === 'weapon' ? ALLY : AMBER);
        if (e.tag === 'tag') this.popup(e.x, e.y - 18, 'BRASS TAG', AMBER);
        break;
      case 'checkpoint':
        this.ring(e.x, e.y - 74, 44, '#5ef2b0');
        this.popup(e.x, e.y - 108, 'CHECKPOINT', '#5ef2b0');
        break;
      case 'bossPhase':
        this.hitStop.trigger(0.12);
        this.shake.add(0.6);
        this.flashScreen(0.22, BONE);
        break;
      case 'bossDown':
        this.hitStop.trigger(0.15);
        this.shake.add(1);
        this.flashScreen(0.5, BONE);
        this.popup(e.x, e.y - 60, `+${e.value} SCRAP`, AMBER);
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
    this.shake.update(dt);
    this.particles.update(dt);
    this.flash = Math.max(0, this.flash - dt * 1.6);
    const rise = getPlayerSettings().reducedMotion ? 0 : 34;
    for (const p of this.popups) {
      p.life -= dt;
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

  draw(ctx: Ctx): void {
    // Reduce motion keeps the sparks of a hit; no smoke, splats or debris.
    const calm = getPlayerSettings().reducedMotion;
    this.particles.forEach((p, t) => {
      if (calm && p.kind !== Kind.Spark) return;
      switch (p.kind) {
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

    ctx.textAlign = 'center';
    ctx.font = monoFont(20, 800);
    for (const p of this.popups) {
      ctx.globalAlpha = Math.min(1, p.life * 3);
      ctx.lineWidth = 3;
      ctx.strokeStyle = INK;
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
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
