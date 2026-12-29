import type { DifficultyId, RunnerId } from '../sim/types';

export interface RunnerDef {
  id: RunnerId;
  name: string;
  title: string;
  pitch: string;
  perks: string[];
  hp: number;
  speed: number;
  jumpV: number;
  airJumps: number;
  /** Seconds of steam glide while holding jump in the air. */
  hover: number;
  dashSpeed: number;
  dashTime: number;
  dashDamage: number;
  meleeDamage: number;
  meleeReach: number;
  meleeCd: number;
  heatScale: number;
  w: number;
  h: number;
}

export const RUNNERS: Record<RunnerId, RunnerDef> = {
  juno: {
    id: 'juno',
    name: 'Juno Cade',
    title: 'The Courier',
    pitch: 'Fast and airborne. Stay off the ground.',
    perks: ['Double jump', 'Quick blade, fast recovery', '4 plates'],
    hp: 4,
    speed: 265,
    jumpV: 700,
    airJumps: 1,
    hover: 0,
    dashSpeed: 660,
    dashTime: 0.17,
    dashDamage: 0,
    meleeDamage: 5,
    meleeReach: 52,
    meleeCd: 0.28,
    heatScale: 1,
    w: 20,
    h: 50,
  },
  holt: {
    id: 'holt',
    name: 'Brakeman Holt',
    title: 'The Boilerman',
    pitch: 'Heavy and hard-hitting. Go through them.',
    perks: ['Dash rams enemies', 'Steam glide', '5 plates, cool barrels'],
    hp: 5,
    speed: 232,
    jumpV: 695,
    airJumps: 0,
    hover: 0.85,
    dashSpeed: 610,
    dashTime: 0.2,
    dashDamage: 7,
    meleeDamage: 10,
    meleeReach: 60,
    meleeCd: 0.44,
    heatScale: 0.66,
    w: 26,
    h: 54,
  },
};

export interface DifficultyDef {
  id: DifficultyId;
  name: string;
  blurb: string;
  hpBonus: number;
  lives: number;
  bulletSpeed: number;
  /** Multiplies enemy waiting time: above 1 is gentler. */
  patience: number;
  bossHp: number;
  scoreScale: number;
}

export const DIFFICULTIES: Record<DifficultyId, DifficultyDef> = {
  rookie: {
    id: 'rookie',
    name: 'Rookie',
    blurb: 'Slower shots, spare plates, no life limit.',
    hpBonus: 2,
    lives: 99,
    bulletSpeed: 0.8,
    patience: 1.35,
    bossHp: 0.75,
    scoreScale: 0.75,
  },
  standard: {
    id: 'standard',
    name: 'Standard',
    blurb: 'The line as built. Four spare lives a stage.',
    hpBonus: 0,
    lives: 4,
    bulletSpeed: 1,
    patience: 1,
    bossHp: 1,
    scoreScale: 1,
  },
  ironline: {
    id: 'ironline',
    name: 'Ironline',
    blurb: 'Faster fire, fewer plates, two spare lives.',
    hpBonus: -1,
    lives: 2,
    bulletSpeed: 1.18,
    patience: 0.78,
    bossHp: 1.25,
    scoreScale: 1.5,
  },
};
