// Colours per fighter. Sets 0-2 are the player's (mastery unlocks the later
// two); rivals wear muted house colours so the player's never gets lost.

import type { KindId } from '../sim/types';

export interface Palette {
  cloth: string;
  light: string;
  trim: string;
  pants: string;
  skin: string;
  metal: string;
  hair: string;
  wood: string;
}

const base: Record<KindId, Palette> = {
  vela: {
    cloth: '#e0462f',
    light: '#ff7652',
    trim: '#fff0cc',
    pants: '#1f6f78',
    skin: '#c4835a',
    metal: '#f2ecdc',
    hair: '#3a2230',
    wood: '#8a5a3b',
  },
  brugg: {
    cloth: '#4e6690',
    light: '#718cb8',
    trim: '#d8c3a0',
    pants: '#54403a',
    skin: '#dba57c',
    metal: '#9aa0ad',
    hair: '#7a3f28',
    wood: '#9a6238',
  },
  sable: {
    cloth: '#6c43a8',
    light: '#9568d4',
    trim: '#ded0f6',
    pants: '#2f2546',
    skin: '#c98f68',
    metal: '#e6eef4',
    hair: '#231a30',
    wood: '#5a3d4a',
  },
  oryx: {
    cloth: '#178f80',
    light: '#32b7a2',
    trim: '#f2e3bd',
    pants: '#1f5057',
    skin: '#8d573e',
    metal: '#f0eadb',
    hair: '#221820',
    wood: '#a87344',
  },
  juno: {
    cloth: '#d0662a',
    light: '#ef8c47',
    trim: '#f0d9ae',
    pants: '#3c5a40',
    skin: '#e3ac84',
    metal: '#c9a768',
    hair: '#8c2d33',
    wood: '#6c4a35',
  },
  pell: {
    cloth: '#c22f48',
    light: '#e8546a',
    trim: '#f6dcc0',
    pants: '#383346',
    skin: '#a96a45',
    metal: '#e8dcc6',
    hair: '#1d1822',
    wood: '#7a4a35',
  },
};

const dusk: Partial<Palette> = {
  cloth: '#27406e',
  light: '#4565a4',
  trim: '#ffc6a5',
  pants: '#4a2547',
};
const ivory: Partial<Palette> = {
  cloth: '#f2e8d2',
  light: '#ffffff',
  trim: '#2a6f6a',
  pants: '#6f3b58',
};

const HOUSES: Array<Partial<Palette>> = [
  { cloth: '#6e7750', light: '#8e9a6c', trim: '#d5cfa8', pants: '#454a39' },
  { cloth: '#86586c', light: '#a97a8e', trim: '#ddc6c9', pants: '#47323f' },
  { cloth: '#566c84', light: '#7a92ab', trim: '#c9d4de', pants: '#353f52' },
  { cloth: '#8f6f55', light: '#b29075', trim: '#ddcbb0', pants: '#4d3b30' },
];

/** Each champion wears its own colours, unlike any house or player. */
const CHAMPION: Partial<Record<KindId, Partial<Palette>>> = {
  // Ironstag: forge iron and bone.
  brugg: {
    cloth: '#4a3b52',
    light: '#6b5873',
    trim: '#efe0bd',
    pants: '#2b2130',
    metal: '#b8bec9',
    wood: '#5c4350',
  },
  // The Mirage: cold glass.
  sable: {
    cloth: '#2f5a70',
    light: '#57a0b4',
    trim: '#dcfbf6',
    pants: '#1c2c42',
    metal: '#e8fbff',
  },
  // Solenne: wine and ivory.
  oryx: {
    cloth: '#9a2f48',
    light: '#d2566c',
    trim: '#fff4d8',
    pants: '#3d1830',
    metal: '#fff4d8',
  },
};

const cache = new Map<string, Palette>();

export function playerPalette(kind: KindId, set: number): Palette {
  const key = `${kind}:p${set}`;
  let p = cache.get(key);
  if (!p) {
    p = { ...base[kind], ...(set === 1 ? dusk : set === 2 ? ivory : {}) };
    cache.set(key, p);
  }
  return p;
}

export function rivalPalette(
  kind: KindId,
  variant: number,
  champion: boolean
): Palette {
  const key = `${kind}:r${variant}:${champion}`;
  let p = cache.get(key);
  if (!p) {
    p = {
      ...base[kind],
      ...(champion ? CHAMPION[kind] : HOUSES[(variant + 3) % HOUSES.length]),
    };
    cache.set(key, p);
  }
  return p;
}
