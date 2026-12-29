import type { StageId } from '../sim/types';

export const INK = '#0c0708';
/** Friend: the runner and everything they fire. */
export const ALLY = '#7ff6e8';
/** Foe: enemy edges, sight lines, incoming fire. */
export const FOE = '#ff3d6e';
export const FOE_HOT = '#ff1f66';
export const PARRY = '#c9a6ff';
export const SODIUM = '#ffb25c';
export const EMBER = '#ff6a1f';
export const BONE = '#fff1dc';
export const STEEL = '#b9c4c9';
export const AMBER = '#f0b429';
export const DANGER = '#f87171';

export interface StagePalette {
  skyTop: string;
  skyMid: string;
  skyLow: string;
  /** Hazy distance, then nearer silhouettes. */
  far: string;
  mid: string;
  near: string;
  /** Lit edge along the tops of terrain. */
  edge: string;
  body: string;
  detail: string;
  glow: string;
}

export const PALETTES: Record<StageId, StagePalette> = {
  yard: {
    skyTop: '#2a0d0c',
    skyMid: '#8a2e14',
    skyLow: '#f39a45',
    far: '#a84a22',
    mid: '#702a18',
    near: '#43170f',
    edge: '#ff9a45',
    body: '#160b09',
    detail: '#3a1c12',
    glow: '#ffc27a',
  },
  train: {
    skyTop: '#0d0b1e',
    skyMid: '#3b1730',
    skyLow: '#c0532a',
    far: '#6a2a37',
    mid: '#3d1526',
    near: '#220d17',
    edge: '#ff8a55',
    body: '#12090d',
    detail: '#37181c',
    glow: '#ffb06a',
  },
  foundry: {
    skyTop: '#120605',
    skyMid: '#35100a',
    skyLow: '#8f2c0c',
    far: '#4f190c',
    mid: '#33100a',
    near: '#210b07',
    edge: '#ff7a2c',
    body: '#130807',
    detail: '#3b150b',
    glow: '#ffac3d',
  },
  skyhook: {
    skyTop: '#141a3a',
    skyMid: '#8a3448',
    skyLow: '#ffa64d',
    far: '#b0564c',
    mid: '#6d2b3b',
    near: '#3b1628',
    edge: '#ffc073',
    body: '#150b13',
    detail: '#3d1b2a',
    glow: '#ffd59a',
  },
};
