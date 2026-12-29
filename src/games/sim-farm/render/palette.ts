// Each season is its own tin of paint. The whole valley is repainted from it.

export interface Palette {
  skyTop: string;
  skyLow: string;
  sun: string;
  cloud: string;
  far: string;
  farCap: string;
  hill: string;
  hillNear: string;
  patch: readonly string[];
  meadow: string;
  meadowDark: string;
  meadowLight: string;
  grass: string;
  path: string;
  trunk: string;
  crowns: readonly string[];
  /** Flower or fruit specks in the trees and grass. */
  speck: readonly string[];
  water: string;
  waterLight: string;
  soil: string;
  soilWet: string;
  /** Snow lying on roofs and ground. */
  snow: boolean;
}

export const PALETTES: readonly Palette[] = [
  {
    skyTop: '#8fc4e0',
    skyLow: '#f6e6c4',
    sun: '#ffe9a0',
    cloud: '#fff7e6',
    far: '#93a9c4',
    farCap: '#eef1f0',
    hill: '#9dbb78',
    hillNear: '#84ab5c',
    patch: ['#b7cf78', '#cadb8a', '#97b766', '#e2d98a'],
    meadow: '#8db658',
    meadowDark: '#6f9a47',
    meadowLight: '#b4d172',
    grass: '#5f8f3c',
    path: '#d9b98a',
    trunk: '#7a5238',
    crowns: ['#f2b8c6', '#f7cdd6', '#86b05a', '#a5c66a'],
    speck: ['#fff1f4', '#ffd766', '#f29ab0', '#ffffff'],
    water: '#6fa8c0',
    waterLight: '#b7dbe0',
    soil: '#a8714a',
    soilWet: '#70462f',
    snow: false,
  },
  {
    skyTop: '#5fa8dc',
    skyLow: '#f9e9b0',
    sun: '#fff0a8',
    cloud: '#fffaf0',
    far: '#7f9cbc',
    farCap: '#c9d3dc',
    hill: '#87a84e',
    hillNear: '#6f9a3e',
    patch: ['#e6c65a', '#f2d86c', '#8fae4a', '#c9b84e'],
    meadow: '#7fa843',
    meadowDark: '#5d8a32',
    meadowLight: '#a9c657',
    grass: '#4c7d2c',
    path: '#dcb779',
    trunk: '#6e4830',
    crowns: ['#4f8a3c', '#64993f', '#3f7a3a', '#7aa844'],
    speck: ['#ffe36a', '#ff8a5c', '#ffffff', '#e2557a'],
    water: '#4f9cc0',
    waterLight: '#a6d8de',
    soil: '#b0764a',
    soilWet: '#76482e',
    snow: false,
  },
  {
    skyTop: '#8ea9c4',
    skyLow: '#f7d59a',
    sun: '#ffce7a',
    cloud: '#fbe7cc',
    far: '#8d86a8',
    farCap: '#d9cfd4',
    hill: '#b99a4c',
    hillNear: '#a58640',
    patch: ['#c97b38', '#dca14a', '#9c8a3e', '#b4562f'],
    meadow: '#a99a46',
    meadowDark: '#8a7a34',
    meadowLight: '#cdb95a',
    grass: '#7c6a2a',
    path: '#d2a66e',
    trunk: '#63402c',
    crowns: ['#d4622c', '#e8912f', '#b23f2a', '#e7b539'],
    speck: ['#f4a13a', '#c8462c', '#ffd766', '#8f5a2a'],
    water: '#62899e',
    waterLight: '#a9c4c6',
    soil: '#9c623f',
    soilWet: '#663c29',
    snow: false,
  },
  {
    skyTop: '#7d93b8',
    skyLow: '#e7dbe0',
    sun: '#fdf0d0',
    cloud: '#eef0f6',
    far: '#8894b2',
    farCap: '#f6f7fb',
    hill: '#cdd8e6',
    hillNear: '#dce5ee',
    patch: ['#e8eef5', '#c3d0e0', '#d5dfea', '#f4f6fa'],
    meadow: '#dfe7ee',
    meadowDark: '#bccada',
    meadowLight: '#f6f8fb',
    grass: '#94a58c',
    path: '#c8b6a6',
    trunk: '#5a4240',
    crowns: ['#3f6658', '#52776a', '#345a50', '#6b8a80'],
    speck: ['#ffffff', '#cdd9ea', '#b8463c', '#ffffff'],
    water: '#8fb1c9',
    waterLight: '#e4f1f6',
    soil: '#8d6a5a',
    soilWet: '#604840',
    snow: true,
  },
];

/** Ink, paper and wood: the frame around every season. */
export const INK = '#3d2a22';
export const INK_SOFT = '#6b5345';
export const PAPER = '#f7ebcf';
export const PAPER_DEEP = '#ecd9ae';
export const WOOD = '#9a6a43';
export const WOOD_DARK = '#6e4a30';
export const AMBER = '#e8a417';
export const RED = '#b3362c';
export const GREEN = '#3f7d46';
export const BLUE = '#2f6f96';
