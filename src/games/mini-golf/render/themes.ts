// Each hole is its own little diorama: table surface, felt and paint.

import type { ThemeId } from '../logic/types';

export type PropKind =
  | 'tree'
  | 'pine'
  | 'bush'
  | 'flowers'
  | 'rock'
  | 'cactus'
  | 'block'
  | 'marble'
  | 'mushroom'
  | 'reeds'
  | 'skull'
  | 'token'
  | 'star'
  | 'tower'
  | 'banner'
  | 'tulips'
  | 'lantern'
  | 'house'
  | 'car';

export interface Theme {
  /** The model board round the course. */
  ground: string;
  groundAlt: string;
  speck: string;
  felt: string;
  feltAlt: string;
  rail: string;
  railLight: string;
  railDark: string;
  accent: string;
  props: PropKind[];
  /** Dusk and night dioramas are lit by their lamps. */
  night?: boolean;
}

export const THEMES: Record<ThemeId, Theme> = {
  garden: {
    ground: '#8fbf4d', groundAlt: '#7cae3f', speck: '#b9dc6e',
    felt: '#3f9e4d', feltAlt: '#48aa55', rail: '#f4ead2', railLight: '#fffaf0', railDark: '#a99572',
    accent: '#e2493b', props: ['tree', 'bush', 'flowers', 'flowers', 'rock', 'mushroom'],
  },
  toybox: {
    ground: '#c9915a', groundAlt: '#b9804b', speck: '#e0ac74',
    felt: '#3d9c6b', feltAlt: '#47a875', rail: '#e8503f', railLight: '#ff8774', railDark: '#97271c',
    accent: '#2f7de1', props: ['block', 'block', 'marble', 'star', 'block', 'token'],
  },
  pond: {
    ground: '#9bc46a', groundAlt: '#88b458', speck: '#c4e08c',
    felt: '#3c9a58', feltAlt: '#46a663', rail: '#b57c48', railLight: '#dba46c', railDark: '#6c4423',
    accent: '#f4b63f', props: ['reeds', 'bush', 'flowers', 'tree', 'rock', 'reeds'],
  },
  desert: {
    ground: '#e9c57e', groundAlt: '#dfb568', speck: '#f7dda4',
    felt: '#4f9d55', feltAlt: '#5aa95f', rail: '#c8663a', railLight: '#e98e5f', railDark: '#83391c',
    accent: '#d9482f', props: ['cactus', 'rock', 'cactus', 'skull', 'rock', 'bush'],
  },
  arcade: {
    ground: '#3a2f6b', groundAlt: '#32285e', speck: '#6c5cb8',
    felt: '#1f7f8c', feltAlt: '#248c99', rail: '#f2c14e', railLight: '#ffe39a', railDark: '#a2741c',
    accent: '#ff5d8f', props: ['token', 'star', 'marble', 'token', 'star', 'block'],
  },
  castle: {
    ground: '#8b9a72', groundAlt: '#7c8b64', speck: '#aab68d',
    felt: '#3a8a52', feltAlt: '#43965c', rail: '#a9a6a0', railLight: '#d6d3cc', railDark: '#65625d',
    accent: '#b8322c', props: ['tower', 'banner', 'pine', 'rock', 'pine', 'bush'],
  },
  tulip: {
    ground: '#8cc057', groundAlt: '#7cb048', speck: '#b6da77',
    felt: '#3a9b50', feltAlt: '#44a75a', rail: '#ffffff', railLight: '#ffffff', railDark: '#9aa7b4',
    accent: '#2b6cb8', props: ['tulips', 'tulips', 'tulips', 'tree', 'bush', 'house'],
  },
  night: {
    ground: '#243447', groundAlt: '#1e2c3d', speck: '#3c5470',
    felt: '#1f6d63', feltAlt: '#257a6f', rail: '#8a6bd1', railLight: '#bda4f4', railDark: '#4a357c',
    accent: '#ffd56b', props: ['lantern', 'pine', 'mushroom', 'lantern', 'pine', 'star'], night: true,
  },
  toytown: {
    ground: '#a6cc6b', groundAlt: '#94bd58', speck: '#cbe690',
    felt: '#3d9d55', feltAlt: '#47a960', rail: '#3f77c4', railLight: '#77a9ec', railDark: '#23487e',
    accent: '#e2493b', props: ['house', 'car', 'tree', 'house', 'flowers', 'bush'],
  },
};
