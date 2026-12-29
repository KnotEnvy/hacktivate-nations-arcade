// The easy ways out get noticed: staying in one patch of sky, barely moving,
// or holding the turn keys down and spraying. Spinning also jams the guns.
import { VIEW } from '../data/constants';

const PATCH = 130;
const CRAWL = 55;
/** Seconds of turning, either way: about three revolutions. */
const SPIN_LIMIT = 4;
/**
 * How fast letting go unwinds it. A short tap does not, and only a turn held
 * more than two thirds of the time ever builds up.
 */
const UNWIND = 2;
/** A swing back the other way is free this long, so quick aiming never jams. */
const AIMING = 0.35;
/** Jammed guns work again once the spin has unwound to this. */
const CLEARED = 1;
/** The share of its patience at which the ship is warned. */
export const WARN_AT = 0.55;

const gap = (d: number, size: number): number => {
  const a = Math.abs(d) % size;
  return Math.min(a, size - a);
};

export interface Watched {
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export class Camper {
  private still = 0;
  private spin = 0;
  private swing = 0;
  private way = 0;
  private locked = false;
  private x = 0;
  private y = 0;

  reset(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.still = 0;
    this.spin = 0;
    this.swing = 0;
    this.way = 0;
    this.locked = false;
  }

  /** How close the patience is to running out, 0 to 1. */
  level(limit: number): number {
    if (this.locked) return 1;
    return Math.max(this.still / limit, this.spin / SPIN_LIMIT);
  }

  get spinning(): boolean {
    return this.locked || this.spin > this.still / 2;
  }

  get jammed(): boolean {
    return this.locked;
  }

  /**
   * `turn` is the way it is turning: -1, 0 or 1. True on the step the
   * patience runs out, or the guns jam.
   */
  update(ship: Watched, turn: number, dt: number, limit: number): boolean {
    if (turn !== 0) {
      if (turn !== this.way) this.swing = 0;
      this.way = turn;
      this.swing += dt;
      if (this.swing > AIMING) this.spin = Math.min(SPIN_LIMIT, this.spin + dt);
    } else {
      this.spin = Math.max(0, this.spin - dt * UNWIND);
    }
    const jamming = !this.locked && this.spin >= SPIN_LIMIT;
    if (jamming) this.locked = true;
    else if (this.spin <= CLEARED) this.locked = false;

    const left =
      Math.hypot(gap(ship.x - this.x, VIEW.w), gap(ship.y - this.y, VIEW.h)) >
      PATCH;
    if (left) {
      this.x = ship.x;
      this.y = ship.y;
    }
    // a warp changes the patch, so a crawl counts wherever it happens
    if (Math.hypot(ship.vx, ship.vy) < CRAWL) this.still += dt;
    else if (left) this.still = 0;
    else this.still += dt / 2;

    const found = this.still >= limit;
    if (found) this.still = 0;
    return found || jamming;
  }
}
