// Blueprints are bought with stars. Each opens a way of playing rather than
// only raising numbers.

import type { Crest, TowerKind } from '../sim/types';

export type BlueprintId =
  | 'nailer'
  | 'marbles'
  | 'snap'
  | 'bullseye'
  | 'marksman'
  | 'overload'
  | 'lookout'
  | 'mint'
  | 'varnish'
  | 'dowel'
  | 'claw'
  | 'drawer'
  | 'spares'
  | 'chest'
  | 'overtime';

export interface Blueprint {
  id: BlueprintId;
  name: string;
  note: string;
  cost: number;
  tower?: TowerKind;
  crest?: Crest;
}

export const BLUEPRINTS: readonly Blueprint[] = [
  {
    id: 'nailer',
    name: 'Nailer',
    note: 'Second Pegger finish: armour piercing nails',
    cost: 3,
    tower: 'pegger',
  },
  {
    id: 'dowel',
    name: 'Dowels',
    note: 'Single-square blocks join your set',
    cost: 3,
  },
  {
    id: 'lookout',
    name: 'Lookout crest',
    note: 'Bastions that see the unseen',
    cost: 3,
    crest: 'lookout',
  },
  {
    id: 'marbles',
    name: 'Marble Drop',
    note: 'Second Mallet finish: cluster bombs',
    cost: 4,
    tower: 'mallet',
  },
  {
    id: 'snap',
    name: 'Snap Varnish',
    note: 'Second Glue finish: freezes',
    cost: 4,
    tower: 'glue',
  },
  {
    id: 'claw',
    name: 'Claw Hammer',
    note: 'Pull up one block square per wave',
    cost: 4,
  },
  {
    id: 'mint',
    name: 'Penny Mint crest',
    note: 'Bastions that earn extra cogs',
    cost: 4,
    crest: 'mint',
  },
  {
    id: 'bullseye',
    name: 'Bullseye',
    note: 'Second Chalk finish: deep marks',
    cost: 5,
    tower: 'chalk',
  },
  {
    id: 'spares',
    name: 'Spare Parts',
    note: 'Start every map with 50 more cogs',
    cost: 5,
  },
  {
    id: 'varnish',
    name: 'Varnish Moat crest',
    note: 'Bastions that slow',
    cost: 5,
    crest: 'varnish',
  },
  {
    id: 'drawer',
    name: 'Fourth Drawer',
    note: 'Hold four blocks, not three',
    cost: 5,
  },
  {
    id: 'marksman',
    name: 'Marksman',
    note: 'Second Longbow finish: one great shot',
    cost: 6,
    tower: 'longbow',
  },
  {
    id: 'overload',
    name: 'Overload',
    note: 'Second Dynamo finish: stunning sparks',
    cost: 6,
    tower: 'dynamo',
  },
  {
    id: 'chest',
    name: 'Iron-bound Box',
    note: 'The toy box takes 5 more bites',
    cost: 6,
  },
  {
    id: 'overtime',
    name: 'Overtime',
    note: 'A bonus block every third wave',
    cost: 8,
  },
];

export const BRANCH_B: Record<TowerKind, BlueprintId> = {
  pegger: 'nailer',
  mallet: 'marbles',
  glue: 'snap',
  chalk: 'bullseye',
  longbow: 'marksman',
  dynamo: 'overload',
};

export const isBlueprintId = (value: unknown): value is BlueprintId =>
  BLUEPRINTS.some(b => b.id === value);
