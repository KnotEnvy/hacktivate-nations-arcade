import type { EnemyLook } from './enemies';

export type NodeKind =
  | 'battle'
  | 'elite'
  | 'boss'
  | 'puzzle'
  | 'treasure'
  | 'story';

export interface Loot {
  charm?: string;
  brush?: string;
  oil?: number;
}

export interface MapNode {
  id: string;
  kind: NodeKind;
  x: number;
  y: number;
  /** The node that must be cleared first; null at the region's foot. */
  from: string | null;
  foes?: EnemyLook[];
  puzzle?: string;
  scene?: string;
  loot?: Loot;
  side?: boolean;
}

export interface RegionDef {
  index: number;
  name: string;
  /** What is new about fighting here, shown on the map. */
  law: string;
  hp: number;
  dmg: number;
  bossHp: number;
  bossDmg: number;
  intro: string;
  before: string;
  after: string;
  nodes: MapNode[];
}

type Spec =
  | { battle: EnemyLook[]; loot?: Loot }
  | { elite: EnemyLook[]; loot?: Loot }
  | { boss: EnemyLook; loot: Loot }
  | { puzzle: string; loot?: Loot }
  | { story: string }
  | { treasure: Loot };

const ROAD = [
  [80, 462],
  [165, 412],
  [150, 318],
  [247, 262],
  [347, 314],
  [420, 418],
  [528, 438],
  [602, 344],
  [530, 244],
  [690, 158],
] as const;

// Side paths: where each sits and which road node it leaves from.
const SPURS = [
  { x: 62, y: 228, off: 2 },
  { x: 268, y: 158, off: 3 },
  { x: 316, y: 492, off: 5 },
  { x: 672, y: 478, off: 6 },
  { x: 404, y: 166, off: 8 },
] as const;

function build(
  region: number,
  road: Spec[],
  spurs: Spec[],
  mirror: boolean
): MapNode[] {
  const make = (
    id: string,
    spec: Spec,
    x: number,
    y: number,
    from: string | null
  ): MapNode => {
    const at = { id, x, y: mirror ? 620 - y : y, from };
    if ('battle' in spec)
      return { ...at, kind: 'battle', foes: spec.battle, loot: spec.loot };
    if ('elite' in spec)
      return { ...at, kind: 'elite', foes: spec.elite, loot: spec.loot };
    if ('boss' in spec)
      return { ...at, kind: 'boss', foes: [spec.boss], loot: spec.loot };
    if ('puzzle' in spec)
      return { ...at, kind: 'puzzle', puzzle: spec.puzzle, loot: spec.loot };
    if ('story' in spec) return { ...at, kind: 'story', scene: spec.story };
    return { ...at, kind: 'treasure', loot: spec.treasure };
  };
  const main = road.map((spec, i) =>
    make(
      `r${region}-${i}`,
      spec,
      ROAD[i][0],
      ROAD[i][1],
      i ? `r${region}-${i - 1}` : null
    )
  );
  const side = spurs.map((spec, i) => ({
    ...make(
      `r${region}-s${i}`,
      spec,
      SPURS[i].x,
      SPURS[i].y,
      `r${region}-${SPURS[i].off}`
    ),
    side: true,
  }));
  return [...main, ...side];
}

export const REGIONS: readonly RegionDef[] = [
  {
    index: 0,
    name: 'Paper Marsh',
    law: 'Ink blots clog the runes. Trace beside one to wash it.',
    hp: 2.2,
    dmg: 4.5,
    bossHp: 3.8,
    bossDmg: 3.4,
    intro: 'r1-intro',
    before: 'heron-before',
    after: 'heron-after',
    nodes: build(
      1,
      [
        { battle: ['blot', 'blot'] },
        { puzzle: 'w1' },
        { story: 'ilse' },
        { battle: ['reed', 'blot'] },
        { puzzle: 'l1' },
        { battle: ['reed', 'blot', 'blot'] },
        { puzzle: 'i1' },
        { elite: ['toad', 'reed'] },
        { puzzle: 'l2' },
        { boss: 'heron', loot: { charm: 'kiln', oil: 60 } },
      ],
      [
        { puzzle: 'w2', loot: { oil: 40 } },
        { puzzle: 'i2', loot: { charm: 'pear' } },
        { battle: ['toad', 'blot'], loot: { oil: 40 } },
        { puzzle: 'l3', loot: { oil: 50 } },
        { treasure: { charm: 'button', oil: 30 } },
      ],
      false
    ),
  },
  {
    index: 1,
    name: 'Cinder Orchard',
    law: 'Cinders burst after three turns. Trace them first.',
    hp: 1.9,
    dmg: 4.1,
    bossHp: 1.8,
    bossDmg: 3.1,
    intro: 'r2-intro',
    before: 'stag-before',
    after: 'stag-after',
    nodes: build(
      2,
      [
        { battle: ['ash', 'imp'] },
        { puzzle: 'w3' },
        { battle: ['imp', 'imp', 'root'] },
        { puzzle: 'i3' },
        { story: 'orchard' },
        { battle: ['ash', 'root'] },
        { puzzle: 'l4' },
        { elite: ['root', 'ash', 'imp'] },
        { puzzle: 'w4' },
        { boss: 'stag', loot: { charm: 'stag', oil: 80 } },
      ],
      [
        { puzzle: 'i4', loot: { charm: 'cord' } },
        { puzzle: 'l5', loot: { oil: 60 } },
        { battle: ['ash', 'ash'], loot: { oil: 50 } },
        { puzzle: 'w5', loot: { oil: 60 } },
        { treasure: { charm: 'glass', oil: 40 } },
      ],
      true
    ),
  },
  {
    index: 2,
    name: 'Bell Quarry',
    law: 'Chained runes join only as your fourth. Lines crack armour.',
    hp: 1.6,
    dmg: 4.2,
    bossHp: 1.7,
    bossDmg: 3.3,
    intro: 'r3-intro',
    before: 'warden-before',
    after: 'warden-after',
    nodes: build(
      3,
      [
        { battle: ['husk', 'chime'] },
        { puzzle: 'i5' },
        { battle: ['crab', 'chime'] },
        { puzzle: 'l6' },
        { story: 'bells' },
        { battle: ['husk', 'husk'] },
        { puzzle: 'w6' },
        { elite: ['crab', 'husk', 'chime'] },
        { puzzle: 'i6' },
        { boss: 'warden', loot: { charm: 'clapper', oil: 100 } },
      ],
      [
        { puzzle: 'l7', loot: { charm: 'bell' } },
        { puzzle: 'w7', loot: { oil: 70 } },
        { battle: ['crab', 'crab'], loot: { oil: 60 } },
        { puzzle: 'i7', loot: { oil: 70 } },
        { treasure: { brush: 'wolf', oil: 40 } },
      ],
      false
    ),
  },
  {
    index: 3,
    name: 'Kite Cliffs',
    law: 'Veils swallow hits, and the wind shifts rows. Zigzags strip veils.',
    hp: 1.7,
    dmg: 4.8,
    bossHp: 1.55,
    bossDmg: 3.2,
    intro: 'r4-intro',
    before: 'mother-before',
    after: 'mother-after',
    nodes: build(
      4,
      [
        { battle: ['hawk', 'moth', 'moth'] },
        { puzzle: 'l8' },
        { battle: ['sprite', 'hawk'] },
        { puzzle: 'w8' },
        { story: 'moths' },
        { battle: ['spider', 'sprite'] },
        { puzzle: 'i8' },
        { elite: ['hawk', 'spider', 'moth'] },
        { puzzle: 'l9' },
        { boss: 'mothmother', loot: { charm: 'thread', oil: 120 } },
      ],
      [
        { puzzle: 'w9', loot: { charm: 'wing' } },
        { puzzle: 'i9', loot: { oil: 80 } },
        { battle: ['spider', 'spider'], loot: { oil: 70 } },
        { battle: ['sprite', 'sprite', 'moth'], loot: { oil: 60 } },
        { treasure: { charm: 'chart', oil: 60 } },
      ],
      true
    ),
  },
  {
    index: 4,
    name: 'The Summit',
    law: 'Night hides the runes. Your brush lights the ones beside it.',
    hp: 1.8,
    dmg: 4.8,
    bossHp: 1.5,
    bossDmg: 3.5,
    intro: 'r5-intro',
    before: 'keeper-before',
    after: 'ending',
    nodes: build(
      5,
      [
        { battle: ['echo', 'wisp'] },
        { puzzle: 'l10' },
        { battle: ['eater', 'wisp'] },
        { puzzle: 'w10' },
        { story: 'stair' },
        { battle: ['echo', 'echo'] },
        { puzzle: 'i10' },
        { elite: ['eater', 'echo', 'wisp'] },
        { puzzle: 'l11' },
        { boss: 'keeper', loot: { charm: 'pim', oil: 200 } },
      ],
      [
        { puzzle: 'w11', loot: { oil: 120 } },
        { puzzle: 'i11', loot: { oil: 120 } },
        { battle: ['eater', 'eater'], loot: { oil: 90 } },
        { battle: ['wisp', 'echo', 'wisp'], loot: { oil: 90 } },
        { treasure: { oil: 150 } },
      ],
      false
    ),
  },
];

export const NODE_BY_ID: ReadonlyMap<
  string,
  MapNode & { region: number }
> = new Map(
  REGIONS.flatMap(r =>
    r.nodes.map(n => [n.id, { ...n, region: r.index }] as const)
  )
);
