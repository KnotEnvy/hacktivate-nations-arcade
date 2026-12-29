// A player with human limits, for balance runs: it takes time to think, its aim
// wobbles, and it only judges what a person can see on the board.

import { createRng } from '@/games/shared/fx/juice';
import { clampAngle, MAX_ANGLE, MIN_ANGLE, trace } from '../core/aim';
import { isColor, type Board, type Shot } from '../core/board';
import { lastSafeRow } from '../core/geometry';
import type { BubbleRun } from '../core/run';

export interface BotSkill {
  /** Spread of the aim error, radians. */
  wobble: number;
  /** Seconds spent looking before each shot. */
  think: number;
  /** Angles it considers across the fan. */
  angles: number;
  swaps: boolean;
  /** Chooses shots that still work when the aim is a little off. */
  careful: boolean;
}

export const SKILLS = {
  beginner: {
    wobble: 0.035,
    think: 2.2,
    angles: 21,
    swaps: false,
    careful: false,
  },
  average: {
    wobble: 0.02,
    think: 1.5,
    angles: 41,
    swaps: true,
    careful: false,
  },
  good: {
    wobble: 0.012,
    think: 1.1,
    angles: 81,
    swaps: true,
    careful: true,
  },
  expert: {
    wobble: 0.007,
    think: 0.8,
    angles: 121,
    swaps: true,
    careful: true,
  },
} satisfies Record<string, BotSkill>;

/** How good a shot at `angle` looks. */
function judge(board: Board, shot: Shot, angle: number, drop: number): number {
  const { cell, struck } = trace(board, angle, drop);
  const after = board.clone();
  const { popped, dropped } = after.land(shot, cell, struck);
  if (popped.length) {
    // Deeper bubbles are the urgent ones.
    const depth = popped.reduce((sum, b) => sum + b.r, 0) / popped.length;
    return 10 + popped.length + dropped.length * 2.5 + depth * 0.4;
  }
  if (cell.r > lastSafeRow(drop)) return -1000;
  const mates = isColor(shot) ? after.cluster(cell.r, cell.c).length : 1;
  return (mates - 1) * 4 - cell.r * 0.8;
}

export interface Move {
  swap: boolean;
  angle: number;
  value: number;
}

export function bestMove(run: BubbleRun, skill: BotSkill): Move {
  const shots: Array<[Shot, boolean]> = [[run.current, false]];
  if (skill.swaps && run.next !== run.current) shots.push([run.next, true]);
  let best: Move = { swap: false, angle: -Math.PI / 2, value: -Infinity };
  for (const [shot, swap] of shots) {
    for (let i = 0; i < skill.angles; i++) {
      const angle =
        MIN_ANGLE + ((MAX_ANGLE - MIN_ANGLE) * i) / (skill.angles - 1);
      let value = judge(run.board, shot, angle, run.drop);
      if (skill.careful && value > best.value - 8) {
        value =
          (value * 2 +
            judge(run.board, shot, angle - skill.wobble, run.drop) +
            judge(run.board, shot, angle + skill.wobble, run.drop)) /
          4;
      }
      // Keep the colour in hand unless the other is clearly better.
      if (value > best.value + (swap ? 1 : 0)) best = { swap, angle, value };
    }
  }
  return best;
}

export interface Bot {
  /** Call once per frame before the run updates. */
  play(run: BubbleRun, dt: number): void;
}

export function createBot(skill: BotSkill, seed: number): Bot {
  const rng = createRng(seed);
  let waited = 0;
  const gauss = () =>
    Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(Math.PI * 2 * rng());
  return {
    play(run, dt) {
      if (run.phase !== 'aim') return;
      waited += dt;
      if (waited < skill.think) return;
      waited = 0;
      const move = bestMove(run, skill);
      if (move.swap) run.swap();
      run.fire(clampAngle(move.angle + gauss() * skill.wobble));
    },
  };
}
