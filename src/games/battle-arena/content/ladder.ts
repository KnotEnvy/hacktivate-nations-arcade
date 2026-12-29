// The gauntlet, rung by rung. Gates open as the sand thins, so a bout moves
// from an opening duel to a crowd and back down to the last few.

import type { ArenaId, BossId } from '../sim/types';

export type Twist = 'none' | 'tag' | 'relic' | 'demand';

export interface Gate {
  count: number;
  /** Opens once this many rivals or fewer still stand (0 for the first). */
  when: number;
}

export interface Rung {
  arena: ArenaId;
  title: string;
  /** What this bout asks of you, in a few words. */
  call: string;
  twist: Twist;
  gates: Gate[];
  hp: number;
  champion?: BossId | 'nemesis';
  scene?: 'opening' | 'middle' | 'last';
}

export const LADDER: Rung[] = [
  {
    arena: 'ring',
    title: 'First Sand',
    call: 'An old rival waits',
    twist: 'none',
    gates: [{ count: 1, when: 0 }],
    hp: 3.8,
    scene: 'opening',
  },
  {
    arena: 'brass',
    title: 'Three Knives',
    call: 'One, then two more',
    twist: 'none',
    gates: [
      { count: 1, when: 0 },
      { count: 2, when: 0 },
    ],
    hp: 3.1,
  },
  {
    arena: 'salt',
    title: 'Paired Blades',
    call: 'Fell one, its partner rages',
    twist: 'tag',
    gates: [
      { count: 2, when: 0 },
      { count: 2, when: 1 },
    ],
    hp: 2.6,
  },
  {
    arena: 'brass',
    title: 'The Warden',
    call: 'Learn his charge',
    twist: 'none',
    gates: [],
    hp: 1,
    champion: 'ironstag',
  },
  {
    arena: 'ember',
    title: 'The Relic',
    call: 'Hold its circle',
    twist: 'relic',
    gates: [
      { count: 3, when: 0 },
      { count: 2, when: 1 },
    ],
    hp: 2.6,
    scene: 'middle',
  },
  {
    arena: 'ring',
    title: "The Crowd's Call",
    call: 'Give them what they ask',
    twist: 'demand',
    gates: [
      { count: 3, when: 0 },
      { count: 2, when: 1 },
    ],
    hp: 2.7,
  },
  {
    arena: 'salt',
    title: 'The Mirage',
    call: 'Watch for the shadow',
    twist: 'none',
    gates: [],
    hp: 1,
    champion: 'mirage',
  },
  {
    arena: 'ember',
    title: 'The Grand Melee',
    call: 'Seven, through three gates',
    twist: 'demand',
    gates: [
      { count: 4, when: 0 },
      { count: 2, when: 2 },
      { count: 1, when: 1 },
    ],
    hp: 2.4,
  },
  {
    arena: 'crown',
    title: 'The Last Gate',
    call: 'This one is personal',
    twist: 'none',
    gates: [],
    hp: 1,
    champion: 'nemesis',
    scene: 'last',
  },
];
