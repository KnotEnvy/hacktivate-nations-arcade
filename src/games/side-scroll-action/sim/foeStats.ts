import type { EnemyType } from './types';

export interface FoeInfo {
  name: string;
  hp: number;
  w: number;
  h: number;
  score: number;
  scrap: number;
  /** Damage on touch; 0 for harmless bodies. */
  contact: number;
  flying: boolean;
}

export const FOES: Record<EnemyType, FoeInfo> = {
  scrapper: { name: 'Scrapper', hp: 3, w: 24, h: 46, score: 50, scrap: 1, contact: 1, flying: false },
  picket: { name: 'Picket', hp: 4, w: 24, h: 50, score: 80, scrap: 1, contact: 0, flying: false },
  bulwark: { name: 'Bulwark', hp: 8, w: 32, h: 54, score: 140, scrap: 2, contact: 1, flying: false },
  lobber: { name: 'Lobber', hp: 5, w: 28, h: 46, score: 100, scrap: 2, contact: 0, flying: false },
  gnat: { name: 'Gnat', hp: 2, w: 28, h: 22, score: 60, scrap: 1, contact: 1, flying: true },
  turret: { name: 'Riveter', hp: 7, w: 32, h: 30, score: 120, scrap: 2, contact: 0, flying: true },
  hopper: { name: 'Springer', hp: 5, w: 28, h: 40, score: 110, scrap: 2, contact: 1, flying: false },
  lamplighter: { name: 'Lamplighter', hp: 4, w: 22, h: 56, score: 150, scrap: 2, contact: 0, flying: false },
  stoker: { name: 'Stoker', hp: 16, w: 36, h: 56, score: 220, scrap: 4, contact: 1, flying: false },
  mender: { name: 'Mender', hp: 5, w: 30, h: 30, score: 160, scrap: 3, contact: 0, flying: true },
  tick: { name: 'Tick', hp: 1, w: 18, h: 14, score: 30, scrap: 0, contact: 0, flying: false },
  gyro: { name: 'Gyro', hp: 7, w: 46, h: 26, score: 130, scrap: 2, contact: 1, flying: true },
  ramhound: { name: 'Ram-hound', hp: 8, w: 48, h: 30, score: 140, scrap: 2, contact: 1, flying: false },
  cart: { name: 'Runaway cart', hp: 6, w: 52, h: 34, score: 90, scrap: 1, contact: 1, flying: false },
};
