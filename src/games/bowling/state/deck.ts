// What is on the lane right now: oil, pins, posts, the ball in flight and the
// pinsetter's sweep.

import type { Post } from '../content/tricks';
import type { BallId } from '../content/balls';
import { OilLane, PATTERNS, type PatternId } from '../logic/oil';
import {
  ALL_PINS,
  deliver,
  deliveryResult,
  rack,
  stepDelivery,
  STEP,
  type Delivery,
  type Hit,
  type Pin,
  type ShotResult,
  type Throw,
} from '../logic/physics';

export const SWEEP_TIME = 0.95;
const DROP_TIME = 0.34;
/** Share of the oil a ball lifts from each patch it crosses. */
const WEAR = 0.045;

export class Deck {
  oil = new OilLane(PATTERNS.house);
  pins: Pin[] = [];
  posts: Post[] = [];
  delivery: Delivery | null = null;
  /** The last ball's line down the lane. */
  trace: Array<{ x: number; z: number }> = [];
  /** Bumped whenever the oil changes, so its picture can be repainted. */
  oilVersion = 0;
  private carry = 0;
  /** Pinsetter progress in seconds, or -1 when idle. */
  sweep = -1;
  private nextRack: readonly number[] | null = null;
  private drop = DROP_TIME;

  constructor(private readonly rng: () => number) {}

  oiled(pattern: PatternId): void {
    this.oil = new OilLane(PATTERNS[pattern]);
    this.oilVersion++;
    this.trace = [];
  }

  setPins(numbers: readonly number[] = ALL_PINS, posts: Post[] = []): void {
    this.pins = rack(numbers, this.rng);
    this.posts = posts;
    this.delivery = null;
    this.sweep = -1;
    this.nextRack = null;
    this.drop = 0;
  }

  throwBall(t: Throw, ball: BallId): void {
    this.delivery = deliver(t, ball, this.pins);
    this.trace = [{ x: t.stance, z: 0 }];
    this.carry = 0;
  }

  /** Advances the ball by `dt`; returns the result on the step it ends. */
  update(dt: number, hits: Hit[]): ShotResult | null {
    const d = this.delivery;
    if (!d || d.over) return null;
    this.carry += dt;
    while (this.carry >= STEP && !d.over) {
      stepDelivery(d, this.oil, this.posts, hits);
      this.carry -= STEP;
      const last = this.trace[this.trace.length - 1];
      if (d.ball.z < 735 && d.ball.z - last.z >= 12) this.trace.push({ x: d.ball.x, z: d.ball.z });
    }
    if (!d.over) return null;
    this.oil.wear(this.trace, WEAR);
    this.oilVersion++;
    return deliveryResult(d);
  }

  /** The pinsetter clears the fallen wood, then sets `numbers` if given. */
  startSweep(numbers: readonly number[] | null): void {
    this.sweep = 0;
    this.nextRack = numbers;
  }

  /** True on the frame the new pins land. */
  updateSweep(dt: number): boolean {
    this.drop = Math.min(DROP_TIME, this.drop + dt);
    if (this.sweep < 0) return false;
    this.sweep += dt;
    if (this.sweep > SWEEP_TIME * 0.3) this.delivery = null;
    const z = this.sweepZ();
    for (const pin of this.pins) {
      if (pin.status !== 'standing' && (z >= pin.z - 4 || this.sweep >= SWEEP_TIME)) pin.status = 'gone';
    }
    if (this.sweep < SWEEP_TIME) return false;
    this.sweep = -1;
    if (!this.nextRack) return false;
    this.setPins(this.nextRack, this.posts);
    return true;
  }

  /** Where the sweep bar is down the lane. */
  sweepZ(): number {
    const k = Math.max(0, Math.min(1, (this.sweep / SWEEP_TIME - 0.25) / 0.6));
    return 676 + k * 100;
  }

  /** How far above the deck new pins still are, in inches. */
  lift(): number {
    const k = 1 - this.drop / DROP_TIME;
    return 26 * k * k;
  }
}
