import type { EnemyKind } from '../sim/types';

export const VIEW = { w: 800, h: 600 } as const;

export const SHIP = {
  accel: 3400,
  maxSpeed: 400,
  boostMaxSpeed: 600,
  drag: 8,
  /** Only the glowing core is hit by bullets. */
  hitRadius: 7,
  bodyRadius: 15,
  margin: 24,
  startX: 400,
  startY: 500,
  startHull: 5,
  startBombs: 3,
  maxBombs: 5,
  invulnerable: 2,
} as const;

export const GUNS = {
  interval: 0.12,
  rapidInterval: 0.06,
  speed: 700,
  maxLevel: 5,
  maxWingmen: 2,
} as const;

export const TIMERS = {
  shield: 7,
  shieldPerUpgrade: 2,
  rapid: 8,
  speed: 10,
  combo: 2,
} as const;

export const BONUS = {
  groupScore: 500,
  groupPickups: 3,
  groupDropSize: 4,
  pickupScore: 50,
  healOverflow: 500,
} as const;

export const ELITE = {
  chance: 0.12,
  perStage: 0.02,
  hp: 2.5,
  value: 3,
  size: 1.2,
  dropChance: 0.5,
} as const;

export const DROP_CHANCE = 0.06;

export interface EnemyConfig {
  hp: number;
  speed: number;
  value: number;
  r: number;
}

export const ENEMIES: Record<EnemyKind, EnemyConfig> = {
  basic: { hp: 1, speed: 105, value: 100, r: 16 },
  sine: { hp: 3, speed: 85, value: 150, r: 18 },
  shooter: { hp: 6, speed: 90, value: 250, r: 21 },
  diver: { hp: 2, speed: 470, value: 175, r: 16 },
  spinner: { hp: 8, speed: 42, value: 300, r: 23 },
  tanker: { hp: 20, speed: 42, value: 500, r: 31 },
  freighter: { hp: 10, speed: 80, value: 300, r: 28 },
  mine: { hp: 2, speed: 46, value: 75, r: 14 },
  turret: { hp: 14, speed: 0, value: 400, r: 19 },
  drone: { hp: 2, speed: 150, value: 50, r: 12 },
};
