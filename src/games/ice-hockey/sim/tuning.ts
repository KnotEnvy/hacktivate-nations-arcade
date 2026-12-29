// The computer raises its game when the person runs away with a match. A close
// match, or one the person is losing, is played exactly as chosen.

import type { Difficulty, DifficultyId } from '../content/rules';

/** What each difficulty becomes with its back to the wall. */
const ROUSED: Record<DifficultyId, Partial<Difficulty>> = {
  rookie: {
    speed: 1.08,
    think: 0.09,
    error: 0.6,
    aggression: 1.25,
    goalieDelay: 0.075,
    goalieSpeed: 1.15,
    faceoff: 0.7,
  },
  pro: {
    speed: 1.12,
    think: 0.08,
    error: 0.5,
    aggression: 1.35,
    goalieDelay: 0.065,
    goalieSpeed: 1.2,
    faceoff: 0.72,
  },
  elite: {
    speed: 1.16,
    think: 0.07,
    error: 0.4,
    aggression: 1.4,
    goalieDelay: 0.05,
    goalieSpeed: 1.26,
    faceoff: 0.76,
  },
};

/** 0 to 1: how roused a side is when it trails by `lead` goals. */
export const surgeFor = (lead: number): number =>
  lead <= 1 ? 0 : lead === 2 ? 0.45 : lead === 3 ? 0.8 : 1;

export function tune(base: Difficulty, surge: number): Difficulty {
  if (surge <= 0) return base;
  const out = { ...base };
  const roused = ROUSED[base.id];
  for (const key of [
    'speed',
    'think',
    'error',
    'aggression',
    'goalieDelay',
    'goalieSpeed',
    'faceoff',
  ] as const) {
    out[key] = base[key] + ((roused[key] ?? base[key]) - base[key]) * surge;
  }
  return out;
}
