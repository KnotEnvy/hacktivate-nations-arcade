// The numbers every drill shares: how big and how valuable each target is,
// what the difficulty settings change, and the allowance each way of aiming
// gets so that a medal means the same thing on mouse, finger and keys.

import type { Depth, InputKind, TargetKind } from '../core/types';

export const RADIUS: Record<TargetKind, number> = {
  plate: 36,
  duck: 31,
  bottle: 25,
  clay: 28,
  bell: 31,
  star: 27,
  disc: 38,
  gear: 34,
  valve: 34,
  hub: 45,
  rope: 20,
  vane: 32,
  deflector: 33,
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

/** Extra time for slower ways of aiming; medal scores are set per way too. */
export const INPUT_ALLOWANCE: Record<InputKind, { time: number }> = {
  mouse: { time: 1 },
  touch: { time: 1.1 },
  keys: { time: 1.3 },
};

export const STRIKES = 3;
export const DECOY_PENALTY = 300;
/** The most one drill pays for targets that do not count toward finishing it. */
export const BONUS_CAP = 2000;
export const TIME_BONUS = 40;
export const PAR_BONUS = 750;
export const ACCURACY_BONUS = 2000;
