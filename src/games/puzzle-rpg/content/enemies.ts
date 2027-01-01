import type { Element } from './elements';

export type IntentKind =
  | 'strike'
  | 'sweep'
  | 'guard'
  | 'veil'
  | 'blot'
  | 'cinder'
  | 'chain'
  | 'gust'
  | 'shroud'
  | 'mend'
  | 'summon'
  | 'drain';

export interface Intent {
  kind: IntentKind;
  /** Damage, armour, veil layers, tile count or healing, by kind. */
  n: number;
}

export type EnemyLook =
  | 'blot'
  | 'reed'
  | 'toad'
  | 'heron'
  | 'ash'
  | 'imp'
  | 'root'
  | 'stag'
  | 'husk'
  | 'chime'
  | 'crab'
  | 'warden'
  | 'hawk'
  | 'sprite'
  | 'spider'
  | 'moth'
  | 'mothmother'
  | 'echo'
  | 'wisp'
  | 'eater'
  | 'keeper';

/** The only stroke a great foe still feels, once it has turned. */
export type BossRule = 'line' | 'long' | 'hook' | 'zigzag' | 'ring';

export interface Turning {
  rule: BossRule;
  /** Share of health at which it takes hold. */
  at: number;
  /** Stays on screen for the rest of the fight. */
  chip: string;
  banner: string;
}

export interface EnemyDef {
  id: EnemyLook;
  name: string;
  hp: number;
  /** Turns between actions. */
  pace: number;
  pattern: Intent[];
  weak: Element | null;
  resist: Element | null;
  /** Flat damage shaved from every hit until pierced by a Line. */
  armor?: number;
  veil?: number;
  xp: number;
  boss?: boolean;
  turning?: Turning;
  /** Drawn size relative to a normal foe. */
  size: number;
}

const i = (kind: IntentKind, n: number): Intent => ({ kind, n });

export const ENEMIES: Record<EnemyLook, EnemyDef> = {
  // Paper Marsh
  blot: {
    id: 'blot',
    name: 'Blotling',
    hp: 52,
    pace: 2,
    pattern: [i('strike', 9)],
    weak: 'ember',
    resist: null,
    xp: 14,
    size: 0.85,
  },
  reed: {
    id: 'reed',
    name: 'Reed Lurker',
    hp: 66,
    pace: 2,
    pattern: [i('blot', 3), i('strike', 11)],
    weak: 'ember',
    resist: 'tide',
    xp: 18,
    size: 1,
  },
  toad: {
    id: 'toad',
    name: 'Mire Toad',
    hp: 92,
    pace: 3,
    pattern: [i('sweep', 7), i('guard', 22)],
    weak: 'bough',
    resist: 'tide',
    xp: 24,
    size: 1.1,
  },
  heron: {
    id: 'heron',
    name: 'The Still Heron',
    hp: 330,
    pace: 1,
    pattern: [i('strike', 16), i('blot', 4), i('guard', 36), i('sweep', 10)],
    weak: 'ember',
    resist: 'tide',
    xp: 90,
    boss: true,
    turning: { rule: 'line', at: 0.5, chip: 'Only a Line bites', banner: 'It stands on guard. Draw straight.' },
    size: 1.7,
  },
  // Cinder Orchard
  ash: {
    id: 'ash',
    name: 'Ashling',
    hp: 88,
    pace: 2,
    pattern: [i('cinder', 2), i('strike', 13)],
    weak: 'tide',
    resist: 'ember',
    xp: 26,
    size: 0.9,
  },
  imp: {
    id: 'imp',
    name: 'Charred Imp',
    hp: 70,
    pace: 1,
    pattern: [i('strike', 7)],
    weak: 'tide',
    resist: 'ember',
    xp: 24,
    size: 0.85,
  },
  root: {
    id: 'root',
    name: 'Grieving Root',
    hp: 120,
    pace: 2,
    pattern: [i('mend', 28), i('strike', 16)],
    weak: 'ember',
    resist: 'bough',
    xp: 30,
    size: 1.1,
  },
  stag: {
    id: 'stag',
    name: 'The Hollow Stag',
    hp: 650,
    pace: 1,
    pattern: [i('cinder', 3), i('strike', 26), i('sweep', 12), i('strike', 18)],
    weak: 'tide',
    resist: 'ember',
    xp: 160,
    boss: true,
    turning: { rule: 'long', at: 0.55, chip: 'Only 4 in one colour', banner: 'Its ribs close. Draw long runs.' },
    size: 1.8,
  },
  // Bell Quarry
  husk: {
    id: 'husk',
    name: 'Stone Husk',
    hp: 130,
    pace: 2,
    pattern: [i('strike', 18)],
    weak: 'bough',
    resist: 'stone',
    armor: 6,
    xp: 36,
    size: 1.05,
  },
  chime: {
    id: 'chime',
    name: 'Chime Wisp',
    hp: 100,
    pace: 2,
    pattern: [i('chain', 4), i('sweep', 11)],
    weak: 'wind',
    resist: 'moon',
    xp: 34,
    size: 0.85,
  },
  crab: {
    id: 'crab',
    name: 'Quarry Crab',
    hp: 150,
    pace: 2,
    pattern: [i('guard', 38), i('strike', 22)],
    weak: 'tide',
    resist: 'stone',
    armor: 4,
    xp: 40,
    size: 1.1,
  },
  warden: {
    id: 'warden',
    name: 'The Bell Warden',
    hp: 900,
    pace: 1,
    pattern: [i('chain', 5), i('sweep', 16), i('guard', 70), i('strike', 34)],
    weak: 'bough',
    resist: 'stone',
    armor: 8,
    xp: 240,
    boss: true,
    turning: { rule: 'hook', at: 0.55, chip: 'Only a Hook bites', banner: 'The bell turns. Strike round a corner.' },
    size: 1.85,
  },
  // Kite Cliffs
  hawk: {
    id: 'hawk',
    name: 'Paper Hawk',
    hp: 140,
    pace: 1,
    pattern: [i('strike', 12), i('veil', 2), i('strike', 16)],
    weak: 'ember',
    resist: 'wind',
    veil: 2,
    xp: 48,
    size: 1,
  },
  sprite: {
    id: 'sprite',
    name: 'Gale Sprite',
    hp: 150,
    pace: 2,
    pattern: [i('gust', 2), i('sweep', 14)],
    weak: 'stone',
    resist: 'wind',
    xp: 48,
    size: 0.9,
  },
  spider: {
    id: 'spider',
    name: 'Thread Spinner',
    hp: 180,
    pace: 2,
    pattern: [i('chain', 4), i('strike', 27)],
    weak: 'ember',
    resist: 'bough',
    xp: 52,
    size: 1.05,
  },
  moth: {
    id: 'moth',
    name: 'Lost Moth',
    hp: 56,
    pace: 2,
    pattern: [i('strike', 13)],
    weak: 'moon',
    resist: null,
    xp: 8,
    size: 0.65,
  },
  mothmother: {
    id: 'mothmother',
    name: 'Mother of Moths',
    hp: 1150,
    pace: 1,
    pattern: [i('summon', 1), i('sweep', 20), i('gust', 2), i('strike', 36)],
    weak: 'ember',
    resist: 'wind',
    veil: 2,
    xp: 340,
    boss: true,
    turning: { rule: 'zigzag', at: 0.55, chip: 'Only a Zigzag bites', banner: 'She scatters. Draw a zigzag.' },
    size: 1.85,
  },
  // Summit
  echo: {
    id: 'echo',
    name: 'Night Echo',
    hp: 200,
    pace: 2,
    pattern: [i('shroud', 6), i('strike', 30)],
    weak: 'ember',
    resist: 'moon',
    xp: 64,
    size: 1,
  },
  wisp: {
    id: 'wisp',
    name: 'Grief Wisp',
    hp: 170,
    pace: 2,
    pattern: [i('sweep', 17), i('mend', 24)],
    weak: 'bough',
    resist: 'tide',
    veil: 1,
    xp: 60,
    size: 0.9,
  },
  eater: {
    id: 'eater',
    name: 'Wick Eater',
    hp: 230,
    pace: 2,
    pattern: [i('drain', 4), i('strike', 34), i('guard', 36)],
    weak: 'moon',
    resist: 'ember',
    armor: 4,
    xp: 76,
    size: 1.2,
  },
  keeper: {
    id: 'keeper',
    name: 'Keeper Ysolde',
    hp: 1700,
    pace: 1,
    pattern: [
      i('shroud', 7),
      i('sweep', 22),
      i('chain', 4),
      i('strike', 44),
      i('drain', 3),
    ],
    weak: null,
    resist: null,
    xp: 600,
    boss: true,
    turning: { rule: 'ring', at: 0.34, chip: 'Only a Ring reaches', banner: 'Only a ring of light can reach her now.' },
    size: 1.9,
  },
};

export const isEnemyId = (v: unknown): v is EnemyLook =>
  typeof v === 'string' && Object.prototype.hasOwnProperty.call(ENEMIES, v);
