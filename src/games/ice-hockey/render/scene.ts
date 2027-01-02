// Composes a match: harbour, crowd, ice, scratches, players and effects.

import { mark } from '@/games/shared/fx/comfort';
import { createRng } from '@/games/shared/fx/juice';
import { getPlayerSettings } from '@/lib/playerSettings';
import type { Team } from '../content/teams';
import {
  attackDir,
  CX,
  CY,
  dist,
  RINK_W,
  targetGoalX,
  wrapAngle,
} from '../sim/rink';
import type { Goalie, Match, MatchEvent, Skater } from '../sim/types';
import { Effects } from './effects';
import {
  drawCrowd,
  drawFestoon,
  drawHarbourLife,
  paintCrowd,
  paintFestoon,
  paintHarbour,
} from './harbour';
import { Ground, paintIce } from './ice';
import { INK, jerseys, type Ctx, type Jersey } from './kit';
import {
  drawGoalie,
  drawPuck,
  drawReflection,
  drawSkater,
  type GoaliePose,
  type Pose,
} from './players';
import { drawSnow } from './snow';
import {
  applyView,
  Camera,
  SCENERY,
  unturn,
  type Focus,
  type Point,
  type View,
} from './view';

/** Bodies this close to the puck can bury it. */
const CROWD = 34;

interface Trail {
  x: number;
  y: number;
  foot: number;
  breath: number;
}

/** What a body was doing a moment ago, so it can be drawn moving. */
interface Body extends Pose {
  heading: number;
}

export interface SceneOptions {
  /** Draw the marker under the driven skater. */
  marker: boolean;
  /** A fixed shot in place of the camera's. */
  view?: View;
}

export interface Framing {
  /** 1 shows the whole sheet. */
  zoom: number;
  /** Tight on the puck, for a replay. */
  replay?: boolean;
  /** Who to keep in shot; the driven skater if left out. */
  keep?: Point;
  /** The canvas height; above 600 the rink is turned to run up the screen. */
  height?: number;
}

export class Scene {
  readonly effects: Effects;
  readonly jersey: [Jersey, Jersey];
  private readonly ground: Ground;
  private readonly festoon: HTMLCanvasElement | null;
  private readonly crowd: Array<HTMLCanvasElement | null>;
  private readonly camera = new Camera();
  private readonly trails: Trail[] = [];
  private readonly bodies: Body[] = [];
  private readonly keepers: GoaliePose[] = [
    { down: 0, beaten: false },
    { down: 0, beaten: false },
  ];
  private replaying = false;
  private readonly rng: () => number;
  private sinceSettle = 0;
  private excitement = 0;
  private roar = 0;
  private time = 0;
  view: View = this.camera.view;

  constructor(home: Team, away: Team) {
    this.rng = createRng(9127);
    this.effects = new Effects(this.rng);
    this.jersey = jerseys(home, away);
    this.festoon = paintFestoon();
    this.crowd = [
      paintCrowd(home, 0),
      paintCrowd(home, 1),
      paintCrowd(home, 2),
    ];
    this.ground = new Ground(paintHarbour(home, away), paintIce(home));
  }

  /** Seconds the scene has been running, for pulses. */
  get clock(): number {
    return this.time;
  }

  /** 0 to 1: how loud the stands should be right now. */
  get buzz(): number {
    return Math.max(this.excitement, this.roar > 0 ? 1 : 0);
  }

  /** Start a follow-through on whoever just played the puck. */
  private swing(m: Match, id: number, amount: number): void {
    const body = this.bodies[id];
    if (body && m.skaters[id]) body.follow = amount;
  }

  react(e: MatchEvent, m: Match): void {
    const fx = this.effects;
    switch (e.type) {
      case 'spray':
        fx.spray(e.x, e.y, e.dx, e.dy, 20);
        break;
      case 'pass': {
        let passer = -1;
        let best = 48;
        for (const s of m.skaters) {
          const d = dist(s.x, s.y, e.x, e.y);
          if (s.side === e.side && d < best) {
            best = d;
            passer = s.id;
          }
        }
        if (passer >= 0) this.swing(m, passer, 0.55);
        break;
      }
      case 'board':
        if (e.speed > 180) fx.spray(e.x, e.y, 0, 0, 7);
        if (e.speed > 320) fx.shake.add(0.16);
        break;
      case 'post':
        fx.spark(e.x, e.y);
        fx.shake.add(0.2);
        break;
      case 'shot':
        if (m.puck.shot) this.swing(m, m.puck.shot.shooter, 1);
        fx.spark(e.x, e.y, '#ffffff');
        fx.spray(e.x, e.y, 0, 0, 6);
        if (e.power > 0.8) fx.shake.add(0.14);
        break;
      case 'periodEnd':
        this.ground.flood();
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

  update(dt: number, m: Match, framing: Framing): void {
    this.time += dt;
    this.effects.update(dt);
    if (m.phase === 'play') this.sinceSettle += dt;
    if (this.sinceSettle > 6) {
      this.sinceSettle = 0;
      this.ground.settle();
    }
    this.roar = Math.max(0, this.roar - dt);

    // The crowd leans in as the puck nears a net.
    const near = Math.abs(m.puck.x - CX) / CX;
    const target = m.phase === 'play' ? Math.max(0, near - 0.3) : 0.1;
    this.excitement += (target - this.excitement) * Math.min(1, dt * 2);

    // The replay keeps the match camera when Reduce motion is on: no close-up.
    const height = framing.height ?? 600;
    const keep = framing.keep ?? this.kept(m);
    if (framing.replay && !getPlayerSettings().reducedMotion) {
      this.view = this.camera.close(dt, m.puck, !this.replaying, height);
    } else if (height > 600) {
      this.view = this.camera.upright(
        dt,
        framing.zoom,
        height,
        this.focus(m),
        keep
      );
    } else {
      this.view = this.camera.follow(dt, framing.zoom, this.focus(m), keep);
    }
    this.replaying = !!framing.replay;

    for (const s of m.skaters) {
      this.trail(s, dt, m);
      this.animate(s, dt, m);
    }
    for (const g of m.goalies) this.crouch(g, dt, m);
  }

  private focus(m: Match): Focus {
    const { puck } = m;
    const still = { vx: 0, vy: 0, lead: 0 };
    if (m.phase === 'faceoff') return { ...still, ...m.faceoff };
    if (m.phase === 'goal') {
      // Stay with the man who scored.
      const goal = m.goals[m.goals.length - 1];
      const hero = goal && m.skaters[goal.scorer];
      if (hero) return { ...still, x: hero.x, y: hero.y };
    }
    const carrier = puck.owner >= 0 ? m.skaters[puck.owner] : null;
    return {
      x: puck.x,
      y: puck.y,
      vx: carrier ? carrier.vx : puck.vx,
      vy: carrier ? carrier.vy : puck.vy,
      lead: carrier ? attackDir(carrier.side) : 0,
    };
  }

  private kept(m: Match): Point | null {
    const mine = m.skaters[m.controlled];
    return m.phase === 'play' && mine?.active ? mine : null;
  }

  private animate(s: Skater, dt: number, m: Match): void {
    const body = (this.bodies[s.id] ??= {
      heading: s.heading,
      turn: 0,
      follow: 0,
      cheer: -1,
      hero: false,
      ready: false,
      carrying: false,
    });
    const swing = wrapAngle(s.heading - body.heading) / Math.max(dt, 1 / 240);
    body.heading = s.heading;
    body.turn += (swing - body.turn) * Math.min(1, dt * 9);
    body.follow = Math.max(0, body.follow - dt * 3.6);

    const goal = m.phase === 'goal' ? m.goals[m.goals.length - 1] : undefined;
    if (goal && s.side === goal.side && s.active) {
      body.cheer = Math.max(0, body.cheer) + dt;
      body.hero = s.id === goal.scorer;
    } else {
      body.cheer = -1;
      body.hero = false;
    }
    const carrier = m.puck.owner >= 0 ? m.skaters[m.puck.owner] : null;
    body.carrying = m.puck.owner === s.id;
    body.ready =
      s.plan.kind === 'set' &&
      carrier?.side === s.side &&
      dist(s.x, s.y, s.plan.x, s.plan.y) < 34;
  }

  private crouch(g: Goalie, dt: number, m: Match): void {
    const { puck } = m;
    const pose = this.keepers[g.side];
    const coming =
      !!puck.shot && puck.owner < 0 && Math.abs(puck.x - g.x) < 230;
    const want = coming ? 0.85 : dist(puck.x, puck.y, g.x, g.y) < 70 ? 0.6 : 0;
    pose.down += (want - pose.down) * Math.min(1, dt * 13);
    const goal = m.phase === 'goal' ? m.goals[m.goals.length - 1] : undefined;
    pose.beaten = !!goal && goal.side !== g.side;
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
      this.ground.cut(t.x, t.y, s.x, s.y, t.foot, s.braking > 0);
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
    this.ground.clear();
    this.effects.clear();
    this.trails.length = 0;
    this.bodies.length = 0;
    this.roar = this.excitement = 0;
  }

  draw(ctx: Ctx, m: Match, options: SceneOptions): void {
    const view = options.view ?? this.view;
    const turn = unturn(view);
    const { shake } = this.effects;
    ctx.save();
    ctx.fillStyle = INK.night;
    ctx.fillRect(0, 0, 800, view.height);
    shake.apply(ctx);
    applyView(ctx, view);

    const calm = getPlayerSettings().reducedMotion;
    this.ground.draw(ctx);
    if (!calm) drawHarbourLife(ctx, this.time);
    this.drawStand(ctx);
    if (view.turned) {
      // Quay and boats lie on their sides past the ends: let them go dark.
      ctx.fillStyle = 'rgba(5, 10, 22, 0.82)';
      ctx.fillRect(SCENERY.x, SCENERY.y, -18 - SCENERY.x, SCENERY.h);
      const far = RINK_W + 18;
      ctx.fillRect(far, SCENERY.y, SCENERY.x + SCENERY.w - far, SCENERY.h);
    }
    this.effects.drawLamps(ctx);

    for (const s of m.skaters) {
      if (s.active) {
        drawReflection(ctx, s.x, s.y, this.jersey[s.side].body, turn);
      }
    }
    for (const g of m.goalies) {
      drawReflection(ctx, g.x, g.y, this.jersey[g.side].body, turn);
    }
    if (options.marker) this.drawUnderMarkers(ctx, m, turn);
    this.drawPlayers(ctx, m, turn);
    this.findPuck(ctx, m);
    if (options.marker) this.drawHolder(ctx, m, turn);
    this.outline(ctx, m);
    this.effects.draw(ctx);
    ctx.restore();
    drawSnow(ctx, this.time, view);
  }

  /** With bodies on top of it, the puck is ringed brightly above them all. */
  private findPuck(ctx: Ctx, m: Match): void {
    const { puck } = m;
    if (m.phase !== 'play' || puck.keeper >= 0) return;
    let bodies = 0;
    for (const s of m.skaters) {
      if (s.active && dist(s.x, s.y, puck.x, puck.y) < CROWD) bodies++;
    }
    for (const g of m.goalies) {
      if (dist(g.x, g.y, puck.x, puck.y) < CROWD) bodies++;
    }
    if (bodies < 2) return;
    const calm = getPlayerSettings().reducedMotion;
    const r = 17 + (calm ? 0 : Math.sin(this.time * 9) * 1.5);
    ctx.beginPath();
    ctx.arc(puck.x, puck.y, r, 0, Math.PI * 2);
    ctx.strokeStyle = INK.outline;
    ctx.lineWidth = 7;
    ctx.stroke();
    ctx.strokeStyle = '#9ff6ff';
    ctx.lineWidth = 3.5;
    ctx.stroke();
  }

  /** A small white arrow over whoever has the puck. */
  private drawHolder(ctx: Ctx, m: Match, turn: number): void {
    const s = m.skaters[m.puck.owner];
    if (m.phase !== 'play' || !s?.active) return;
    const mine = s.id === m.controlled;
    // Your own charge bar already says you have it, and sits where this would.
    if (mine && s.charge >= 0) return;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(turn);
    // Over your own chevron, or where a team-mate's would be.
    const y = mine ? -48 : -27;
    ctx.beginPath();
    ctx.moveTo(-8, y - 10);
    ctx.lineTo(8, y - 10);
    ctx.lineTo(0, y);
    ctx.closePath();
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4.5;
    ctx.strokeStyle = INK.outline;
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.restore();
  }

  /** High contrast: your skater, the puck and the opposition told by shape. */
  private outline(ctx: Ctx, m: Match): void {
    const mine = m.skaters[m.controlled];
    const side = mine?.side ?? 0;
    for (const s of m.skaters) {
      if (s.active && s.side !== side) mark(ctx, 'danger', s.x, s.y, 21);
    }
    for (const g of m.goalies) {
      if (g.side !== side) mark(ctx, 'danger', g.x, g.y, 24);
    }
    if (mine?.active) mark(ctx, 'player', mine.x, mine.y, 25);
    mark(ctx, 'pickup', m.puck.x, m.puck.y, 13);
  }

  private drawStand(ctx: Ctx): void {
    const lively = this.roar > 0 || this.excitement > 0.55;
    const calm = getPlayerSettings().reducedMotion;
    const beat = calm
      ? 0
      : Math.floor(this.time * (this.roar > 0 ? 7 : 2.4)) % 2;
    const frame = this.roar > 0 ? (beat ? 2 : 1) : beat && lively ? 1 : 0;
    drawCrowd(ctx, this.crowd[frame], this.time, this.roar > 0);
    drawFestoon(ctx, this.festoon);
  }

  private drawUnderMarkers(ctx: Ctx, m: Match, turn: number): void {
    const s = m.skaters[m.controlled];
    if (!s || !s.active) return;
    ctx.lineCap = 'round';
    ctx.fillStyle = 'rgba(180, 255, 57, 0.2)';
    ctx.beginPath();
    ctx.arc(s.x, s.y, 25, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = INK.outline;
    ctx.lineWidth = 7.5;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(180, 255, 57, 0.4)';
    ctx.lineWidth = 4;
    ctx.stroke();
    // The bright part of the ring is what is left in the legs.
    const left = Math.max(0.04, s.stamina / 100);
    ctx.strokeStyle = s.stamina < 30 ? '#ffffff' : INK.you;
    ctx.beginPath();
    const noon = turn - Math.PI / 2;
    ctx.arc(s.x, s.y, 25, noon, noon + left * Math.PI * 2);
    ctx.stroke();
  }

  private drawPlayers(ctx: Ctx, m: Match, turn: number): void {
    const { puck } = m;
    // Lower on the screen is nearer the floodlit viewer.
    const depth = (at: Point) => (turn ? -at.x : at.y);
    const order: Array<{ y: number; draw: () => void }> = [];
    for (const s of m.skaters) {
      if (s.active) {
        order.push({
          y: depth(s),
          draw: () =>
            drawSkater(ctx, s, this.jersey[s.side], this.bodies[s.id], turn),
        });
      }
    }
    for (const g of m.goalies) {
      order.push({
        y: depth(g),
        draw: () =>
          drawGoalie(ctx, g, this.jersey[g.side], this.keepers[g.side], turn),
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
        drawSkater(ctx, s, this.jersey[s.side], undefined, turn);
      }
    }
  }
}
