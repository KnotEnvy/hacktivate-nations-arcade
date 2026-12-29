// A rival's balls, drawn from their skill. Always legal under the rules.

import type { LaneState } from './scoring';

export interface Skill {
  strike: number;
  spare: number;
}

/** How many pins this bowler fells with the next ball. */
export function rivalRoll(skill: Skill, state: LaneState, rng: () => number): number {
  const standing = state.standing;
  if (state.fresh) {
    if (rng() < skill.strike) return 10;
    // Most misses leave a pin or two; weak bowlers leave more.
    const r = rng() + skill.spare * 0.35;
    if (r > 0.95) return 9;
    if (r > 0.66) return 8;
    if (r > 0.42) return 7;
    if (r > 0.24) return 6;
    return rng() < 0.5 ? 5 : 3;
  }
  // Big leaves are harder to clear.
  const odds = skill.spare * (standing <= 2 ? 1 : standing <= 4 ? 0.82 : 0.55);
  if (rng() < odds) return standing;
  return Math.min(standing - 1, Math.floor(rng() * standing * (0.6 + skill.spare * 0.5)));
}
