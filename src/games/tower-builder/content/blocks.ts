import type { BlockType, PowerUpType } from '../core/types';

export interface BlockInfo {
  name: string;
  /** What it changes, in few words. */
  rule: string;
  /** First floor count at which the queue can offer it. */
  from: number;
  weight: number;
  speed: number;
  gravity: number;
}

export const BLOCKS: Record<BlockType, BlockInfo> = {
  brick: {
    name: 'BRICK',
    rule: 'plain floor',
    from: 0,
    weight: 0.52,
    speed: 1,
    gravity: 1,
  },
  steel: {
    name: 'STEEL',
    rule: 'calms sway',
    from: 5,
    weight: 0.18,
    speed: 1.12,
    gravity: 1.35,
  },
  glass: {
    name: 'GLASS',
    rule: 'double, fragile',
    from: 9,
    weight: 0.16,
    speed: 1,
    gravity: 1,
  },
  garden: {
    name: 'GARDEN',
    rule: 'land it: wider',
    from: 12,
    weight: 0.14,
    speed: 1,
    gravity: 1,
  },
};

export const BLOCK_ORDER: readonly BlockType[] = [
  'brick',
  'steel',
  'glass',
  'garden',
];

export const POWERUPS: Record<PowerUpType, { name: string; color: string }> = {
  slowmo: { name: 'SLOW', color: '#2f9fb4' },
  widen: { name: 'WIDE', color: '#4f9a52' },
  perfect: { name: 'AUTO', color: '#c98b17' },
};
