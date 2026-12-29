import type { ArenaId } from '../sim/types';

export interface ArenaSpec {
  id: ArenaId;
  name: string;
  trap: string;
  warning: string;
  sky: [string, string];
  floor: string;
  floorDark: string;
  line: string;
  wall: string;
  wallDark: string;
  banner: string;
  banner2: string;
  crowd: string[];
}

export const ARENAS: Record<ArenaId, ArenaSpec> = {
  ring: {
    id: 'ring',
    name: 'The Bleached Ring',
    trap: 'Spike plates',
    warning: 'Plates shiver before the spikes rise.',
    sky: ['#f3dfb2', '#eebf8c'],
    floor: '#e8cf9c',
    floorDark: '#d9b97f',
    line: '#c49d66',
    wall: '#c4704a',
    wallDark: '#8f4634',
    banner: '#2f6f73',
    banner2: '#f4ead2',
    crowd: ['#8f4634', '#2f6f73', '#f4ead2', '#5b3a63', '#d98a5b'],
  },
  brass: {
    id: 'brass',
    name: 'The Brass Yard',
    trap: 'Sweeping arm',
    warning: 'The padded arm never stops. Dodge through it.',
    sky: ['#cfe3d6', '#f1dcae'],
    floor: '#dcc79e',
    floorDark: '#c4a877',
    line: '#a98a5b',
    wall: '#4f7c75',
    wallDark: '#2e5450',
    banner: '#a23e48',
    banner2: '#f4ead2',
    crowd: ['#2e5450', '#a23e48', '#f4ead2', '#6b4a3a', '#7fb3a4'],
  },
  ember: {
    id: 'ember',
    name: 'Ember Terrace',
    trap: 'Flame vents',
    warning: 'Vents glow before they breathe fire.',
    sky: ['#e98b6d', '#6d3b6b'],
    floor: '#d8a67a',
    floorDark: '#bf845f',
    line: '#9c6049',
    wall: '#6d3b5f',
    wallDark: '#45254a',
    banner: '#f1b88c',
    banner2: '#2b1d3a',
    crowd: ['#45254a', '#e98b6d', '#f6d9b8', '#8c3f52', '#2b1d3a'],
  },
  salt: {
    id: 'salt',
    name: 'The Salt Mirror',
    trap: 'Sinks and geysers',
    warning: 'Wet salt slows you. Bubbling salt throws you.',
    sky: ['#bcd8e8', '#f6e9dc'],
    floor: '#f0e8db',
    floorDark: '#dbd0c0',
    line: '#b9ab99',
    wall: '#7d8fb3',
    wallDark: '#4d5a82',
    banner: '#d0675a',
    banner2: '#fbf6ee',
    crowd: ['#4d5a82', '#d0675a', '#fbf6ee', '#7d8fb3', '#3c3550'],
  },
  crown: {
    id: 'crown',
    name: 'Crown of Dust',
    trap: 'Millstone run',
    warning: 'A stone rolls along the marked lane.',
    sky: ['#3b2a52', '#c4566a'],
    floor: '#cfa58a',
    floorDark: '#b18370',
    line: '#8c5e57',
    wall: '#3b2a52',
    wallDark: '#241838',
    banner: '#e8d5b5',
    banner2: '#a23e48',
    crowd: ['#241838', '#c4566a', '#e8d5b5', '#5b4278', '#2f6f73'],
  },
};
