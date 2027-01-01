// A rival's hands: the line they like on a full rack, how straight they can
// hold it, and how they go after what is left. The ball then rolls through the
// same physics as yours.

import type { BallId } from '../content/balls';
import { boardX } from './boards';
import { ARROW_Z, pinSpot, type Throw } from './physics';

export interface Bowler {
  ball: BallId;
  /** Favourite first ball: board numbers, hook steps and swing. */
  line: { stance: number; target: number; hook: number; power: number };
  /** How far they stray at the arrows, in inches (one standard deviation). */
  stray: { rack: number; spare: number };
}

/** A normal deviate from two uniform draws. */
function scatter(rng: () => number): number {
  return Math.sqrt(-2 * Math.log(1 - rng() * 0.999999)) * Math.cos(2 * Math.PI * rng());
}

const clamp = (n: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, n));

/** The straight line a bowler takes at a leave: cross-lane at the front pin. */
function spareLine(standing: readonly number[]): { stance: number; target: number } {
  const spots = standing.map(pinSpot);
  const middle = spots.reduce((sum, s) => sum + s.x, 0) / spots.length;
  const front = Math.min(...spots.map(s => s.z));
  const key = spots
    .filter(s => s.z === front)
    .sort((a, b) => Math.abs(a.x - middle) - Math.abs(b.x - middle))[0];
  // Lean into the side the other pins are on.
  const aim = key.x + clamp((middle - key.x) * 0.4, -4, 4);
  const stance = clamp(-aim * 0.75, boardX(37), boardX(3));
  return { stance, target: stance + ((aim - stance) * ARROW_Z) / key.z };
}

export function rivalThrow(bowler: Bowler, standing: readonly number[], rng: () => number): Throw {
  const { line, stray } = bowler;
  const power = clamp(line.power + scatter(rng) * 0.03, 0, 1);
  if (standing.length === 10) {
    return {
      stance: boardX(line.stance),
      target: boardX(line.target) + scatter(rng) * stray.rack,
      hook: line.hook,
      power,
    };
  }
  const spare = spareLine(standing);
  return { stance: spare.stance, target: spare.target + scatter(rng) * stray.spare, hook: 0, power };
}
