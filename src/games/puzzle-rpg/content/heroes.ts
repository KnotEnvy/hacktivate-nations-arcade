import type { Element } from './elements';

export type HeroId = 'wren' | 'bao' | 'ilse' | 'tamsin' | 'kite' | 'orrin';

export const HERO_IDS: readonly HeroId[] = [
  'wren',
  'bao',
  'ilse',
  'tamsin',
  'kite',
  'orrin',
];

export const isHeroId = (v: unknown): v is HeroId =>
  typeof v === 'string' && (HERO_IDS as readonly string[]).includes(v);

/** Passive effects granted by skill nodes and charms. */
export interface Mods {
  power?: number;
  hp?: number;
  /** Runes fewer needed to fill the skill lantern. */
  charge?: number;
  /** Fraction of the skill lantern already lit when a battle starts. */
  head?: number;
  /** Runes needed for a great stroke (default 5). */
  great?: number;
  /** Heal this fraction of own max HP whenever this hero wakes. */
  mend?: number;
  /** Shield granted to this hero when a battle starts. */
  ward?: number;
  /** Extra ink for the party. */
  ink?: number;
  flags?: string[];
}

export interface SkillNode {
  id: string;
  name: string;
  text: string;
  branch: 0 | 1;
  tier: 1 | 2 | 3;
  mods: Mods;
}

export type SkillAim = 'tile' | 'none';

export interface HeroDef {
  id: HeroId;
  name: string;
  calling: string;
  role: string;
  element: Element;
  hp: number;
  power: number;
  /** One line describing what this hero does when woken. */
  verb: string;
  greatVerb: string;
  skill: { name: string; text: string; charge: number; aim: SkillAim };
  tree: SkillNode[];
}

const node = (
  id: string,
  branch: 0 | 1,
  tier: 1 | 2 | 3,
  name: string,
  text: string,
  mods: Mods
): SkillNode => ({ id, branch, tier, name, text, mods });

export const HEROES: Record<HeroId, HeroDef> = {
  wren: {
    id: 'wren',
    name: 'Wren',
    calling: 'Lamplighter',
    role: 'Striker',
    element: 'ember',
    hp: 62,
    power: 6,
    verb: 'Flare: strikes the marked foe.',
    greatVerb: 'Great stroke: the foe keeps burning.',
    skill: {
      name: 'Rekindle',
      text: 'Pick a rune: it and all around it turn to Ember.',
      charge: 9,
      aim: 'tile',
    },
    tree: [
      node('w-a1', 0, 1, 'Dry Wick', '+12% power', { power: 0.12 }),
      node('w-a2', 0, 2, 'Long Flame', 'Great strokes from 4 runes', {
        great: 4,
      }),
      node('w-a3', 0, 3, 'Straight Fire', 'Lines burn 50% hotter', {
        flags: ['hotLine'],
      }),
      node('w-b1', 1, 1, 'Sure Feet', '+20% health', { hp: 0.2 }),
      node('w-b2', 1, 2, 'Spare Oil', 'Rekindle needs 2 fewer runes', {
        charge: 2,
      }),
      node('w-b3', 1, 3, 'First Light', 'Begin battles half lit', {
        head: 0.5,
      }),
    ],
  },
  bao: {
    id: 'bao',
    name: 'Bao',
    calling: 'Stonemason',
    role: 'Warden',
    element: 'stone',
    hp: 88,
    power: 5,
    verb: 'Raise: shields the party and knocks the marked foe.',
    greatVerb: 'Great stroke: the wall also strikes back.',
    skill: {
      name: 'Bulwark',
      text: 'Sweep away blots and chains, and shield everyone.',
      charge: 9,
      aim: 'none',
    },
    tree: [
      node('b-a1', 0, 1, 'Heavy Hand', '+12% power', { power: 0.12 }),
      node('b-a2', 0, 2, 'Keystone', 'Shields are 35% thicker', {
        flags: ['thickWall'],
      }),
      node('b-a3', 0, 3, 'Falling Wall', 'Bao strikes with the shield too', {
        flags: ['wallStrike'],
      }),
      node('b-b1', 1, 1, 'Broad Back', '+20% health', { hp: 0.2 }),
      node('b-b2', 1, 2, 'Old Mortar', 'Bulwark needs 2 fewer runes', {
        charge: 2,
      }),
      node('b-b3', 1, 3, 'Foundation', 'Begin battles behind a wall', {
        ward: 22,
      }),
    ],
  },
  ilse: {
    id: 'ilse',
    name: 'Ilse',
    calling: 'Herbalist',
    role: 'Mender',
    element: 'bough',
    hp: 58,
    power: 5,
    verb: 'Mend: heals whoever is worst hurt.',
    greatVerb: 'Great stroke: heals the whole party.',
    skill: {
      name: 'Graft',
      text: 'Pick a rune: every rune like it turns to Bough.',
      charge: 10,
      aim: 'tile',
    },
    tree: [
      node('i-a1', 0, 1, 'Strong Tea', '+12% power', { power: 0.12 }),
      node('i-a2', 0, 2, 'Full Bloom', 'Great strokes from 4 runes', {
        great: 4,
      }),
      node('i-a3', 0, 3, 'Thornwork', 'Healing also stings the marked foe', {
        flags: ['thorns'],
      }),
      node('i-b1', 1, 1, 'Green Coat', '+20% health', { hp: 0.2 }),
      node('i-b2', 1, 2, 'Seed Pouch', 'Graft needs 2 fewer runes', {
        charge: 2,
      }),
      node('i-b3', 1, 3, 'Second Spring', 'Mending can rouse the fallen', {
        flags: ['rouse'],
      }),
    ],
  },
  tamsin: {
    id: 'tamsin',
    name: 'Tamsin',
    calling: 'Ferrywoman',
    role: 'Binder',
    element: 'tide',
    hp: 68,
    power: 5.5,
    verb: 'Undertow: strikes, and 3 runes or more hold the foe back a turn.',
    greatVerb: 'Great stroke: the tide reaches every foe.',
    skill: {
      name: 'Still Water',
      text: 'Pick a rune: its row turns to Tide and every foe waits a turn.',
      charge: 10,
      aim: 'tile',
    },
    tree: [
      node('t-a1', 0, 1, 'Long Pole', '+12% power', { power: 0.12 }),
      node('t-a2', 0, 2, 'Spring Flood', 'Great strokes from 4 runes', {
        great: 4,
      }),
      node('t-a3', 0, 3, 'Drowning Deep', 'Held foes take 30% more', {
        flags: ['deep'],
      }),
      node('t-b1', 1, 1, 'Oilskin', '+20% health', { hp: 0.2 }),
      node('t-b2', 1, 2, 'Slack Tide', 'Still Water needs 2 fewer runes', {
        charge: 2,
      }),
      node('t-b3', 1, 3, 'Washing Wave', 'Waking washes every blot away', {
        flags: ['wash'],
      }),
    ],
  },
  kite: {
    id: 'kite',
    name: 'Kite',
    calling: 'Runner',
    role: 'Trickster',
    element: 'wind',
    hp: 54,
    power: 5.5,
    verb: 'Gust: one quick cut per rune, good against veils.',
    greatVerb: 'Great stroke: two extra ink next turn.',
    skill: {
      name: 'Updraft',
      text: 'Three more ink for this stroke.',
      charge: 8,
      aim: 'none',
    },
    tree: [
      node('k-a1', 0, 1, 'Sharp String', '+12% power', { power: 0.12 }),
      node('k-a2', 0, 2, 'Extra Tail', 'One more cut in every Gust', {
        flags: ['extraCut'],
      }),
      node('k-a3', 0, 3, 'Gale', 'Great strokes from 4 runes', { great: 4 }),
      node('k-b1', 1, 1, 'Light Step', '+20% health', { hp: 0.2 }),
      node('k-b2', 1, 2, 'Short Cut', 'Updraft needs 2 fewer runes', {
        charge: 2,
      }),
      node('k-b3', 1, 3, 'Tailwind', 'One more ink, always', { ink: 1 }),
    ],
  },
  orrin: {
    id: 'orrin',
    name: 'Orrin',
    calling: 'Star-reader',
    role: 'Seer',
    element: 'moon',
    hp: 60,
    power: 6,
    verb: 'Omen: marks a foe so that all blows land harder.',
    greatVerb: 'Great stroke: falls hardest on the badly hurt.',
    skill: {
      name: 'Lamp the Sky',
      text: 'Pick a rune: it and its four neighbours become wild lamps.',
      charge: 10,
      aim: 'tile',
    },
    tree: [
      node('o-a1', 0, 1, 'Cold Glass', '+12% power', { power: 0.12 }),
      node('o-a2', 0, 2, 'Wide Omen', 'The mark falls on every foe', {
        flags: ['markAll'],
      }),
      node('o-a3', 0, 3, 'Last Star', 'Great strokes finish foes under 25%', {
        flags: ['execute'],
      }),
      node('o-b1', 1, 1, 'Thick Robe', '+20% health', { hp: 0.2 }),
      node('o-b2', 1, 2, 'Night Watch', 'Lamp the Sky needs 2 fewer runes', {
        charge: 2,
      }),
      node('o-b3', 1, 3, 'Morning Star', 'Begin battles half lit', {
        head: 0.5,
      }),
    ],
  },
};

export const NODE_COST: Record<1 | 2 | 3, number> = { 1: 1, 2: 2, 3: 3 };
