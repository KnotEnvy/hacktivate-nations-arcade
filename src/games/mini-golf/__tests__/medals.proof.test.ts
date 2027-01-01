// What the medal targets are worth, measured by a bot that aims well and putts
// with a person's sort of error: 2 degrees of aim, 3% of power, 0.12 s of
// timing. Slow (ten to twenty minutes), so it only runs with PROOF=1.

import { HOLES } from '../content/holes';
import { STEP, compileCourse, newBall, rollOut, stepBall, surfaceAt, type Course, type SimEvent } from '../logic/physics';
import { firstMedalFor, medalFor } from '../logic/scoring';
import type { Vec } from '../logic/types';
import { distanceField } from '../testing/bot';

const proof = process.env.PROOF === '1' ? it : it.skip;

const ERROR = { angle: 2, power: 3, time: 0.12 };
const TRIES = 180;
const TRIALS = 50;

function seeded(seed: number): () => number {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

const gauss = (r: () => number) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

/** Lets the clock run while the ball waits. Null if something knocks it. */
function idle(course: Course, at: Vec, from: number, seconds: number): number | null {
  const ball = newBall(at);
  const events: SimEvent[] = [];
  let t = from;
  while (t < from + seconds - STEP / 2) {
    stepBall(course, ball, t, events);
    t += STEP;
    if (!ball.rest) return null;
  }
  return t;
}

/** Strokes taken on one hole in each of TRIALS goes, capped at eight. */
function strokesOn(index: number): number[] {
  const hole = HOLES[index];
  const course = compileCourse(hole);
  const toCup = distanceField(course);
  const moving = (hole.mechanisms?.length ?? 0) > 0;
  const rng = seeded(7 + index * 977);
  const plans = new Map<string, { angle: number; power: number; wait: number }>();
  const keyOf = (at: Vec, t: number) =>
    `${Math.round(at.x / 24)},${Math.round(at.y / 24)},${moving ? Math.round((t % 5.2) / 1.3) : 0}`;

  const plan = (at: Vec, t: number) => {
    const key = keyOf(at, t);
    let best = plans.get(key);
    if (best) return best;
    const search = seeded(1000 + key.length * 31 + Math.round(at.x));
    const aimed = (Math.atan2(hole.cup.y - at.y, hole.cup.x - at.x) * 180) / Math.PI;
    let bestCost = Infinity;
    for (let k = 0; k < TRIES; k++) {
      const shot = {
        angle: k < TRIES / 4 ? aimed + (search() - 0.5) * 30 : search() * 360,
        power: 12 + search() * 88,
        wait: moving ? 0.4 + search() * 2.6 : 0.5,
      };
      const t0 = idle(course, at, t, shot.wait);
      if (t0 === null) continue;
      const roll = rollOut(course, at, (shot.angle * Math.PI) / 180, shot.power / 100, t0);
      let cost: number;
      if (roll.ball.sunk) cost = 0;
      else if (roll.events.some(e => e.kind === 'water')) cost = 2000;
      else cost = 40 + toCup(roll.ball) + (surfaceAt(hole, roll.ball.x, roll.ball.y) === 'sand' ? 60 : 0);
      if (cost < bestCost) {
        bestCost = cost;
        best = shot;
      }
      if (bestCost === 0 && k > TRIES / 2) break;
    }
    if (best) plans.set(key, best);
    return best;
  };

  return Array.from({ length: TRIALS }, () => {
    let at: Vec = hole.tee;
    let t = rng() * 3;
    let strokes = 0;
    let done = false;
    for (let guard = 0; !done && strokes < 8 && guard < 40; guard++) {
      const shot = plan(at, t);
      if (!shot) {
        t += 0.7;
        continue;
      }
      const wait = Math.max(0.1, shot.wait + gauss(rng) * ERROR.time);
      const t0 = idle(course, at, t, wait);
      if (t0 === null) {
        t += wait;
        continue;
      }
      const angle = ((shot.angle + gauss(rng) * ERROR.angle) * Math.PI) / 180;
      const power = Math.max(0.05, Math.min(1, (shot.power + gauss(rng) * ERROR.power) / 100));
      const roll = rollOut(course, at, angle, power, t0);
      strokes++;
      t = roll.time;
      if (roll.ball.sunk) done = true;
      else if (roll.events.some(e => e.kind === 'water')) strokes++;
      else at = { x: roll.ball.x, y: roll.ball.y };
    }
    return Math.min(8, strokes);
  });
}

describe('medal targets', () => {
  proof(
    'puts silver at a good round and gold well beyond it',
    () => {
      const before = { golds: 0, silvers: 0, points: 0 };
      const after = { golds: 0, silvers: 0, points: 0 };
      let round = 0;
      HOLES.forEach((hole, i) => {
        const goes = strokesOn(i);
        round += goes.reduce((a, b) => a + b, 0) / goes.length;
        for (const strokes of goes) {
          for (const [tally, medal] of [
            [before, firstMedalFor(strokes, hole.par)],
            [after, medalFor(strokes, hole)],
          ] as const) {
            if (medal === 3) tally.golds += 1 / TRIALS;
            if (medal >= 2) tally.silvers += 1 / TRIALS;
            tally.points += medal / TRIALS;
          }
        }
      });
      const par = HOLES.reduce((n, h) => n + h.par, 0);
      const silver = HOLES.reduce((n, h) => n + h.silver, 0);
      const gold = HOLES.reduce((n, h) => n + h.gold, 0);
      const line = (t: typeof before) =>
        `${t.golds.toFixed(1)} golds, ${t.silvers.toFixed(1)} silver or better, ${t.points.toFixed(1)} points`;
      process.stdout.write(
        `Good bot: ${round.toFixed(1)} strokes (par ${par}, silver ${silver}, gold ${gold}).\n` +
          `Per round before: ${line(before)}. After: ${line(after)}.\n`,
      );
      expect(Math.abs(round - silver)).toBeLessThan(2);
      expect(round - gold).toBeGreaterThan(6);
      expect(after.golds).toBeLessThan(before.golds);
      // Five golds and eighteen points in a round are achievements: still in reach.
      expect(after.golds).toBeGreaterThan(3);
      expect(after.points).toBeGreaterThan(16);
    },
    1_800_000,
  );
});
