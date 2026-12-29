// The rifle in hand: rounds, the reload and its brass window, kick, sway and
// the breath that steadies it.

import type { Loadout } from '../content/rifles';
import type { DrillEvent, ReloadQuality, Vec } from './types';

/** Delay before an empty rifle starts loading itself. */
const AUTO_RELOAD = 0.14;
/** A second press this soon is a bounce, not an attempt at the window. */
const DEBOUNCE = 0.16;
const JAM_SECONDS = 0.65;
const GASP_SECONDS = 1.4;
const WINDOW_AT = 0.56;

export interface Reload {
  t: number;
  duration: number;
  /** Start and end of the brass window, as fractions of the duration. */
  from: number;
  to: number;
  tried: boolean;
  jammed: boolean;
}

export class Rifle {
  inMag: number;
  /** Rounds left for the whole drill, including the magazine. */
  shells: number;
  cooldown = 0;
  reload: Reload | null = null;
  /** 0..1 of a full breath. */
  breath = 1;
  holding = false;
  gasp = 0;
  kick: Vec = { x: 0, y: 0 };
  private kickV: Vec = { x: 0, y: 0 };
  private emptyFor = 0;
  /** Seconds the aim has been still, which settles the sights a little. */
  private still = 0;
  private clock = 0;
  /** Rounds still carrying the bonus of a good reload. */
  primed = 0;

  constructor(
    readonly load: Loadout,
    shells: number,
    private readonly rng: () => number
  ) {
    this.shells = shells;
    this.inMag = Math.min(load.mag, shells);
  }

  get canFire(): boolean {
    return !this.reload && this.cooldown <= 0 && this.inMag > 0;
  }

  /** Current sway radius in pixels, before difficulty. */
  swayRadius(): number {
    let k = 1;
    if (this.holding) k = 0.12;
    else if (this.gasp > 0) k = 2.2;
    else if (this.still > 0.28) k = 0.55;
    return this.load.sway * k;
  }

  /** Where the sights wander to, relative to where they are pointed. */
  sway(scale = 1): Vec {
    const a = this.swayRadius() * scale;
    const t = this.clock;
    return {
      x: a * (0.66 * Math.sin(t * 2.1) + 0.34 * Math.sin(t * 4.3 + 1)),
      y: a * (0.62 * Math.cos(t * 1.7 + 0.5) + 0.38 * Math.sin(t * 3.4)),
    };
  }

  update(
    dt: number,
    wantBreath: boolean,
    aimMoved: number,
    events: DrillEvent[]
  ): void {
    this.clock += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.still = aimMoved > 1.5 ? 0 : this.still + dt;

    this.gasp = Math.max(0, this.gasp - dt);
    const canHold = this.gasp <= 0 && (this.holding || this.breath > 0.25);
    this.holding = wantBreath && canHold;
    if (this.holding) {
      this.breath -= dt / this.load.breathSeconds;
      if (this.breath <= 0) {
        this.breath = 0;
        this.holding = false;
        this.gasp = GASP_SECONDS;
        events.push({ type: 'gasp' });
      }
    } else {
      this.breath = Math.min(1, this.breath + dt / 3);
    }

    // A damped spring brings the sights back after the shot.
    const stiffness = 190;
    const damping = 22;
    this.kickV.x += (-stiffness * this.kick.x - damping * this.kickV.x) * dt;
    this.kickV.y += (-stiffness * this.kick.y - damping * this.kickV.y) * dt;
    this.kick.x += this.kickV.x * dt;
    this.kick.y += this.kickV.y * dt;

    if (this.reload) {
      const r = this.reload;
      r.t += dt;
      if (r.t >= r.duration) this.finishReload('plain', events);
    } else if (this.inMag === 0 && this.shells > 0) {
      this.emptyFor += dt;
      if (this.emptyFor >= AUTO_RELOAD) this.startReload(events);
    }
  }

  /** Spends a round. False when the rifle would not go off. */
  fire(events: DrillEvent[]): boolean {
    if (!this.canFire) {
      if (this.cooldown <= 0 && !this.reload) events.push({ type: 'dry' });
      return false;
    }
    this.inMag -= 1;
    this.shells -= 1;
    this.cooldown = this.load.interval;
    this.emptyFor = 0;
    this.still = 0;
    if (this.primed > 0) this.primed -= 1;
    // Firing again before the sights have come back stacks the kick.
    this.kickV.x += (this.rng() - 0.5) * this.load.kick * 14;
    this.kickV.y -= this.load.kick * 16;
    return true;
  }

  /** Reload, or try for the brass window of a reload already running. */
  pressReload(events: DrillEvent[]): void {
    const r = this.reload;
    if (!r) {
      this.startReload(events);
      return;
    }
    if (r.tried || r.t < DEBOUNCE) return;
    r.tried = true;
    const at = r.t / r.duration;
    if (at >= r.from && at <= r.to) {
      const centre = (r.from + r.to) / 2;
      const dead = Math.abs(at - centre) <= (r.to - r.from) * 0.17;
      this.finishReload(dead ? 'dead' : 'clean', events);
    } else {
      r.jammed = true;
      r.duration += JAM_SECONDS;
      r.from = r.to = 2;
      events.push({ type: 'jam' });
    }
  }

  private startReload(events: DrillEvent[]): void {
    const room = Math.min(this.load.mag, this.shells);
    if (this.inMag >= room) return;
    const width = this.load.window;
    this.reload = {
      t: 0,
      duration: this.load.reload,
      from: WINDOW_AT,
      to: WINDOW_AT + width,
      tried: false,
      jammed: false,
    };
    this.emptyFor = 0;
    events.push({ type: 'reload-start' });
  }

  private finishReload(quality: ReloadQuality, events: DrillEvent[]): void {
    this.reload = null;
    // A dead-centre press finds a spare round in the tray.
    if (quality === 'dead') this.shells += 1;
    this.inMag = Math.min(this.load.mag, this.shells);
    // One extra: the count drops as each round leaves, before it lands.
    if (quality !== 'plain') this.primed = this.inMag + 1;
    this.cooldown = 0.08;
    events.push({ type: 'reload-done', quality });
  }
}
