import type { Kind } from '../logic/pieces';

export const CELL = 28;
export const WELL = { x: 260, y: 24, w: CELL * 10, h: CELL * 20 };
export const LEFT = { x: 24, w: 208 };
export const RIGHT = { x: 568, w: 208 };

export interface Glass {
  core: string;
  mid: string;
  edge: string;
}

export const GLASS: Record<Kind, Glass> = {
  I: { core: '#ffd9e4', mid: '#ff5d8f', edge: '#96164a' },
  O: { core: '#d2fff6', mid: '#2ccfb9', edge: '#07645c' },
  T: { core: '#efffd2', mid: '#8fd944', edge: '#356c10' },
  S: { core: '#d6e1ff', mid: '#4f7bff', edge: '#172892' },
  Z: { core: '#efdfff', mid: '#a567fb', edge: '#46178f' },
  J: { core: '#ffe4cb', mid: '#ff8838', edge: '#973806' },
  L: { core: '#ffffff', mid: '#bdd2e8', edge: '#546b86' },
};

export interface Mood {
  name: string;
  top: string;
  bottom: string;
  lamp: string;
  air: 'motes' | 'bubbles' | 'fireflies' | 'rain' | 'stars';
}

/** One per level, round and round: the cabinet's light is the progression. */
export const MOODS: Mood[] = [
  {
    name: 'Lamplight',
    top: '#2a1519',
    bottom: '#0b0608',
    lamp: '#ff9472',
    air: 'motes',
  },
  {
    name: 'Moonwater',
    top: '#0b2140',
    bottom: '#040812',
    lamp: '#6fbaff',
    air: 'bubbles',
  },
  {
    name: 'Glasshouse',
    top: '#0c2a1c',
    bottom: '#030b07',
    lamp: '#62e59c',
    air: 'fireflies',
  },
  {
    name: 'Neon Rain',
    top: '#2a0e3a',
    bottom: '#08040f',
    lamp: '#ff58c8',
    air: 'rain',
  },
  {
    name: 'Northlight',
    top: '#0a2a33',
    bottom: '#0a0820',
    lamp: '#8f9dff',
    air: 'stars',
  },
];

export const moodIndex = (level: number): number => (level - 1) % MOODS.length;

export const INK = '#f3efe9';
export const MUTED = '#b9b3c2';
export const DANGER = '#ff5a5f';
export const PEWTER = '#8b8fa3';
