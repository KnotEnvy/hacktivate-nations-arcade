// The numbers every drill shares: how big and how valuable each target is,
// what the difficulty settings change, and the allowance each way of aiming
// gets so that a medal means the same thing on mouse, finger and keys.

import type { Depth, InputKind, TargetKind } from '../core/types';

export const RADIUS: Record<TargetKind, number> = {
  plate: 31,
  duck: 27,
  bottle: 22,
  clay: 24,
  bell: 27,
  star: 24,
  disc: 33,
  gear: 30,
  valve: 30,
  hub: 40,
  rope: 17,
  vane: 28,
  deflector: 30,
};

export const POINTS: Record<TargetKind, number> = {
  plate: 100,
  duck: 120,
  bottle: 110,
  clay: 150,
  bell: 130,
  star: 300,
  disc: 100,
  gear: 140,
  valve: 160,
  hub: 220,
  rope: 90,
  vane: 160,
  deflector: 30,
};

export const DEPTH_SIZE: Record<Depth, number> = { 1: 1, 2: 0.82, 3: 0.68 };
export const DEPTH_PAY: Record<Depth, number> = { 1: 1, 2: 1.15, 3: 1.35 };

export type DifficultyId = 'relaxed' | 'standard' | 'sharp';

export interface Difficulty {
  id: DifficultyId;
  name: string;
  note: string;
  size: number;
  speed: number;
  sway: number;
  wind: number;
  score: number;
}

export const DIFFICULTIES: readonly Difficulty[] = [
  {
    id: 'relaxed',
    name: 'Relaxed',
    note: 'Bigger, slower, pays 80%',
    size: 1.2,
    speed: 0.85,
    sway: 0.6,
    wind: 0.8,
    score: 0.8,
  },
  {
    id: 'standard',
    name: 'Standard',
    note: 'The booth as built',
    size: 1,
    speed: 1,
    sway: 1,
    wind: 1,
    score: 1,
  },
  {
    id: 'sharp',
    name: 'Sharpshooter',
    note: 'Smaller, windier, pays 125%',
    size: 0.86,
    speed: 1.1,
    sway: 1.25,
    wind: 1.3,
    score: 1.25,
  },
];

export const difficultyById = (id: string): Difficulty =>
  DIFFICULTIES.find(d => d.id === id) ?? DIFFICULTIES[1];

/** Time allowed, and score asked for gold and silver, relative to a mouse. */
export const INPUT_ALLOWANCE: Record<
  InputKind,
  { time: number; score: number; label: string }
> = {
  mouse: { time: 1, score: 1, label: 'mouse' },
  // A finger has the aim assist to lean on, so it is asked the same score.
  touch: { time: 1.1, score: 1, label: 'touch' },
  keys: { time: 1.3, score: 0.92, label: 'keys' },
};

export const STRIKES = 3;
export const DECOY_PENALTY = 300;
/** The most one drill pays for targets that do not count toward finishing it. */
export const BONUS_CAP = 2000;
export const TIME_BONUS = 40;
export const PAR_BONUS = 750;
export const ACCURACY_BONUS = 2000;
