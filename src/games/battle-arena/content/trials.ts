// Twelve drills, two a fighter. Each teaches one thing by asking for it.

import type { ArenaId, BossId, KindId, PersonaId } from '../sim/types';

export type GoalKind =
  | 'parry'
  | 'riposte'
  | 'break'
  | 'wall'
  | 'perfect'
  | 'back'
  | 'sweet'
  | 'hold'
  | 'trap'
  | 'burst'
  | 'tempo'
  | 'champion';

export interface Foe {
  kind: KindId;
  persona: PersonaId;
  /** Keeps its guard up until something breaks it. */
  turtle?: boolean;
}

export interface Trial {
  id: string;
  name: string;
  fighter: KindId;
  arena: ArenaId;
  goal: GoalKind;
  need: number;
  /** One short lesson, worded for keys and for touch. */
  tip: [string, string];
  foes: Foe[];
  champion?: BossId;
  traps?: boolean;
}

const duelist: Foe = { kind: 'vela', persona: 'duelist' };
const bully: Foe = { kind: 'brugg', persona: 'bully' };

export const TRIALS: Trial[] = [
  {
    id: 'vela-parry',
    name: 'Turn the Blade',
    fighter: 'vela',
    arena: 'ring',
    goal: 'parry',
    need: 4,
    tip: ['Press L as the blow lands', 'Tap Parry as the blow lands'],
    foes: [duelist],
  },
  {
    id: 'vela-riposte',
    name: 'Answer Back',
    fighter: 'vela',
    arena: 'ring',
    goal: 'riposte',
    need: 3,
    tip: ['Parry, then strike at once', 'Parry, then Hit at once'],
    foes: [duelist],
  },
  {
    id: 'brugg-break',
    name: 'Open the Guard',
    fighter: 'brugg',
    arena: 'brass',
    goal: 'break',
    need: 3,
    tip: ['Guards fold to K, the heavy', 'Guards fold to Heavy'],
    foes: [{ kind: 'vela', persona: 'duelist', turtle: true }],
  },
  {
    id: 'brugg-wall',
    name: 'Into the Wall',
    fighter: 'brugg',
    arena: 'crown',
    goal: 'wall',
    need: 3,
    tip: ['Heavy them when the wall is behind', 'Heavy them near the wall'],
    foes: [duelist, { kind: 'sable', persona: 'opportunist' }],
  },
  {
    id: 'sable-slip',
    name: 'Between Blades',
    fighter: 'sable',
    arena: 'ring',
    goal: 'perfect',
    need: 4,
    tip: ['Dodge late, with Space', 'Tap Dodge late'],
    foes: [bully, duelist],
  },
  {
    id: 'sable-back',
    name: 'Backbite',
    fighter: 'sable',
    arena: 'brass',
    goal: 'back',
    need: 6,
    tip: ['Get behind, then strike', 'Get behind, then Hit'],
    foes: [bully],
  },
  {
    id: 'oryx-sweet',
    name: 'The Far Point',
    fighter: 'oryx',
    arena: 'ring',
    goal: 'sweet',
    need: 6,
    tip: ['Strike from full reach', 'Strike from full reach'],
    foes: [bully],
  },
  {
    id: 'oryx-hold',
    name: 'Keep Away',
    fighter: 'oryx',
    arena: 'ring',
    goal: 'hold',
    need: 30,
    tip: ['Last 30 seconds. Three hits reset', 'Last 30 seconds. 3 hits reset'],
    foes: [bully, { kind: 'pell', persona: 'bully' }],
  },
  {
    id: 'juno-trap',
    name: 'Into the Fire',
    fighter: 'juno',
    arena: 'ember',
    goal: 'trap',
    need: 3,
    tip: ['Reel them over a vent with K', 'Reel them over a vent'],
    foes: [duelist, { kind: 'pell', persona: 'bully' }],
    traps: true,
  },
  {
    id: 'juno-storm',
    name: 'One Great Turn',
    fighter: 'juno',
    arena: 'ring',
    goal: 'burst',
    need: 3,
    tip: ['Gather them, then E', 'Gather them, then Sig'],
    foes: [
      { kind: 'pell', persona: 'bully' },
      { kind: 'sable', persona: 'bully' },
      { kind: 'vela', persona: 'bully' },
      { kind: 'brugg', persona: 'bully' },
    ],
  },
  {
    id: 'pell-tempo',
    name: 'Find the Beat',
    fighter: 'pell',
    arena: 'ring',
    goal: 'tempo',
    need: 2,
    tip: ['Land five without a pause', 'Land five without a pause'],
    foes: [bully, duelist],
  },
  {
    id: 'pell-warden',
    name: "The Warden's Rhythm",
    fighter: 'pell',
    arena: 'brass',
    goal: 'champion',
    need: 1,
    tip: ['Leave the red marks, then hit', 'Leave the red marks, then hit'],
    foes: [],
    champion: 'ironstag',
  },
];

export const trialById = (id: string): Trial | undefined =>
  TRIALS.find(t => t.id === id);

export const GOAL_WORDS: Record<GoalKind, string> = {
  parry: 'PARRIES',
  riposte: 'RIPOSTES',
  break: 'GUARDS BROKEN',
  wall: 'WALL SLAMS',
  perfect: 'LATE DODGES',
  back: 'BACK STRIKES',
  sweet: 'FAR POINTS',
  hold: 'SECONDS',
  trap: 'TRAPPED',
  burst: 'IN ONE TURN',
  tempo: 'TOP TEMPO',
  champion: 'CHAMPION',
};
