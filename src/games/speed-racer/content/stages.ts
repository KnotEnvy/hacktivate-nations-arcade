/**
 * The coast road, one evening end to end: seven sections that run from golden
 * hour to a snowbound night. A road piece is [metres, bend, climb in metres].
 */
import type { MusicName } from '@/services/AudioManager';

export type Surface = 'road' | 'bridge' | 'water' | 'ice';

export type PropKind =
  | 'palm'
  | 'bush'
  | 'pine'
  | 'snowPine'
  | 'lamp'
  | 'sign'
  | 'billboard'
  | 'tower'
  | 'block'
  | 'hut'
  | 'lighthouse'
  | 'rock'
  | 'snowRock'
  | 'crane'
  | 'boxes'
  | 'buoy'
  | 'sail'
  | 'pylon'
  | 'cable';

export interface Look {
  skyTop: string;
  skyMid: string;
  skyLow: string;
  sun: string | null;
  stars: boolean;
  far: string;
  near: string;
  /** Lit windows on the skyline, snow caps on peaks. */
  skyline: 'isles' | 'city' | 'peaks' | 'snow';
  ground: [string, string];
  /** The other side of the road, where it differs (sea beside the coast). */
  rightGround?: [string, string];
  road: [string, string];
  rumble: [string, string];
  lane: string;
  fog: string;
}

export interface Foes {
  /** Seconds between arrivals. */
  every: number;
  ram: number;
  shooter: number;
  armored: number;
  civilians: number;
  mines?: boolean;
}

export type RivalId = 'vesper' | 'brutus' | 'nox';

export interface Stage {
  id: string;
  name: string;
  line: string;
  surface: Surface;
  look: Look;
  music: MusicName;
  foes: Foes;
  rival?: RivalId;
  chopper?: boolean;
  props: ReadonlyArray<{ kind: PropKind; every: number; offset: number; side: 'both' | 'left' | 'right' | 'alternate' }>;
  road: ReadonlyArray<readonly [number, number, number]>;
}

export const STAGES: readonly Stage[] = [
  {
    id: 'neon-highway',
    name: 'NEON HIGHWAY',
    line: 'Golden hour on the coast',
    surface: 'road',
    music: 'action_chase',
    foes: { every: 3.4, ram: 1, shooter: 0, armored: 0, civilians: 0.45 },
    look: {
      skyTop: '#2a2a72', skyMid: '#d8517a', skyLow: '#ffc46b', sun: '#fff0a8', stars: false,
      far: '#7a3b73', near: '#4a2456', skyline: 'isles',
      ground: ['#c9824f', '#bd7647'], rightGround: ['#2d6f93', '#276487'],
      road: ['#4a3f57', '#463b53'], rumble: ['#f2e3c6', '#e2557a'], lane: '#ffe9b0', fog: '#f59a72',
    },
    props: [
      { kind: 'palm', every: 36, offset: 1.55, side: 'alternate' },
      { kind: 'bush', every: 14, offset: 1.45, side: 'left' },
      { kind: 'palm', every: 52, offset: 2.9, side: 'left' },
      { kind: 'sign', every: 420, offset: 1.7, side: 'left' },
      { kind: 'hut', every: 120, offset: 2.4, side: 'left' },
      { kind: 'billboard', every: 560, offset: 2.1, side: 'left' },
      { kind: 'lamp', every: 72, offset: 1.75, side: 'right' },
      { kind: 'sail', every: 170, offset: 3.4, side: 'right' },
      { kind: 'lighthouse', every: 1900, offset: 2.8, side: 'right' },
    ],
    road: [
      [500, 0, 0], [500, 0.012, 0], [350, 0, 14], [550, -0.016, -14], [400, 0, 0],
      [500, 0.022, 10], [400, 0, -10], [600, -0.02, 0], [700, 0, 0],
    ],
  },
  {
    id: 'neon-city',
    name: 'NEON CITY',
    line: 'Downtown lights up',
    surface: 'road',
    music: 'action_chase',
    foes: { every: 2.5, ram: 0.6, shooter: 0.4, armored: 0, civilians: 0.45 },
    rival: 'vesper',
    look: {
      skyTop: '#0e0b33', skyMid: '#47247a', skyLow: '#e0578f', sun: '#ff9ec4', stars: true,
      far: '#2b1758', near: '#190f3d', skyline: 'city',
      ground: ['#201a40', '#1c1739'], road: ['#32304a', '#2e2c45'],
      rumble: ['#54e4f0', '#ff4fa3'], lane: '#9df3ff', fog: '#6b2f7c',
    },
    props: [
      { kind: 'block', every: 34, offset: 2.5, side: 'both' },
      { kind: 'lamp', every: 60, offset: 1.65, side: 'alternate' },
      { kind: 'billboard', every: 370, offset: 1.75, side: 'right' },
    ],
    road: [
      [350, 0, 0], [350, 0.03, 0], [300, -0.03, 0], [500, 0, 16], [400, 0.028, -16],
      [300, 0, 0], [500, -0.036, 8], [300, 0.02, -8], [600, -0.022, 0], [900, 0, 0],
    ],
  },
  {
    id: 'steel-span',
    name: 'STEEL SPAN',
    line: 'Armour on the bridge',
    surface: 'bridge',
    music: 'epic_tension',
    foes: { every: 2.4, ram: 0.45, shooter: 0.3, armored: 0.25, civilians: 0.3 },
    chopper: true,
    look: {
      skyTop: '#152754', skyMid: '#8d4f86', skyLow: '#ff9a6a', sun: '#ffd9a0', stars: false,
      far: '#4b3566', near: '#2c2450', skyline: 'city',
      ground: ['#244b74', '#20436a'], road: ['#4b4a5a', '#474657'],
      rumble: ['#f2b23c', '#2c2a36'], lane: '#f4ecd8', fog: '#b96b7f',
    },
    props: [
      { kind: 'cable', every: 20, offset: 1.18, side: 'both' },
      { kind: 'pylon', every: 320, offset: 1.3, side: 'both' },
      { kind: 'sail', every: 180, offset: 5, side: 'both' },
    ],
    road: [
      [500, 0, 22], [700, 0.008, 14], [500, 0, -10], [700, -0.01, -26], [500, 0, 20],
      [600, 0.012, -20], [1000, 0, 0],
    ],
  },
  {
    id: 'sunset-coast',
    name: 'SUNSET COAST',
    line: 'Cliffs, harbour, last light',
    surface: 'road',
    music: 'epic_heroic',
    foes: { every: 2.1, ram: 0.55, shooter: 0.3, armored: 0.15, civilians: 0.4 },
    rival: 'brutus',
    look: {
      skyTop: '#241f5e', skyMid: '#b23a6d', skyLow: '#ff8a4c', sun: '#ffd25a', stars: false,
      far: '#5a2a66', near: '#341a4a', skyline: 'isles',
      ground: ['#8d4a4a', '#843f45'], rightGround: ['#1f5478', '#1b4a6d'],
      road: ['#3f364e', '#3b324a'], rumble: ['#ffd9a8', '#c8466a'], lane: '#ffe2a0', fog: '#c75a68',
    },
    props: [
      { kind: 'rock', every: 36, offset: 1.9, side: 'left' },
      { kind: 'bush', every: 18, offset: 1.4, side: 'left' },
      { kind: 'palm', every: 56, offset: 1.5, side: 'right' },
      { kind: 'crane', every: 300, offset: 3, side: 'left' },
      { kind: 'boxes', every: 210, offset: 2.1, side: 'left' },
      { kind: 'sail', every: 190, offset: 3.2, side: 'right' },
    ],
    road: [
      [300, 0, 0], [500, 0.034, 20], [400, -0.038, 0], [400, 0.026, -20], [300, 0, 26],
      [500, -0.042, -10], [400, 0.04, -16], [500, -0.02, 0], [1200, 0, 0],
    ],
  },
  {
    id: 'open-sea',
    name: 'OPEN SEA',
    line: 'The car takes to the water',
    surface: 'water',
    music: 'casual_chill',
    foes: { every: 2.1, ram: 0.6, shooter: 0.4, armored: 0, civilians: 0.3, mines: true },
    look: {
      skyTop: '#101c4d', skyMid: '#5a3c86', skyLow: '#f07c78', sun: '#ffc9a0', stars: true,
      far: '#33265c', near: '#1f1b48', skyline: 'isles',
      ground: ['#163a63', '#143459'], road: ['#1f5f8c', '#1c5884'],
      rumble: ['#bfeaf2', '#2a78a0'], lane: '#8fd6e6', fog: '#6a4a80',
    },
    props: [
      { kind: 'buoy', every: 36, offset: 1.18, side: 'both' },
      { kind: 'sail', every: 150, offset: 3, side: 'both' },
      { kind: 'lighthouse', every: 1500, offset: 4, side: 'left' },
      { kind: 'rock', every: 130, offset: 2.4, side: 'alternate' },
    ],
    road: [
      [500, 0, 0], [600, 0.018, 3], [500, -0.024, -3], [400, 0, 4], [700, 0.02, -4],
      [500, -0.02, 0], [1300, 0, 0],
    ],
  },
  {
    id: 'alpine-pass',
    name: 'ALPINE PASS',
    line: 'Switchbacks into the night',
    surface: 'road',
    music: 'action_intense',
    foes: { every: 1.9, ram: 0.45, shooter: 0.35, armored: 0.2, civilians: 0.35 },
    chopper: true,
    look: {
      skyTop: '#070c2a', skyMid: '#23306a', skyLow: '#a65a8c', sun: null, stars: true,
      far: '#2b3568', near: '#18214a', skyline: 'peaks',
      ground: ['#1e3f42', '#1a3739'], road: ['#343a4c', '#303648'],
      rumble: ['#e8e4d8', '#b8434f'], lane: '#f2e9c0', fog: '#3a3a6c',
    },
    props: [
      { kind: 'pine', every: 22, offset: 1.6, side: 'alternate' },
      { kind: 'pine', every: 34, offset: 2.6, side: 'both' },
      { kind: 'rock', every: 140, offset: 1.5, side: 'alternate' },
      { kind: 'sign', every: 500, offset: 1.6, side: 'right' },
    ],
    road: [
      [300, 0, 0], [400, 0.044, 34], [350, -0.05, 20], [300, 0.03, -30], [400, -0.044, 40],
      [350, 0.05, -20], [500, -0.03, -44], [400, 0.02, 0], [1500, 0, 0],
    ],
  },
  {
    id: 'frost-pass',
    name: 'FROST PASS',
    line: 'Black ice. Nox is waiting.',
    surface: 'ice',
    music: 'sports_competitive',
    foes: { every: 2.3, ram: 0.5, shooter: 0.5, armored: 0, civilians: 0.2 },
    rival: 'nox',
    look: {
      skyTop: '#030718', skyMid: '#10284a', skyLow: '#2f7f86', sun: null, stars: true,
      far: '#4a6590', near: '#25395f', skyline: 'snow',
      ground: ['#b9cbe0', '#afc2da'], road: ['#46536c', '#414e66'],
      rumble: ['#ffffff', '#3f6fae'], lane: '#d8ecff', fog: '#31587a',
    },
    props: [
      { kind: 'snowPine', every: 26, offset: 1.6, side: 'alternate' },
      { kind: 'snowPine', every: 40, offset: 2.7, side: 'both' },
      { kind: 'snowRock', every: 120, offset: 1.5, side: 'alternate' },
      { kind: 'lamp', every: 90, offset: 1.65, side: 'alternate' },
    ],
    road: [
      [400, 0, 0], [500, 0.026, 18], [500, -0.03, -18], [400, 0, 24], [600, 0.02, -24],
      [500, -0.024, 0], [1600, 0, 0],
    ],
  },
];
