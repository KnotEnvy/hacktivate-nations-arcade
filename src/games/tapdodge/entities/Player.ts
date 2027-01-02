// ===== src/games/tapdodge/entities/Player.ts =====
//
// The ship: a delta interceptor with a glass canopy and two nozzles. It is
// always either ON a lane centre or travelling to one — there is no free
// position, so it can never straddle two lanes and clip two hazards.
//
// Poses, each readable at a glance:
//   hop    banks up to ±0.25 rad toward the new lane
//   jump   leaves the road: lifts and grows while its shadow stays behind,
//          rings at take-off and landing — clears LOW beams
//   duck   pressed flat and wide onto a dark shadow, throwing long skid
//          marks — passes under HIGH beams
//
// Lateral motion runs on real time so a hop always feels the same; the dodge
// runs on world time so slow-motion stretches it along with the beam.

import { blink, idleTime, mark } from '@/games/shared/fx/comfort';
import { getPlayerSettings } from '@/lib/playerSettings';
import { SHIP } from '../systems/palette';
import { Rect, SHIP_Y, clampLane, laneCenter } from '../systems/layout';

export type DodgeKind = 'jump' | 'duck';

export const DODGE_TIME = 0.45;
export const DODGE_COOLDOWN = 0.25;
export const SHIP_HITBOX = 30;
const SHIP_W = 40;
const SHIP_H = 42;
const HULL_SCALE = 1.1;

/** Hop: exponential approach, never slower than HOP_MIN_V px/s. */
const HOP_K = 22;
const HOP_MIN_V = 700;
const BANK_MAX = 0.25;
const LAND_SQUASH = 0.14;
/** How far up the screen a jump lifts the drawing (the hitbox stays). */
const JUMP_RISE = 18;
const TRAIL_POINTS = 7;
const TRAIL_EVERY = 0.02;

export interface ShipLook {
  speedFactor: number;
  shield: boolean;
  ghost: boolean;
  time: number;
}

export class Player {
  lane = 2;
  x = laneCenter(2);
  readonly y = SHIP_Y;
  vx = 0;
  dodge: DodgeKind | null = null;
  dodgeT = 0;
  cooldown = 0;
  /** Dodges begun this run (tests pin that a held key starts only one). */
  dodgesStarted = 0;
  invuln = 0;
  private invulnSpan = 0;
  private bank = 0;
  private squash = 0;
  private trail: Array<{ x: number; y: number }> = [];
  private trailTimer = 0;

  reset(): void {
    this.lane = 2;
    this.x = laneCenter(2);
    this.vx = 0;
    this.dodge = null;
    this.dodgeT = 0;
    this.cooldown = 0;
    this.dodgesStarted = 0;
    this.invuln = 0;
    this.invulnSpan = 0;
    this.bank = 0;
    this.squash = 0;
    this.trail = [];
    this.trailTimer = 0;
  }

  /** One lane left (-1) or right (+1). Returns whether the lane changed. */
  hop(dir: number): boolean {
    return this.steerTo(this.lane + dir);
  }

  steerTo(lane: number): boolean {
    const next = clampLane(lane);
    if (next === this.lane) return false;
    this.lane = next;
    return true;
  }

  canDodge(): boolean {
    return this.dodge === null && this.cooldown <= 0;
  }

  startDodge(kind: DodgeKind): boolean {
    if (!this.canDodge()) return false;
    this.dodge = kind;
    this.dodgeT = DODGE_TIME;
    this.dodgesStarted++;
    return true;
  }

  isJumping(): boolean {
    return this.dodge === 'jump';
  }

  isDucking(): boolean {
    return this.dodge === 'duck';
  }

  setInvulnerable(seconds: number): void {
    if (seconds > this.invuln) {
      this.invuln = seconds;
      this.invulnSpan = seconds;
    }
  }

  isInvulnerable(): boolean {
    return this.invuln > 0;
  }

  /** Exactly on its lane centre. */
  settled(): boolean {
    return this.x === laneCenter(this.lane);
  }

  hitbox(): Rect {
    const h = SHIP_HITBOX / 2;
    return { x: this.x - h, y: this.y - h, w: SHIP_HITBOX, h: SHIP_HITBOX };
  }

  /**
   * `dt` real seconds, `wdt` world seconds, `dy` how far the road moved
   * (the trail scrolls away with it).
   */
  update(dt: number, wdt: number, dy: number): void {
    const target = laneCenter(this.lane);
    const dx = target - this.x;
    if (Math.abs(dx) < 0.5) {
      this.x = target;
      this.vx = 0;
    } else if (dt > 0) {
      const v = Math.max(HOP_MIN_V, Math.abs(dx) * HOP_K);
      const step = Math.sign(dx) * Math.min(Math.abs(dx), v * dt);
      this.x += step;
      this.vx = step / dt;
      if (Math.abs(target - this.x) < 0.5) this.x = target;
    }

    const bankTo = Math.max(-1, Math.min(1, this.vx / 1400)) * BANK_MAX;
    this.bank += (bankTo - this.bank) * Math.min(1, dt * 18);

    if (this.dodge) {
      this.dodgeT -= wdt;
      if (this.dodgeT <= 0) {
        if (this.dodge === 'jump') this.squash = LAND_SQUASH;
        this.dodge = null;
        this.dodgeT = 0;
        this.cooldown = DODGE_COOLDOWN;
      }
    } else if (this.cooldown > 0) {
      this.cooldown = Math.max(0, this.cooldown - wdt);
    }

    this.squash = Math.max(0, this.squash - dt);
    this.invuln = Math.max(0, this.invuln - dt);

    for (const p of this.trail) p.y += dy;
    this.trailTimer += dt;
    if (this.trailTimer >= TRAIL_EVERY) {
      this.trailTimer = 0;
      this.trail.push({ x: this.x, y: this.y + SHIP_H * 0.35 });
      if (this.trail.length > TRAIL_POINTS) this.trail.shift();
    }
  }

  // ------------------------------------------------------------ render

  render(ctx: CanvasRenderingContext2D, look: ShipLook): void {
    const lift =
      this.dodge === 'jump'
        ? Math.sin(Math.PI * (1 - this.dodgeT / DODGE_TIME))
        : 0;
    let sx = 1 + 0.45 * lift;
    let sy = sx;
    if (this.dodge === 'duck') {
      sx = 1.38;
      sy = 0.55;
    } else if (this.squash > 0) {
      const k = this.squash / LAND_SQUASH;
      sx = 1 + 0.12 * k;
      sy = 1 - 0.14 * k;
    }

    // Blink at 8Hz while invulnerable after a hit. With flashes off the ship
    // holds steady inside a broken ring instead.
    let alpha = 1;
    const recovering = this.invuln > 0 && this.invulnSpan > 0;
    if (recovering) {
      const t = this.invulnSpan - this.invuln;
      alpha = blink(Math.floor(t * 16) % 2 === 0 ? 1 : 0.25);
    }
    if (look.ghost) alpha *= 0.42;
    const { reducedMotion, flashes } = getPlayerSettings();

    if (!reducedMotion) this.renderTrail(ctx, alpha);

    // Shadow: left on the road by a jump, wide and dark under a duck.
    ctx.save();
    const ducking = this.dodge === 'duck';
    const shOff = ducking ? 3 : 9 + 12 * lift;
    const shScale = ducking ? 1.55 : 1 - 0.4 * lift;
    ctx.globalAlpha = (ducking ? 0.7 : 0.34 + 0.16 * lift) * alpha;
    ctx.fillStyle = '#000000';
    ctx.beginPath();
    ctx.ellipse(
      this.x,
      this.y + shOff,
      (SHIP_W / 2) * shScale,
      (SHIP_H / 3.2) * shScale * (ducking ? 0.7 : 1),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
    ctx.restore();

    if (!reducedMotion) this.renderRings(ctx);

    const rise = JUMP_RISE * lift;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(this.x, this.y - rise);
    ctx.rotate(reducedMotion ? 0 : this.bank);
    // A hop rolls the ship as well as turning it: the wings foreshorten.
    const roll = reducedMotion ? 1 : 1 - Math.abs(this.bank) * 0.9;
    ctx.scale(sx * roll, sy);

    // The one glow.
    const glow = ctx.createRadialGradient(0, 4, 2, 0, 4, 34);
    glow.addColorStop(0, 'rgba(98, 230, 255, 0.28)');
    glow.addColorStop(1, 'rgba(98, 230, 255, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-34, -30, 68, 68);

    // Drawn a little larger than it is: the hitbox is the fuselage.
    ctx.scale(HULL_SCALE, HULL_SCALE);
    this.renderFlames(ctx, look);
    this.renderHull(ctx, look.ghost);
    ctx.scale(1 / HULL_SCALE, 1 / HULL_SCALE);

    if (ducking) {
      // Skid marks either side: this ship is down on the road.
      ctx.strokeStyle = SHIP.cockpit;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (const side of [-1, 1]) {
        ctx.moveTo(side * (SHIP_W / 2 + 4), -4);
        ctx.lineTo(side * (SHIP_W / 2 + 4), 44);
        ctx.moveTo(side * (SHIP_W / 2 + 10), 8);
        ctx.lineTo(side * (SHIP_W / 2 + 10), 30);
      }
      ctx.stroke();
    }
    ctx.restore();

    if (look.shield) {
      ctx.save();
      const r = 29 + Math.sin(idleTime(look.time) * 4) * 1.2;
      ctx.fillStyle = 'rgba(111, 232, 255, 0.08)';
      ctx.strokeStyle = 'rgba(111, 232, 255, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(this.x, this.y - rise, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (recovering && !flashes) {
      ctx.save();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([9, 7]);
      ctx.beginPath();
      ctx.ellipse(this.x, this.y - rise, 27, 31, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    mark(ctx, 'player', this.x, this.y - rise, 23, 27);
  }

  /** Rings left on the road where the ship took off and came down. */
  private renderRings(ctx: CanvasRenderingContext2D): void {
    let k: number | null = null;
    if (this.dodge === 'jump') {
      const p = 1 - this.dodgeT / DODGE_TIME;
      if (p < 0.4) k = p / 0.4;
    } else if (this.squash > 0) {
      k = 1 - this.squash / LAND_SQUASH;
    }
    if (k === null) return;
    ctx.save();
    ctx.strokeStyle = SHIP.flame;
    ctx.globalAlpha = 0.85 * (1 - k);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(
      this.x,
      this.y + 9,
      18 + 30 * k,
      8 + 14 * k,
      0,
      0,
      Math.PI * 2
    );
    ctx.stroke();
    ctx.restore();
  }

  /**
   * A delta interceptor from above: swept wings with lit tips, a spine the
   * light breaks over (port side bright, starboard in shade), a glass canopy
   * and two nozzles.
   */
  private renderHull(ctx: CanvasRenderingContext2D, ghost: boolean): void {
    const side = (k: number) => {
      ctx.moveTo(0, -23);
      ctx.lineTo(k * 4, -13);
      ctx.lineTo(k * 6.5, -2);
      ctx.lineTo(k * 20, 12);
      ctx.lineTo(k * 20, 17.5);
      ctx.lineTo(k * 10.5, 14);
      ctx.lineTo(k * 9.5, 19);
      ctx.lineTo(k * 3.5, 19);
      ctx.lineTo(k * 2.5, 15);
      ctx.lineTo(0, 16);
    };
    // Starboard, in shade.
    ctx.beginPath();
    side(1);
    ctx.closePath();
    const shade = ctx.createLinearGradient(0, -SHIP_H / 2, 0, SHIP_H / 2);
    shade.addColorStop(0, '#b9c6e4');
    shade.addColorStop(1, '#6e7ca4');
    ctx.fillStyle = shade;
    ctx.fill();
    // Port, in the light.
    ctx.beginPath();
    side(-1);
    ctx.closePath();
    const lit = ctx.createLinearGradient(0, -SHIP_H / 2, 0, SHIP_H / 2);
    lit.addColorStop(0, '#ffffff');
    lit.addColorStop(1, SHIP.hullShade);
    ctx.fillStyle = lit;
    ctx.fill();

    // Wing stripes and tip lamps in the ship's own ice blue.
    ctx.fillStyle = SHIP.cockpit;
    for (const k of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(k * 11, 4.5);
      ctx.lineTo(k * 15, 8.5);
      ctx.lineTo(k * 15, 12.5);
      ctx.lineTo(k * 11, 9.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillRect(k * 20 - 1.5, 11.5, 3, 6);
    }
    // Nozzles.
    ctx.fillStyle = '#27304a';
    ctx.fillRect(-9.5, 15.5, 6, 3.5);
    ctx.fillRect(3.5, 15.5, 6, 3.5);

    // One outline round the whole ship.
    ctx.beginPath();
    side(1);
    side(-1);
    ctx.strokeStyle = SHIP.outline;
    ctx.lineWidth = 1.4;
    ctx.lineJoin = 'round';
    if (ghost) ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, -21);
    ctx.lineTo(0, -12);
    ctx.moveTo(0, 6);
    ctx.lineTo(0, 15);
    ctx.stroke();

    // The canopy: dark glass, a band of sky in it, one glint.
    ctx.fillStyle = '#123a52';
    ctx.beginPath();
    ctx.ellipse(0, -3.5, 4.6, 8.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = SHIP.cockpit;
    ctx.beginPath();
    ctx.ellipse(0, -4.2, 3.4, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.beginPath();
    ctx.ellipse(-1.2, -7, 1.1, 2.6, 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  private renderFlames(ctx: CanvasRenderingContext2D, look: ShipLook): void {
    const len =
      10 +
      12 * Math.max(0, look.speedFactor - 1) +
      Math.sin(idleTime(look.time) * 40) * 2;
    const top = 18;
    for (const nx of [-6.5, 6.5]) {
      // A blue plume round a white-hot core.
      ctx.fillStyle = 'rgba(98, 230, 255, 0.5)';
      ctx.beginPath();
      ctx.moveTo(nx - 3.6, top);
      ctx.lineTo(nx + 3.6, top);
      ctx.lineTo(nx, top + len);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(235, 252, 255, 0.95)';
      ctx.beginPath();
      ctx.moveTo(nx - 1.8, top);
      ctx.lineTo(nx + 1.8, top);
      ctx.lineTo(nx, top + len * 0.55);
      ctx.closePath();
      ctx.fill();
    }
  }

  private renderTrail(ctx: CanvasRenderingContext2D, alpha: number): void {
    const n = this.trail.length;
    if (n < 2) return;
    ctx.save();
    ctx.strokeStyle = SHIP.glow;
    ctx.lineCap = 'round';
    for (let i = 1; i < n; i++) {
      const a = this.trail[i - 1];
      const b = this.trail[i];
      const k = i / n;
      ctx.globalAlpha = 0.22 * k * alpha;
      ctx.lineWidth = 2 + 5 * k;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }
}
