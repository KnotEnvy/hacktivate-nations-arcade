/** Speeds are km/h, distances metres, sideways positions road half-widths. */
import type { RivalId } from '../content/stages';
import type { CarKind, Weapon } from './types';

export const KMH = 1 / 3.6;
export const ROAD_HALF = 7;

export const SPEED = { brake: 170, shoulder: 220, cruise: 300, throttle: 400, nitro: 640 };
export const TURBO_SPEED = [0, 440, 500, 560];
export const TURBO_TIME = [0, 0.9, 1.3, 1.8];
export const DRIFT_TIERS = [0.6, 1.4, 2.4];
export const CENTRIFUGAL = 30;

export const PLAYER_WIDTH = 2.2;
export const MAX_HP = 3;
export const MAX_LIVES = 5;
export const START_LIVES = 1;
export const LIFE_SCORES = [5000, 20000, 50000, 100000, 200000];
export const CIVILIAN_LIMIT = 3;
export const MAX_COMBO = 5;
export const COMBO_TIME = 4;
export const FIRE_EVERY = 0.11;

export interface CarSpec {
  width: number;
  length: number;
  hp: number;
  /** Divides a sideways shove. */
  weight: number;
  score: number;
  coins: number;
}

export const CARS: Record<Exclude<CarKind, 'rival'>, CarSpec> = {
  civilian: { width: 2.1, length: 4.6, hp: 2, weight: 1.5, score: 0, coins: 0 },
  ram: { width: 2.3, length: 4.6, hp: 3, weight: 1.3, score: 100, coins: 1 },
  shooter: { width: 2.3, length: 4.6, hp: 4, weight: 1.3, score: 250, coins: 2 },
  armored: { width: 3, length: 5.6, hp: Infinity, weight: 3.2, score: 500, coins: 4 },
  van: { width: 3.1, length: 7, hp: Infinity, weight: 8, score: 0, coins: 0 },
};

export const RIVALS: Record<RivalId, CarSpec & { name: string; taunt: string; colour: string }> = {
  vesper: {
    name: 'VESPER', taunt: 'Watch your footing.', colour: '#3fe0c8',
    width: 2.3, length: 4.8, hp: 40, weight: 2.2, score: 2000, coins: 8,
  },
  brutus: {
    name: 'BRUTUS', taunt: 'Lanes are for people who fit.', colour: '#ff9a2e',
    width: 2.8, length: 5.4, hp: 56, weight: 3.4, score: 3000, coins: 10,
  },
  nox: {
    name: 'NOX', taunt: 'The road ends with me.', colour: '#b98cff',
    width: 2.5, length: 5, hp: 96, weight: 2.8, score: 6000, coins: 20,
  },
};

export const CHOPPER = { hp: 9, score: 1500, coins: 12, stays: 26, bombEvery: 2.2, fuse: 1.25 };

export const AMMO: Record<Weapon, number> = { missile: 4, oil: 4, smoke: 3 };
export const WEAPON_NAMES: Record<Weapon, string> = {
  missile: 'MISSILES',
  oil: 'OIL SLICK',
  smoke: 'SMOKE',
};

export const halfWidth = (metres: number): number => metres / 2 / ROAD_HALF;
