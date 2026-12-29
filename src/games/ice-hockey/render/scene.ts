// Composes a match: harbour, crowd, ice, scratches, players and effects.

import { createRng } from '@/games/shared/fx/juice';
import { getPlayerSettings } from '@/lib/playerSettings';
import type { Team } from '../content/teams';
import { CX, CY, dist, targetGoalX } from '../sim/rink';
import type { Match, MatchEvent, Skater } from '../sim/types';
import { Effects } from './effects';
import { drawRipples, paintCrowd, paintHarbour } from './harbour';
import { ICE_PAD, paintIce, Scratches } from './ice';
import { INK, jerseys, type Ctx, type Jersey } from './kit';
import { drawGoalie, drawPuck, drawSkater } from './players';
import { Camera, WORLD, type View } from './view';

interface Trail {
  x: number;
  y: number;
  foot: number;
  breath: number;
}

export interface SceneOptions {
  /** Draw the marker under the driven skater. */
  marker: boolean;
}

export class Scene {
  readonly effects: Effects;
  readonly jersey: [Jersey, Jersey];
  private readonly harbour: HTMLCanvasElement | null;
  private readonly crowd: Array<HTMLCanvasElement | null>;
  private readonly ice: HTMLCanvasElement | null;
  private readonly scratches = new Scratches();
  private readonly camera = new Camera();
  private readonly trails: Trail[] = [];
  private readonly rng: () => number;
  private excitement = 0;
  private roar = 0;
  private time = 0;
  view: View = this.camera.view;

  constructor(home: Team, away: Team) {
    this.rng = createRng(9127);
    this.effects = new Effects(this.rng);
    this.jersey = jerseys(home, away);
    this.harbour = paintHarbour(home, away);
    this.crowd = [
      paintCrowd(home, 0),
      paintCrowd(home, 1),
      paintCrowd(home, 2),
    ];
    this.ice = paintIce(home);
  }

  /** Seconds the scene has been running, for pulses. */
  get clock(): number {
    return this.time;
  }

  /** 0 to 1: how loud the stands should be right now. */
  get buzz(): number {
    return Math.max(this.excitement, this.roar > 0 ? 1 : 0);
  }

  react(e: MatchEvent, m: Match): void {
    const fx = this.effects;
    switch (e.type) {
      case 'spray':
        fx.spray(e.x, e.y, e.dx, e.dy);
        break;
      case 'board':
        if (e.speed > 180) fx.spray(e.x, e.y, 0, 0, 7);
        if (e.speed > 320) fx.shake.add(0.16);
        break;
      case 'post':
        fx.spark(e.x, e.y);
        fx.shake.add(0.2);
        break;
      case 'shot':
        fx.spark(e.x, e.y, '#ffffff');
        fx.spray(e.x, e.y, 0, 0, 6);
        if (e.power > 0.8) fx.shake.add(0.14);
        break;
      case 'periodEnd':
        this.scratches.flood();
        break;
      case 'save':
        fx.spray(e.x, e.y, 0, 0, 12);
        fx.shake.add(0.2);
        this.excitement = 1;
        break;
      case 'block':
      case 'tip':
        fx.spark(e.x, e.y);
        break;
      case 'check':
        fx.spray(e.x, e.y, 0, 0, 18);
        fx.spark(e.x, e.y);
        fx.shake.add(0.18 + e.power * 0.28);
        this.excitement = Math.max(this.excitement, 0.6);
        break;
      case 'goal': {
        const team = m.teams[e.goal.side].team;
        const x = targetGoalX(e.goal.side);
        fx.goalLamp(e.goal.side === 0 ? 1 : 0);
        fx.confetti(x, CY, [team.primary, team.secondary, '#ffffff']);
        this.roar = 3.4;
        break;
      }
      default:
        break;
    }
  }

  update(dt: number, m: Match, close: boolean, replay = false): void {
    this.time += dt;
    this.effects.update(dt);
    this.roar = Math.max(0, this.roar - dt);

    // The crowd leans in as the puck nears a net.
    const near = Math.abs(m.puck.x - CX) / CX;
    const target = m.phase === 'play' ? Math.max(0, near - 0.3) : 0.1;
    this.excitement += (target - this.excitement) * Math.min(1, dt * 2);

    const focus = m.phase === 'faceoff' ? m.faceoff.x : m.puck.x;
    this.view = this.camera.update(dt, close, focus, replay ? m.puck : null);

    for (const s of m.skaters) this.trail(s, dt, m);
  }

  private trail(s: Skater, dt: number, m: Match): void {
    let t = this.trails[s.id];
    if (!t) {
      t = this.trails[s.id] = {
        x: s.x,
        y: s.y,
        foot: 1,
        breath: this.rng() * 1.4,
      };
    }
    const moved = dist(t.x, t.y, s.x, s.y);
    if (!s.active) {
      t.x = s.x;
      t.y = s.y;
      return;
    }
    if (moved > 3.5) {
      t.foot = Math.sin(s.stride * 4.2) >= 0 ? 1 : -1;
      this.scratches.cut(t.x, t.y, s.x, s.y, t.foot, s.braking > 0);
      t.x = s.x;
      t.y = s.y;
    }
    t.breath -= dt * (s.sprinting || s.stamina < 40 ? 2.1 : 1);
    if (t.breath <= 0 && m.phase !== 'over') {
      t.breath = 1.1 + this.rng() * 0.5;
      this.effects.fog(s.x, s.y, Math.cos(s.heading), Math.sin(s.heading));
    }
  }

  /** A new match on fresh ice. */
  reset(): void {
    this.scratches.clear();
    this.effects.clear();
    this.trails.length = 0;
    this.roar = this.excitement = 0;
  }

  draw(ctx: Ctx, m: Match, options: SceneOptions): void {
    const view = this.view;
    const { shake } = this.effects;
    ctx.save();
    ctx.fillStyle = INK.night;
    ctx.fillRect(0, 0, 800, 600);
    shake.apply(ctx);
    ctx.translate(view.tx, view.ty);
    ctx.scale(view.zoom, view.zoom);

    // The harbour is painted in picture space, hung at its rink offset.
    if (this.harbour)
      ctx.drawImage(this.harbour, WORLD.x, WORLD.y, WORLD.w, WORLD.h);
    if (!getPlayerSettings().reducedMotion) {
      ctx.save();
      ctx.translate(WORLD.x, WORLD.y);
      drawRipples(ctx, this.time);
      ctx.restore();
    }
    this.drawCrowd(ctx);

    if (this.ice) {
      ctx.drawImage(
        this.ice,
        -ICE_PAD,
        -ICE_PAD,
        this.ice.width / 2,
        this.ice.height / 2
      );
    }
    this.scratches.draw(ctx);
    this.effects.drawLamps(ctx);

    if (options.marker) this.drawUnderMarkers(ctx, m);
    this.drawPlayers(ctx, m);
    this.effects.draw(ctx);
    ctx.restore();
  }

  private drawCrowd(ctx: Ctx): void {
    const lively = this.roar > 0 || this.excitement > 0.55;
    const beat = Math.floor(this.time * (this.roar > 0 ? 7 : 2.4)) % 2;
    const frame = this.roar > 0 ? (beat ? 2 : 1) : lively && beat ? 1 : 0;
    const image = this.crowd[frame];
    if (image) ctx.drawImage(image, 0, -38, 740, 26);
  }

  private drawUnderMarkers(ctx: Ctx, m: Match): void {
    const s = m.skaters[m.controlled];
    if (!s || !s.active) return;
    ctx.lineCap = 'round';
    ctx.strokeStyle = INK.outline;
    ctx.lineWidth = 7.5;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 22, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(180, 255, 57, 0.35)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 22, 0, Math.PI * 2);
    ctx.stroke();
    // The bright part of the ring is what is left in the legs.
    const left = Math.max(0.04, s.stamina / 100);
    ctx.strokeStyle = s.stamina < 30 ? '#ffffff' : INK.you;
    ctx.beginPath();
    ctx.arc(s.x, s.y, 22, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2);
    ctx.stroke();
  }

  private drawPlayers(ctx: Ctx, m: Match): void {
    const { puck } = m;
    // Lower on the screen is nearer the floodlit viewer.
    const order: Array<{ y: number; draw: () => void }> = [];
    for (const s of m.skaters) {
      if (s.active) {
        order.push({
          y: s.y,
          draw: () => drawSkater(ctx, s, this.jersey[s.side]),
        });
      }
    }
    for (const g of m.goalies) {
      order.push({
        y: g.y,
        draw: () => drawGoalie(ctx, g, this.jersey[g.side]),
      });
    }
    order.sort((a, b) => a.y - b.y);
    for (const item of order) item.draw();

    if (puck.keeper < 0 || m.phase !== 'play') {
      drawPuck(
        ctx,
        puck.x,
        puck.y,
        puck.owner < 0 ? Math.hypot(puck.vx, puck.vy) : 0,
        puck.vx,
        puck.vy,
        this.time,
        puck.owner < 0 && m.phase === 'play'
      );
    }
    for (const s of m.skaters) {
      if (!s.active && s.y > 424) {
        drawSkater(ctx, s, this.jersey[s.side]);
      }
    }
  }
}
