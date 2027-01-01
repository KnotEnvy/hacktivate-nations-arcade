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
/** Share of a move's recovery added again when it touches nothing. */
export const WHIFF = 0.75;
/** Wait after a parry that caught nothing. */
export const PARRY_REST = 0.3;
export const GUARD_TIME = 0.8;
/** How long a blocked attacker's arm rings. */
export const RECOIL = 0.34;

export interface DifficultyTuning {
  /** Rival startup multiplier: longer telegraphs when higher. */
  windup: number;
  /** Least seconds a rival's opening blow is telegraphed. */
  tell: number;
  /** Seconds before a rival can respond to a swing. */
  react: number;
  /** Chance a rival answers a swing it saw, before personality. */
  defend: number;
  /** Added to that chance for each time you have repeated yourself. */
  read: number;
  /** Chance a rival raises its guard in the middle of your string. */
  brace: number;
  /** A winding-up rival is not flinched by light blows. */
  armour: boolean;
  /** How eagerly a missed swing is punished, 0..1. */
  punish: number;
  /** Seconds a rival backs off after its turn. */
  rest: number;
  /** Rivals allowed to press the player at once. */
  tokens: number;
  /** Scales damage the player takes. */
  hurt: number;
}

export const DIFFICULTY: Record<Difficulty, DifficultyTuning> = {
  squire: {
    windup: 1.5,
    tell: 0.62,
    react: 0.34,
    defend: 0.12,
    read: 0.02,
    brace: 0,
    armour: false,
    punish: 0.1,
    rest: 1.8,
    tokens: 1,
    hurt: 0.62,
  },
  gladiator: {
    windup: 1.2,
    tell: 0.46,
    react: 0.22,
    defend: 0.3,
    read: 0.2,
    brace: 0.55,
    armour: true,
    punish: 0.8,
    rest: 0.95,
    tokens: 2,
    hurt: 0.75,
  },
  champion: {
    windup: 1.05,
    tell: 0.38,
    react: 0.17,
    defend: 0.45,
    read: 0.28,
    brace: 0.8,
    armour: true,
    punish: 1,
    rest: 0.6,
    tokens: 3,
    hurt: 1,
  },
};
