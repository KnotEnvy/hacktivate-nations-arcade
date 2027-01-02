// Composes one frame of the fight and remembers the little things drawing
// needs between frames: stride, trailing cloth, shake, dust.

import { blink, dimScenery, idleTime, mark } from '@/games/shared/fx/comfort';
import { Shake } from '@/games/shared/fx/juice';
import { sansFont } from '@/games/shared/hud/canvasUi';
import { getPlayerSettings } from '@/lib/playerSettings';
import { ARENAS } from '../content/arenas';
import { BOSSES } from '../content/bosses';
import { KITS } from '../content/fighters';
import { alive } from '../sim/fighter';
import { hazardPhase } from '../sim/hazards';
import { TAU } from '../sim/math';
import type { Fighter, Hazard, SimEvent, World } from '../sim/types';
import { animate, type Stance } from './animate';
import { Backdrop } from './arena';
import { Camera } from './camera';
import { Effects } from './effects';
import { drawFigure, type Figure } from './figure';
import {
  drawBadges,
  drawGift,
  drawGuard,
  drawHazardFloor,
  drawHazardTop,
  drawRelic,
  drawRing,
  drawSwipe,
  drawTelegraphs,
} from './marks';
import { playerPalette, rivalPalette, type Palette } from './palettes';
import { SIZE } from './pose';
import { Moments } from './moments';
import {
  BODY,
  CREAM,
  CX,
  CY,
  INK,
  SQUASH,
  sx,
  sy,
  upright,
  view,
} from './view';

interface Actor {
  phase: number;
  lastX: number;
  lastY: number;
  /** Trailing cloth, as x, y, height triples in world space. */
  cloth: Float32Array | null;
  screen: Float32Array | null;
  ghosts: number[];
  gone: number;
}

const CLOTH: Partial<
  Record<Fighter['kind'], { points: number; seg: number; z: number }>
> = {
  vela: { points: 4, seg: 7, z: 40 },
  sable: { points: 6, seg: 8, z: 40 },
  oryx: { points: 4, seg: 7, z: 30 },
  pell: { points: 4, seg: 6, z: 55 },
};

/** Where a standing trap sorts against the fighters. */
const depth = (h: Hazard): number =>
  h.kind === 'sweeper' ? 0 : h.y + (h.kind === 'stone' ? 6 : h.r * 0.4);

const WHITE: Palette = {
  cloth: '#ffffff',
  light: '#ffffff',
  trim: '#ffffff',
  pants: '#f4ead2',
  skin: '#ffffff',
  metal: '#ffffff',
  hair: '#f4ead2',
  wood: '#f4ead2',
};

export class Scene {
  readonly fx = new Effects();
  /** Banners and confetti that belong to the screen, not the sand. */
  readonly overlay = new Effects();
  readonly camera = new Camera();
  readonly moments = new Moments();
  /** Close in on the fighters; off while menus are up. */
  follow = false;
  private readonly shake = new Shake(9, 0.01);
  private readonly backdrop = new Backdrop();
  private readonly actors = new Map<number, Actor>();
  private readonly pose = new Float32Array(SIZE);
  private readonly stance: Stance = {
    face: 0,
    lift: 0,
    extend: 0,
    lying: false,
  };
  private readonly order: Fighter[] = [];
  private props: Hazard[] = [];
  private propsOf: Hazard[] | null = null;
  private punch = 0;
  private punchX = CX;
  private punchY = CY;
  time = 0;
  /** The player's chosen colour set. */
  colours = 0;
  /** Where the last fighter to fall fell, and when. */
  private felled = { x: CX, y: CY, at: -9 };
  private cheered = 0;
  private cheeredAt = 0;
  private bannerAt = -9;
  private bannerRow = 0;

  reset(): void {
    this.actors.clear();
    this.fx.clear();
    this.overlay.clear();
    this.moments.clear();
    this.felled.at = -9;
    this.camera.reset();
    this.shake.reset();
    this.punch = 0;
    this.cheered = 0;
    this.cheeredAt = 0;
    this.bannerAt = -9;
  }

  private actor(f: Fighter): Actor {
    let a = this.actors.get(f.id);
    if (!a) {
      const c = f.boss ? undefined : CLOTH[f.kind];
      const cloth = c ? new Float32Array(c.points * 3) : null;
      if (cloth && c) {
        for (let i = 0; i < c.points; i++) {
          cloth.set([f.x - i * c.seg, f.y, c.z], i * 3);
        }
      }
      a = {
        phase: 0,
        lastX: f.x,
        lastY: f.y,
        cloth,
        screen: c ? new Float32Array(c.points * 2) : null,
        ghosts: [],
        gone: 0,
      };
      this.actors.set(f.id, a);
    }
    return a;
  }

  private drape(f: Fighter, a: Actor, dt: number): void {
    const c = CLOTH[f.kind];
    if (!a.cloth || !a.screen || !c) return;
    const p = a.cloth;
    const down = f.state === 'ko' || f.state === 'down';
    const back = down ? 26 : 6;
    p[0] = f.x - Math.cos(f.face) * back * f.scale;
    p[1] = f.y - Math.sin(f.face) * back * f.scale;
    p[2] = (down ? 6 : c.z) * BODY;
    const wind = Math.sin(idleTime(this.time) * 2.3 + f.id) * 9;
    for (let i = 3; i < p.length; i += 3) {
      p[i] += (wind - Math.cos(f.face) * 16) * dt;
      p[i + 1] -= Math.sin(f.face) * 16 * dt;
      p[i + 2] = Math.max(5, p[i + 2] - 46 * dt);
      const dx = p[i] - p[i - 3];
      const dy = p[i + 1] - p[i - 2];
      const dz = p[i + 2] - p[i - 1];
      const d = Math.hypot(dx, dy, dz);
      if (d > c.seg) {
        const k = c.seg / d;
        p[i] = p[i - 3] + dx * k;
        p[i + 1] = p[i - 2] + dy * k;
        p[i + 2] = p[i - 1] + dz * k;
      }
    }
    for (let i = 0; i < a.screen.length / 2; i++) {
      a.screen[i * 2] = sx(p[i * 3]);
      a.screen[i * 2 + 1] = sy(p[i * 3 + 1]) - p[i * 3 + 2];
    }
  }

  update(dt: number, w: World): void {
    this.time += dt;
    this.shake.update(dt);
    this.fx.update(dt);
    this.overlay.update(dt);
    this.moments.update(dt);
    this.camera.update(dt, w, this.follow);
    this.punch = Math.max(0, this.punch - dt * 5);
    for (const f of w.fighters) {
      const a = this.actor(f);
      const moved = Math.hypot(f.x - a.lastX, f.y - a.lastY);
      if (f.state === 'free' && moved < 20) {
        const before = a.phase;
        a.phase += moved * 0.13;
        if (
          moved > 1 &&
          Math.floor(before / Math.PI) !== Math.floor(a.phase / Math.PI)
        ) {
          this.fx.dust(sx(f.x), sy(f.y) + 1, 1, 0.5);
        }
      }
      a.lastX = f.x;
      a.lastY = f.y;
      if (f.state === 'dodge') {
        a.ghosts.push(f.x, f.y);
        if (a.ghosts.length > 10) a.ghosts.splice(0, 2);
      } else if (a.ghosts.length) a.ghosts.splice(0, 2);
      a.gone = f.state === 'ko' ? a.gone + dt : 0;
      if (f.burn > 0 && Math.random() < dt * 14 && alive(f)) {
        this.fx.sparks(sx(f.x), sy(f.y) - 26, -Math.PI / 2, 1, '#ff9a4d');
      }
      this.drape(f, a, dt);
    }
  }

  private hit(x: number, y: number, strength: number): void {
    const { reducedMotion, screenShake } = getPlayerSettings();
    if (reducedMotion || !screenShake) return;
    this.punch = Math.min(1, strength);
    this.punchX = x;
    this.punchY = y;
  }

  /** Banners that arrive together take a line each instead of piling up. */
  private announce(
    text: string,
    color: string,
    size: number,
    life: number
  ): void {
    this.bannerRow =
      this.time - this.bannerAt < 1.4 ? (this.bannerRow + 1) % 3 : 0;
    this.bannerAt = this.time;
    // Under the readouts, clear of the top of the fight.
    const from = upright() ? view.top + 96 : 166;
    const y = from + this.bannerRow * (upright() ? 52 : 36);
    this.overlay.say(text, 400, y, color, upright() ? size + 12 : size, life);
  }

  private paletteOf(f: Fighter): Palette {
    return f.isPlayer
      ? playerPalette(f.kind, this.colours)
      : rivalPalette(f.kind, f.variant, f.boss);
  }

  /** Where a word about a fighter goes: over the head and whatever sits on it. */
  private crown(f: Fighter | undefined, y: number): number {
    const over = f?.boss ? 42 : 22;
    const top = sy(y) - 92 * (f?.scale ?? 1) - over;
    // Never up under the readouts, however near the back wall.
    return this.follow ? Math.max(top, this.camera.viewY(view.top + 14)) : top;
  }

  /** Visual answers to what just happened. */
  react(e: SimEvent, w: World): void {
    const fx = this.fx;
    const find = (id: number) => w.fighters.find(f => f.id === id);
    const me = w.fighters.find(f => f.isPlayer);
    switch (e.t) {
      case 'hit': {
        const x = sx(e.x);
        const y = sy(e.y) - 30;
        const victim = find(e.to);
        fx.star(x, y, e.heavy ? 26 : 16);
        fx.sparks(x, y, e.angle, e.heavy ? 14 : 7);
        fx.dust(sx(e.x), sy(e.y), e.heavy ? 6 : 2);
        if (victim) {
          fx.paint(x, y, this.paletteOf(victim).cloth, e.heavy ? 8 : 3);
        }
        const mine = find(e.by)?.isPlayer;
        const atMe = victim?.isPlayer;
        if ((e.heavy || e.script) && (mine || atMe)) {
          this.moments.burst('blow', x, y, atMe ? '#ff9aa2' : '#ffe9a8');
          this.hit(x, y, 0.8);
        }
        if (mine) {
          fx.say(
            `${Math.max(1, Math.round(e.dmg))}`,
            x + 24,
            this.crown(victim, e.y),
            CREAM,
            e.heavy ? 22 : 17,
            0.55
          );
          if (e.sweet) {
            fx.say('SWEET', x, this.crown(victim, e.y) - 24, '#7fe0d2', 17);
          }
        }
        if (atMe) {
          this.shake.add(e.heavy ? 0.55 : 0.32);
          const over = this.crown(victim, e.y);
          fx.say(`${Math.round(e.dmg)}`, x - 26, over, '#ff6b6b', 19, 0.6);
        } else if (mine && e.heavy) this.shake.add(0.3);
        break;
      }
      case 'block': {
        const x = sx(e.x);
        const y = sy(e.y) - 30;
        fx.sparks(x, y, Math.PI, 8, '#bcd0ff');
        fx.sparks(x, y, 0, 8, '#bcd0ff');
        fx.star(x, y, 18, '#bcd0ff');
        if (e.player) {
          fx.say('BLOCKED', x, this.crown(me, e.y), '#bcd0ff', 20, 0.7);
          this.shake.add(0.18);
        }
        break;
      }
      case 'break': {
        const x = sx(e.x);
        const y = sy(e.y) - 34;
        fx.ring(x, y, 70, '#ffd9a0');
        fx.sparks(x, y, -Math.PI / 2, 16);
        if (e.player) {
          fx.say('GUARD BROKEN', x, this.crown(me, e.y), '#ffd9a0', 20, 0.9);
          this.shake.add(0.4);
          this.hit(x, y, 1);
        }
        break;
      }
      case 'banner':
        this.announce(
          e.text,
          { cream: CREAM, red: '#ff9aa2', teal: '#8fe3d8', rose: '#ffc2e0' }[
            e.tone
          ],
          30,
          2
        );
        break;
      case 'phase':
        fx.ring(sx(e.x), sy(e.y), 160, '#ff9aa2');
        fx.dust(sx(e.x), sy(e.y), 30, 3);
        this.shake.add(0.7);
        break;
      case 'trapped':
        break;
      case 'parry': {
        const x = sx(e.x);
        const y = sy(e.y) - 32;
        fx.star(x, y, 40);
        fx.ring(x, y, 62);
        fx.sparks(x, y, 0, 10);
        fx.sparks(x, y, Math.PI, 10);
        if (e.player) {
          fx.say('PARRY!', x, this.crown(me, e.y) - 10, '#dbe6ff', 32, 0.9);
          this.moments.burst('clash', x, y, '#eaf1ff');
          this.shake.add(0.3);
          this.hit(x, y, 1);
        }
        break;
      }
      case 'dodge':
        fx.dust(sx(e.x), sy(e.y), 5);
        break;
      case 'perfect':
        if (e.player) {
          fx.say('PERFECT', sx(e.x), this.crown(me, e.y), '#7fe0d2', 17);
          fx.ring(sx(e.x), sy(e.y), 46, '#7fe0d2');
        }
        break;
      case 'stagger':
        fx.ring(sx(e.x), sy(e.y) - 44, 34);
        break;
      case 'down':
        fx.dust(sx(e.x), sy(e.y), 10, 1.5);
        break;
      case 'ko': {
        const x = sx(e.x);
        const y = sy(e.y);
        const victim = find(e.id);
        const color = victim ? this.paletteOf(victim).cloth : CREAM;
        fx.splat(x, y, color);
        fx.paint(x, y - 30, color, 24);
        fx.star(x, y - 30, 34);
        fx.dust(x, y, 14, 2);
        this.overlay.confetti(400, view.top - 26, 26, ARENAS[w.arena].crowd);
        fx.say(
          e.byPlayer ? 'FELLED' : 'OUT',
          x,
          this.crown(victim, e.y),
          e.byPlayer ? CREAM : '#e9d6ff',
          e.byPlayer ? 24 : 17,
          1
        );
        if (e.byPlayer || e.player) {
          this.moments.burst('fall', x, y, '#f4535f');
          this.shake.add(0.55);
          this.hit(x, y, 1);
        }
        this.felled = { x, y, at: this.time };
        break;
      }
      case 'wall':
        fx.dust(sx(e.x), sy(e.y), 12, 1.6);
        fx.sparks(sx(e.x), sy(e.y) - 24, -Math.PI / 2, 9);
        if (e.player) {
          fx.say('SLAM', sx(e.x), this.crown(me, e.y), '#ffd9a0', 18);
          this.shake.add(0.35);
        }
        break;
      case 'script': {
        const f = find(e.id);
        fx.ring(sx(e.x), sy(e.y), 55);
        if (f?.script && (f.isPlayer || f.boss)) {
          this.moments.name(
            f.script.name,
            f.kind,
            this.paletteOf(f),
            f.boss ?? null
          );
          fx.ring(sx(e.x), sy(e.y), 120, '#ffe9a8');
          this.hit(sx(e.x), sy(e.y) - 40, 0.7);
        }
        // Your own and a champion's are named across the readouts instead.
        if (f?.script && !f.isPlayer && !f.boss) {
          fx.say(
            f.script.name.toUpperCase(),
            sx(e.x),
            sy(e.y) - 92 * f.scale,
            '#ff9aa2',
            17,
            1
          );
        }
        break;
      }
      case 'strike':
        fx.ring(sx(e.x), sy(e.y), e.r);
        fx.dust(sx(e.x), sy(e.y), 8, Math.max(1, e.r / 50));
        if (e.r > 90) this.shake.add(0.3);
        break;
      case 'charge':
        fx.dust(sx(e.x), sy(e.y), 6);
        break;
      case 'taunt':
        if (e.player) {
          this.overlay.confetti(400, view.top - 6, 34, ARENAS[w.arena].crowd);
          fx.say('HA!', sx(e.x) + 26, this.crown(me, e.y), CREAM, 18);
        }
        break;
      case 'hazard':
        if (e.kind === 'spikes') fx.dust(sx(e.x), sy(e.y), 8, 1.4);
        if (e.kind === 'vent') {
          fx.sparks(sx(e.x), sy(e.y) - 10, -Math.PI / 2, 8, '#ff9a4d');
        }
        if (e.kind === 'stone') this.shake.add(0.2);
        break;
      case 'gift':
        fx.star(sx(e.x), sy(e.y) - 14, 22, '#c9ffd8');
        fx.ring(sx(e.x), sy(e.y), 34, '#c9ffd8');
        break;
      case 'ring':
        this.announce('THE RING CLOSES', '#ffd9a0', 28, 1.8);
        break;
      case 'favour':
        // Favour flickers round its thresholds: say each rise once a while.
        if (e.level <= this.cheered && this.time - this.cheeredAt < 12) break;
        this.cheered = e.level;
        this.cheeredAt = this.time;
        this.announce(
          ['', 'THE CROWD STIRS', 'THE CROWD ROARS', 'LEGENDARY'][e.level],
          '#ffc2e0',
          20 + e.level * 2,
          1.4
        );
        this.overlay.confetti(
          400,
          view.top - 26,
          18 * e.level,
          ARENAS[w.arena].crowd
        );
        break;
      case 'swing':
        break;
    }
  }

  /** The bout is decided: stamp it, if somebody has just gone down. */
  finish(): void {
    if (this.time - this.felled.at > 0.5) return;
    // The stamp has the floor: no other word is left under it.
    this.overlay.hush();
    this.fx.hush();
    this.moments.stamp('K.O.!');
  }

  private figure(f: Fighter, a: Actor): Figure {
    return {
      kind: f.kind,
      x: f.x,
      y: f.y,
      scale: f.scale,
      palette:
        f.flash > 0.08 && getPlayerSettings().flashes
          ? WHITE
          : this.paletteOf(f),
      silhouette: null,
      grow: 0,
      trail: a.screen,
      crest: f.boss ? BOSSES[f.boss].crest : null,
    };
  }

  private shadow(ctx: CanvasRenderingContext2D, f: Fighter, lift: number) {
    const r = f.radius * 1.35 * (1 - Math.min(0.55, lift / 160));
    ctx.beginPath();
    ctx.ellipse(sx(f.x), sy(f.y) + 1, r, r * 0.55, 0, 0, TAU);
    ctx.fillStyle = 'rgba(48, 22, 44, 0.3)';
    ctx.fill();
  }

  private fighter(ctx: CanvasRenderingContext2D, f: Fighter): void {
    const a = this.actor(f);
    if (f.state === 'ko' && a.gone > 3.2) return;
    animate(f, a.phase, idleTime(this.time), this.pose, this.stance);
    const fig = this.figure(f, a);
    if (f.state === 'ko') {
      ctx.globalAlpha = Math.max(0, Math.min(1, (3.2 - a.gone) / 0.9));
    }
    // A mirage throws no shadow: that is how it is told apart.
    if (!f.image) this.shadow(ctx, f, this.stance.lift);
    // Ghosts trail a dodge.
    for (let i = 0; i < a.ghosts.length - 2; i += 4) {
      fig.x = a.ghosts[i];
      fig.y = a.ghosts[i + 1];
      fig.silhouette = f.isPlayer ? CREAM : '#6d5a80';
      ctx.globalAlpha = 0.22;
      drawFigure(ctx, fig, this.pose, this.stance);
    }
    fig.x = f.x;
    fig.y = f.y;
    if (f.state !== 'ko') ctx.globalAlpha = 1;
    if (f.image) {
      ctx.globalAlpha = 0.72 + Math.sin(idleTime(this.time) * 9 + f.id) * 0.12;
    }
    if (f.isPlayer && alive(f)) {
      // The halo: nothing else on the sand is outlined in cream.
      fig.silhouette = CREAM;
      fig.grow = 5.5;
      drawFigure(ctx, fig, this.pose, this.stance);
    } else if ((f.riposte > 0 || f.boss || f.enraged) && !f.image) {
      fig.silhouette = f.boss || f.enraged ? '#ff8f9c' : '#bcd0ff';
      fig.grow = f.boss ? 4 : 5;
      drawFigure(ctx, fig, this.pose, this.stance);
    }
    fig.silhouette = null;
    fig.grow = 0;
    if (f.invuln > 0 && f.state === 'getup') {
      ctx.globalAlpha = blink(
        Math.floor(this.time * 16) % 2 ? 0.45 : 0.85,
        0.65
      );
    }
    drawFigure(ctx, fig, this.pose, this.stance);
    ctx.globalAlpha = 1;
    if (alive(f)) drawSwipe(ctx, f, this.paletteOf(f).light);
    if (f.state === 'guard') drawGuard(ctx, f);
  }

  /**
   * Draw order, far to near. The fallen lie under everyone, and your own
   * fighter is drawn over anybody they overlap, so they are never lost.
   */
  private arrange(w: World): void {
    this.order.length = 0;
    for (const f of w.fighters) this.order.push(f);
    const flat = (f: Fighter) =>
      f.state === 'ko' || f.state === 'down' ? f.y - 60 : f.y;
    const me = w.fighters.find(f => f.isPlayer);
    let mine = me ? flat(me) : 0;
    if (me && alive(me)) {
      for (const f of w.fighters) {
        if (
          f !== me &&
          Math.abs(f.y - me.y) * SQUASH < 74 * f.scale &&
          Math.abs(f.x - me.x) < 34 * f.scale + 14
        ) {
          mine = Math.max(mine, flat(f) + 0.1);
        }
      }
    }
    this.order.sort(
      (a, b) => (a === me ? mine : flat(a)) - (b === me ? mine : flat(b))
    );
  }

  /** Bars, names, moods and the player's arrow, above every body. */
  private overhead(ctx: CanvasRenderingContext2D, w: World): void {
    ctx.textAlign = 'center';
    ctx.lineCap = 'round';
    const { highContrast } = getPlayerSettings();
    // One on one, the large bar at the top says it all.
    const duel =
      w.fighters.filter(f => !f.isPlayer && !f.image && alive(f)).length === 1;
    for (const f of w.fighters) {
      if (!alive(f)) continue;
      const x = sx(f.x);
      const top = sy(f.y) - 92 * f.scale;
      if (f.state === 'stagger') {
        for (let i = 0; i < 3; i++) {
          const t = idleTime(this.time) * 6 + (i / 3) * TAU;
          this.spark(ctx, x + Math.cos(t) * 17, top + 14 + Math.sin(t) * 6);
        }
      }
      if (f.isPlayer) {
        const bob = Math.sin(idleTime(this.time) * 5) * 2.5;
        ctx.beginPath();
        ctx.moveTo(x - 9, top - 6 + bob);
        ctx.lineTo(x, top + 4 + bob);
        ctx.lineTo(x + 9, top - 6 + bob);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 7;
        ctx.stroke();
        ctx.strokeStyle = CREAM;
        ctx.lineWidth = 3.6;
        ctx.stroke();
        continue;
      }
      if (!f.boss && f.hp < f.maxHp && !(duel && !f.image)) {
        const wide = 38;
        // Clear of helmets and raised hammers, but not up into the readouts.
        const y = Math.max(top - 18 * f.scale, this.camera.viewY(view.top + 8));
        ctx.fillStyle = INK;
        ctx.fillRect(x - wide / 2 - 1.5, y - 1.5, wide + 3, 7);
        ctx.fillStyle = '#6a4a62';
        ctx.fillRect(x - wide / 2, y, wide, 4);
        ctx.fillStyle = '#ff8a80';
        ctx.fillRect(x - wide / 2, y, (wide * f.hp) / f.maxHp, 4);
      }
      // Names only while fighting; menus and cards label themselves.
      const label = f.image
        ? ''
        : f.boss
          ? f.state !== 'down'
            ? BOSSES[f.boss].name
            : ''
          : (f.mark ?? (w.lockedId === f.id ? f.name : ''));
      if (this.follow && label) {
        ctx.font = sansFont(17, 800);
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = INK;
        // Never up under the readouts, however near the back wall.
        const high = Math.max(top - 8, this.camera.viewY(view.top + 20));
        ctx.strokeText(label, x, high);
        ctx.fillStyle = CREAM;
        ctx.fillText(label, x, high);
      }
      const mood = f.ai?.emote;
      if (mood && mood !== 'none') this.emote(ctx, mood, x + 24, top + 8);
      // A blow that cannot be blocked. A champion's is told by its red floor
      // mark, so high contrast gives it the sign too.
      if (
        (!f.boss || highContrast) &&
        f.state === 'attack' &&
        f.move?.unblockable &&
        f.t < f.move.startup * f.windup
      ) {
        this.danger(ctx, x, top - 14);
      }
      if (
        highContrast &&
        f.state === 'script' &&
        f.script?.strikes.some(
          s => s.hit.unblockable && f.t < s.at && f.t >= s.at - (s.warn ?? 0)
        )
      ) {
        this.danger(ctx, x, top - 14);
      }
      if (f.state === 'charge' && f.charge > KITS[f.kind].charge * 0.9) {
        this.danger(ctx, x, top - 14);
      }
    }
  }

  private spark(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU - Math.PI / 2;
      const r = i % 2 ? 2.2 : 5.5;
      ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fillStyle = CREAM;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fill();
  }

  private danger(ctx: CanvasRenderingContext2D, x: number, y: number): void {
    ctx.beginPath();
    ctx.moveTo(x, y - 14);
    ctx.lineTo(x + 12, y + 7);
    ctx.lineTo(x - 12, y + 7);
    ctx.closePath();
    ctx.fillStyle = '#e8323f';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fill();
    ctx.fillStyle = CREAM;
    ctx.fillRect(x - 1.8, y - 7, 3.6, 8);
    ctx.fillRect(x - 1.8, y + 2.5, 3.6, 3);
  }

  private emote(
    ctx: CanvasRenderingContext2D,
    mood: 'alert' | 'scared' | 'angry' | 'glee',
    x: number,
    y: number
  ): void {
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, TAU);
    ctx.fillStyle = CREAM;
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.lineWidth = 2.8;
    if (mood === 'alert') {
      ctx.fillStyle = INK;
      ctx.fillRect(x - 1.7, y - 6, 3.4, 8);
      ctx.fillRect(x - 1.7, y + 3.5, 3.4, 3);
    } else if (mood === 'scared') {
      ctx.beginPath();
      ctx.moveTo(x, y - 7);
      ctx.quadraticCurveTo(x + 7, y + 6, x, y + 6);
      ctx.quadraticCurveTo(x - 7, y + 6, x, y - 7);
      ctx.fillStyle = '#4b92c9';
      ctx.fill();
    } else if (mood === 'angry') {
      ctx.strokeStyle = '#d02f3d';
      for (const [dx, dy] of [
        [-1, -1],
        [1, -1],
        [-1, 1],
        [1, 1],
      ]) {
        ctx.beginPath();
        ctx.moveTo(x + dx * 7, y + dy * 2);
        ctx.quadraticCurveTo(x + dx * 2, y + dy * 2, x + dx * 2, y + dy * 7);
        ctx.stroke();
      }
    } else {
      this.spark(ctx, x, y);
    }
  }

  private markers(ctx: CanvasRenderingContext2D, w: World): void {
    for (const f of w.fighters) {
      if (!alive(f)) continue;
      const x = sx(f.x);
      const y = sy(f.y) + 1;
      if (f.isPlayer) {
        const r = 24 + Math.sin(idleTime(this.time) * 5) * 1.5;
        for (const [width, color] of [
          [7, INK],
          [4, CREAM],
          [1.4, '#2fb5a6'],
        ] as const) {
          ctx.beginPath();
          ctx.ellipse(x, y, r, r * SQUASH, 0, 0, TAU);
          ctx.strokeStyle = color;
          ctx.lineWidth = width;
          ctx.stroke();
        }
        // Which way you will swing.
        const fx = x + Math.cos(f.face) * (r + 9);
        const fy = y + Math.sin(f.face) * (r + 9) * SQUASH;
        ctx.beginPath();
        ctx.moveTo(fx + Math.cos(f.face) * 7, fy + Math.sin(f.face) * 5);
        ctx.lineTo(
          fx + Math.cos(f.face + 2.3) * 6,
          fy + Math.sin(f.face + 2.3) * 4
        );
        ctx.lineTo(
          fx + Math.cos(f.face - 2.3) * 6,
          fy + Math.sin(f.face - 2.3) * 4
        );
        ctx.closePath();
        ctx.fillStyle = CREAM;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fill();
      } else if (w.lockedId === f.id) {
        const r = f.radius * 1.75;
        const spin = idleTime(this.time) * 1.8;
        ctx.strokeStyle = '#2a1a30';
        for (const [width, color] of [
          [6, INK],
          [3, '#ff9aa2'],
        ] as const) {
          ctx.strokeStyle = color;
          ctx.lineWidth = width;
          for (let i = 0; i < 4; i++) {
            const a = spin + (i / 4) * TAU;
            ctx.beginPath();
            ctx.ellipse(x, y, r, r * SQUASH, 0, a, a + 0.6);
            ctx.stroke();
          }
        }
      }
    }
  }

  /** Points at rivals the camera has left outside the frame. */
  private arrows(ctx: CanvasRenderingContext2D, w: World): void {
    const cam = this.camera;
    for (const f of w.fighters) {
      if (f.isPlayer || !alive(f) || f.image) continue;
      const x = cam.screenX(sx(f.x));
      const y = cam.screenY(sy(f.y) - 36);
      const low = view.bottom + 34;
      // The upright readouts run the full width, so nothing shows behind them.
      const high = upright() ? view.top : view.top - 26;
      if (x > 8 && x < 792 && y > high && y < low) continue;
      const ex = Math.max(24, Math.min(776, x));
      const ey = Math.max(view.top + 12, Math.min(view.bottom - 8, y));
      const a = Math.atan2(y - ey, x - ex);
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(16, 0);
      ctx.lineTo(-10, -12);
      ctx.lineTo(-4, 0);
      ctx.lineTo(-10, 12);
      ctx.closePath();
      ctx.fillStyle = f.boss ? '#ff9aa2' : CREAM;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.fill();
      ctx.restore();
    }
  }

  /** High contrast: rings you, brackets what can hurt, dashes what helps. */
  private outline(ctx: CanvasRenderingContext2D, w: World): void {
    if (!getPlayerSettings().highContrast) return;
    // Mirages are bracketed like anyone else, or the outline would give them up.
    for (const f of w.fighters) {
      if (!alive(f)) continue;
      const tall = 82 * f.scale;
      mark(
        ctx,
        f.isPlayer ? 'player' : 'danger',
        sx(f.x),
        sy(f.y) - tall * 0.45,
        25 * f.scale,
        tall * 0.58
      );
    }
    for (const h of w.hazards) {
      if (h.kind === 'sweeper') {
        for (const a of [h.angle, h.angle + Math.PI]) {
          mark(
            ctx,
            'danger',
            CX + Math.cos(a) * h.r,
            CY + Math.sin(a) * h.r * SQUASH - 20,
            16
          );
        }
        continue;
      }
      const phase = hazardPhase(h);
      if (phase === 'idle') continue;
      if (h.kind === 'stone') {
        if (phase === 'on') {
          mark(ctx, 'danger', sx(h.x), sy(h.y) - h.r * 0.82, h.r + 4);
        }
        continue;
      }
      mark(ctx, 'danger', sx(h.x), sy(h.y), h.r + 8, (h.r + 8) * SQUASH);
    }
    for (const g of w.gifts) {
      const height = Math.max(0, g.fall) * 190;
      mark(ctx, 'pickup', sx(g.x), sy(g.y) - height - 12, 19, 23);
    }
    if (w.relic) mark(ctx, 'pickup', sx(w.relic.x), sy(w.relic.y) - 24, 24, 32);
  }

  draw(ctx: CanvasRenderingContext2D, w: World): void {
    const settings = getPlayerSettings();
    const still = settings.reducedMotion;
    // Traps, banners and badges keep time only for show.
    const idle = idleTime(this.time);
    ctx.save();
    this.shake.apply(ctx);
    this.camera.apply(ctx);
    if (this.punch > 0 && !still && settings.screenShake) {
      const z = 1 + this.punch * 0.028;
      ctx.translate(this.punchX, this.punchY);
      ctx.scale(z, z);
      ctx.translate(-this.punchX, -this.punchY);
    }
    this.backdrop.draw(ctx, w.arena, this.time, w.favour / 100, still);
    this.fx.drawDecals(ctx);
    dimScenery(ctx, 0, 0, 800, view.height, 0.42);
    drawRing(ctx, w);
    for (const h of w.hazards) drawHazardFloor(ctx, h, idle);
    if (w.relic) drawRelic(ctx, w.relic, idle);
    drawTelegraphs(ctx, w);
    for (const f of w.fighters) if (alive(f)) drawBadges(ctx, f, idle);
    this.moments.drawGround(ctx);
    this.markers(ctx, w);
    for (const h of w.hazards) drawHazardTop(ctx, h, idle, false);

    // Gifts lie on the sand; standing traps sort in among the fighters.
    for (const g of w.gifts) drawGift(ctx, g, idle);
    if (this.propsOf !== w.hazards || this.props.length !== w.hazards.length) {
      this.propsOf = w.hazards;
      this.props = [...w.hazards].sort((a, b) => depth(a) - depth(b));
    }
    this.arrange(w);
    let next = 0;
    for (const f of this.order) {
      while (next < this.props.length && depth(this.props[next]) < f.y) {
        drawHazardTop(ctx, this.props[next++], idle, true);
      }
      this.fighter(ctx, f);
    }
    while (next < this.props.length) {
      drawHazardTop(ctx, this.props[next++], idle, true);
    }

    this.fx.draw(ctx);
    this.moments.drawBursts(ctx);
    this.outline(ctx, w);
    this.overhead(ctx, w);
    this.fx.drawCallouts(ctx);
    ctx.restore();
    if (this.follow) this.arrows(ctx, w);
    this.overlay.draw(ctx);
    this.overlay.drawCallouts(ctx);
  }
}
