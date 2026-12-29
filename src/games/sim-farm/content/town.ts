// The town: who asks for things, and the nine projects that wake the valley up.

import type { GoodId } from './goods';

export const VILLAGER_IDS = [
  'hazel',
  'fennel',
  'rosa',
  'odo',
  'juniper',
  'birch',
] as const;
export type VillagerId = (typeof VILLAGER_IDS)[number];

export interface Villager {
  id: VillagerId;
  name: string;
  /** Goods this person likes to order. */
  wants: readonly GoodId[];
}

export const VILLAGERS: Record<VillagerId, Villager> = {
  hazel: {
    id: 'hazel',
    name: 'Aunt Hazel',
    wants: ['potato', 'carrot', 'radish', 'kale', 'honey'],
  },
  fennel: {
    id: 'fennel',
    name: 'Mayor Fennel',
    wants: ['pumpkin', 'melon', 'cake', 'cloth', 'sunflower'],
  },
  rosa: {
    id: 'rosa',
    name: 'Rosa the baker',
    wants: ['wheat', 'flour', 'egg', 'strawberry', 'bread'],
  },
  odo: {
    id: 'odo',
    name: 'Odo the innkeeper',
    wants: ['lettuce', 'tomato', 'cheese', 'cabbage', 'pickles'],
  },
  juniper: {
    id: 'juniper',
    name: 'Juniper the grocer',
    wants: ['peas', 'beans', 'corn', 'milk', 'jam'],
  },
  birch: {
    id: 'birch',
    name: 'Old Birch',
    wants: ['wool', 'oil', 'corn', 'clover', 'wheat'],
  },
};

export const GOAL_IDS = [
  'bridge',
  'bakery',
  'school',
  'fair',
  'windmill',
  'clinic',
  'banquet',
  'lanterns',
  'granary',
] as const;
export type GoalId = (typeof GOAL_IDS)[number];

export interface Goal {
  id: GoalId;
  /** Year it appears on the board (1-3). Unfinished ones stay. */
  year: 1 | 2 | 3;
  name: string;
  asks: ReadonlyArray<readonly [GoodId, number]>;
  money: number;
  perk: string;
}

export const GOALS: Record<GoalId, Goal> = {
  bridge: {
    id: 'bridge',
    year: 1,
    name: 'Mend the bridge',
    asks: [['potato', 16]],
    money: 120,
    perk: 'Buyers cross: prices +8%',
  },
  bakery: {
    id: 'bakery',
    year: 1,
    name: 'Open the bakery',
    asks: [['wheat', 32]],
    money: 60,
    perk: 'Tilly will work for you',
  },
  school: {
    id: 'school',
    year: 1,
    name: 'School lunches',
    asks: [
      ['radish', 24],
      ['carrot', 30],
    ],
    money: 0,
    perk: 'Children help: +4 energy',
  },
  fair: {
    id: 'fair',
    year: 2,
    name: 'The cheese fair',
    asks: [
      ['milk', 14],
      ['egg', 20],
    ],
    money: 150,
    perk: 'Animal goods +12%',
  },
  windmill: {
    id: 'windmill',
    year: 2,
    name: 'Raise the windmill',
    asks: [['corn', 40]],
    money: 600,
    perk: 'Wind pump: +10 water',
  },
  clinic: {
    id: 'clinic',
    year: 2,
    name: 'Clinic pantry',
    asks: [
      ['jam', 8],
      ['pickles', 8],
    ],
    money: 0,
    perk: '+2 compost a day',
  },
  banquet: {
    id: 'banquet',
    year: 3,
    name: 'Valley banquet',
    asks: [
      ['cake', 6],
      ['cheese', 10],
      ['pumpkin', 12],
    ],
    money: 7000,
    perk: 'Orders pay +20%',
  },
  lanterns: {
    id: 'lanterns',
    year: 3,
    name: 'Lantern night',
    asks: [
      ['cloth', 8],
      ['oil', 8],
    ],
    money: 6000,
    perk: 'The valley glows',
  },
  granary: {
    id: 'granary',
    year: 3,
    name: 'The great granary',
    asks: [
      ['wheat', 100],
      ['corn', 80],
      ['potato', 60],
    ],
    money: 14000,
    perk: 'Goods never spoil',
  },
};
