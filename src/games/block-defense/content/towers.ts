// Six towers, each with two ways to finish. The first branch is free to build;
// the second is a blueprint bought with stars.

import type { Branch, TowerKind } from '../sim/types';

export interface TowerStats {
  damage: number;
  /** Shots per second. */
  rate: number;
  /** In squares, from the block's centre. */
  range: number;
  /** Armour ignored per hit. */
  pierce?: number;
  splash?: number;
  air: boolean;
  slow?: number;
  slowTime?: number;
  dot?: number;
  freezeEvery?: number;
  mark?: number;
  bull?: boolean;
  chain?: number;
  stunEvery?: number;
  stun?: number;
  /** Bolt carries through everything in a line. */
  line?: boolean;
  /** Finishes marked targets under this share of health. */
  execute?: number;
  bomblets?: number;
  /** Reaches burrowed enemies. */
  under?: boolean;
}

export interface TowerDef {
  name: string;
  /** What it is for, short enough for a phone. */
  role: string;
  good: string;
  cost: number;
  upgrade: number;
  levels: [TowerStats, TowerStats];
  branches: Record<
    Branch,
    { name: string; note: string; cost: number; stats: TowerStats }
  >;
  /** The first map on which it can be built (1-based). */
  from: number;
}

export const TOWERS: Record<TowerKind, TowerDef> = {
  pegger: {
    name: 'Pegger',
    role: 'Quick pegs',
    good: 'Shields, flyers',
    cost: 45,
    upgrade: 45,
    from: 1,
    levels: [
      { damage: 8, rate: 1.9, range: 2.4, air: true },
      { damage: 12, rate: 2.3, range: 2.6, air: true },
    ],
    branches: {
      a: {
        name: 'Chatterbox',
        note: 'Strips shields fast',
        cost: 85,
        stats: { damage: 10, rate: 5, range: 2.7, air: true },
      },
      b: {
        name: 'Nailer',
        note: 'Heavy nails, some pierce',
        cost: 90,
        stats: { damage: 42, rate: 1.6, range: 3.1, pierce: 7, air: true },
      },
    },
  },
  mallet: {
    name: 'Mallet',
    role: 'Splash slam',
    good: 'Crowds. No flyers',
    cost: 65,
    upgrade: 60,
    from: 1,
    levels: [
      { damage: 17, rate: 0.65, range: 2.7, splash: 1, air: false },
      { damage: 33, rate: 0.72, range: 3, splash: 1.15, air: false },
    ],
    branches: {
      a: {
        name: 'Sledge',
        note: 'Huge hit, stuns',
        cost: 110,
        stats: {
          damage: 84,
          rate: 0.55,
          range: 3,
          splash: 1.35,
          stun: 0.45,
          stunEvery: 1,
          air: false,
        },
      },
      b: {
        name: 'Marble Drop',
        note: 'Four bombs, hits diggers',
        cost: 110,
        stats: {
          damage: 33,
          rate: 0.7,
          range: 3.3,
          splash: 0.75,
          bomblets: 4,
          under: true,
          air: false,
        },
      },
    },
  },
  glue: {
    name: 'Glue Pot',
    role: 'Slows',
    good: 'No sprint, hop or dig. Splash +80%',
    cost: 45,
    upgrade: 45,
    from: 2,
    levels: [
      {
        damage: 4,
        rate: 0.9,
        range: 2.4,
        splash: 0.85,
        slow: 0.45,
        slowTime: 1.8,
        air: false,
      },
      {
        damage: 6,
        rate: 1,
        range: 2.6,
        splash: 1.05,
        slow: 0.55,
        slowTime: 2,
        air: false,
      },
    ],
    branches: {
      a: {
        name: 'Tar',
        note: 'Thicker, burns over time',
        cost: 85,
        stats: {
          damage: 8,
          rate: 1,
          range: 2.8,
          splash: 1.25,
          slow: 0.62,
          slowTime: 2.4,
          dot: 14,
          air: false,
        },
      },
      b: {
        name: 'Snap Varnish',
        note: 'Every third glob freezes',
        cost: 95,
        stats: {
          damage: 8,
          rate: 1.15,
          range: 2.8,
          splash: 1.1,
          slow: 0.55,
          slowTime: 2,
          freezeEvery: 3,
          air: false,
        },
      },
    },
  },
  chalk: {
    name: 'Chalk',
    role: 'Marks targets',
    good: 'Marked: hurt more, less armour, more cogs',
    cost: 40,
    upgrade: 40,
    from: 3,
    levels: [
      { damage: 3, rate: 1.3, range: 3, mark: 0.4, air: true },
      { damage: 5, rate: 1.6, range: 3.4, mark: 0.5, air: true },
    ],
    branches: {
      a: {
        name: 'Stencil',
        note: 'Marks a whole bunch',
        cost: 80,
        stats: {
          damage: 6,
          rate: 1.5,
          range: 3.6,
          mark: 0.5,
          splash: 1.3,
          air: true,
        },
      },
      b: {
        name: 'Bullseye',
        note: 'Marks deep. Longbows crit',
        cost: 85,
        stats: {
          damage: 10,
          rate: 1.3,
          range: 4,
          mark: 0.75,
          bull: true,
          air: true,
        },
      },
    },
  },
  longbow: {
    name: 'Longbow',
    role: 'Far, heavy',
    good: 'Armour, bosses. +60% on marked',
    cost: 85,
    upgrade: 70,
    from: 4,
    levels: [
      { damage: 32, rate: 0.5, range: 3.9, pierce: 10, air: true },
      { damage: 66, rate: 0.55, range: 4.4, pierce: 14, air: true },
    ],
    branches: {
      a: {
        name: 'Ballista',
        note: 'Bolt runs through a line',
        cost: 125,
        stats: {
          damage: 108,
          rate: 0.55,
          range: 4.7,
          pierce: 20,
          line: true,
          air: true,
        },
      },
      b: {
        name: 'Marksman',
        note: 'Enormous. Finishes marked',
        cost: 135,
        stats: {
          damage: 250,
          rate: 0.42,
          range: 5.6,
          pierce: 40,
          execute: 0.2,
          air: true,
        },
      },
    },
  },
  dynamo: {
    name: 'Dynamo',
    role: 'Chain spark',
    good: 'Swarms, flyers. Inked x1.7',
    cost: 75,
    upgrade: 65,
    from: 5,
    levels: [
      { damage: 16, rate: 0.9, range: 2.3, chain: 3, air: true },
      { damage: 24, rate: 0.95, range: 2.5, chain: 3, air: true },
    ],
    branches: {
      a: {
        name: 'Arc',
        note: 'Jumps six ways',
        cost: 115,
        stats: { damage: 34, rate: 1, range: 2.8, chain: 6, air: true },
      },
      b: {
        name: 'Overload',
        note: 'Every third spark stuns',
        cost: 120,
        stats: {
          damage: 50,
          rate: 0.9,
          range: 2.7,
          chain: 3,
          stun: 0.7,
          stunEvery: 3,
          air: true,
        },
      },
    },
  },
};

export const TOWER_KINDS = Object.keys(TOWERS) as TowerKind[];

export function statsOf(
  kind: TowerKind,
  level: 1 | 2 | 3,
  branch: Branch | null
): TowerStats {
  const def = TOWERS[kind];
  if (level === 3) return def.branches[branch ?? 'a'].stats;
  return def.levels[level - 1];
}

export function towerName(
  kind: TowerKind,
  level: 1 | 2 | 3,
  branch: Branch | null
): string {
  const def = TOWERS[kind];
  if (level === 3) return def.branches[branch ?? 'a'].name;
  return level === 2 ? `${def.name} II` : def.name;
}
