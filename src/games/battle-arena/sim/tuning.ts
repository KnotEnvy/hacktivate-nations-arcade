import type { Difficulty } from './types';

export const STEP = 1 / 60;
export const ARENA_RADIUS = 330;
export const RING_MIN = 165;
export const RING_SPEED = 4.5;
export const BUFFER = 0.16;
export const COMBO_GRACE = 0.3;
export const DOWN_TIME = 0.75;
export const GETUP_TIME = 0.3;
export const STAGGER_TIME = 1.15;
export const PARRY_TIME = 0.4;

export interface DifficultyTuning {
  /** Rival startup multiplier: longer telegraphs when higher. */
  windup: number;
  /** Seconds before a rival can respond to a swing. */
  react: number;
  /** Chance a rival answers a swing it saw, before personality. */
  defend: number;
  /** Seconds a rival backs off after its turn. */
  rest: number;
  /** Rivals allowed to press the player at once. */
  tokens: number;
  /** Scales damage the player takes. */
  hurt: number;
}

export const DIFFICULTY: Record<Difficulty, DifficultyTuning> = {
  squire: {
    windup: 1.55,
    react: 0.34,
    defend: 0.18,
    rest: 1.7,
    tokens: 1,
    hurt: 0.5,
  },
  gladiator: {
    windup: 1.25,
    react: 0.24,
    defend: 0.36,
    rest: 1.0,
    tokens: 2,
    hurt: 0.75,
  },
  champion: {
    windup: 1.05,
    react: 0.17,
    defend: 0.55,
    rest: 0.6,
    tokens: 3,
    hurt: 1.05,
  },
};
