// Campaign, endless and the challenge farms, each as a set of starting rules.

import type { AnimalId, HelperId, UpgradeId } from './farm';

export type ModeId = 'campaign' | 'endless' | 'challenge';

export const CHALLENGE_IDS = [
  'dry',
  'tired',
  'onepair',
  'frost',
  'keeper',
  'market',
  'stamp',
] as const;
export type ChallengeId = (typeof CHALLENGE_IDS)[number];

export interface ChallengeRules {
  noRain?: boolean;
  noFertiliser?: boolean;
  noHelpers?: boolean;
  noRawSales?: boolean;
  wildMarket?: boolean;
  noExpansion?: boolean;
  energy?: number;
  wellYield?: number;
  tankSize?: number;
  orderBonus?: number;
}

export interface ChallengeGoal {
  /** Money in hand (farm money) to reach. */
  money: number;
  /** Average soil fertility across the field, if the farm asks for it. */
  soil?: number;
}

export interface Challenge {
  id: ChallengeId;
  name: string;
  /** One short line. */
  hook: string;
  /** Season it starts in, 0..3. */
  startSeason: 0 | 1 | 2 | 3;
  /** Days allowed. */
  days: number;
  money: number;
  land: number;
  soil: number;
  upgrades?: Partial<Record<UpgradeId, number>>;
  animals?: Partial<Record<AnimalId, number>>;
  helpers?: HelperId[];
  rules: ChallengeRules;
  goal: ChallengeGoal;
  /** What the farm card suggests buying, in order. */
  tips: ReadonlyArray<UpgradeId | AnimalId>;
}

export const CHALLENGES: Record<ChallengeId, Challenge> = {
  dry: {
    id: 'dry',
    name: 'Dry Gulch',
    hook: 'No rain. One small well.',
    startSeason: 1,
    days: 24,
    money: 160,
    land: 1,
    soil: 62,
    rules: { noRain: true, wellYield: 7, tankSize: 18 },
    goal: { money: 650 },
    tips: ['barrel', 'chicken', 'chicken', 'hive', 'hive', 'well'],
  },
  tired: {
    id: 'tired',
    name: 'Tired Earth',
    hook: 'Worn-out soil and no sacks.',
    startSeason: 0,
    days: 36,
    money: 160,
    land: 1,
    soil: 22,
    rules: { noFertiliser: true },
    goal: { money: 420, soil: 46 },
    tips: ['chicken', 'chicken', 'chicken', 'cow', 'hive', 'chicken'],
  },
  onepair: {
    id: 'onepair',
    name: 'One Pair of Hands',
    hook: 'Ten energy. No helpers.',
    startSeason: 0,
    days: 24,
    money: 420,
    land: 3,
    soil: 60,
    rules: { energy: 10, noHelpers: true },
    goal: { money: 850 },
    tips: ['chicken', 'chicken', 'chicken', 'hive', 'chicken', 'hive', 'can'],
  },
  frost: {
    id: 'frost',
    name: 'Long Winter',
    hook: 'Begin in the snow.',
    startSeason: 3,
    days: 24,
    money: 520,
    land: 1,
    soil: 58,
    animals: { chicken: 3 },
    upgrades: { mill: 1, kitchen: 1 },
    rules: {},
    goal: { money: 950 },
    tips: ['cow', 'chicken', 'chicken', 'cow', 'dairy', 'hive'],
  },
  keeper: {
    id: 'keeper',
    name: "Keeper's Hollow",
    hook: 'No raw crops at market.',
    startSeason: 0,
    days: 36,
    money: 700,
    land: 2,
    soil: 62,
    animals: { hive: 2, chicken: 2 },
    rules: { noRawSales: true },
    goal: { money: 800 },
    tips: ['chicken', 'chicken', 'mill', 'hive', 'chicken', 'kitchen', 'cow', 'dairy'],
  },
  market: {
    id: 'market',
    name: 'Fickle Fair',
    hook: 'Prices swing wildly.',
    startSeason: 0,
    days: 24,
    money: 180,
    land: 1,
    soil: 60,
    upgrades: { cellar: 1 },
    rules: { wildMarket: true },
    goal: { money: 750 },
    tips: ['hive', 'chicken', 'chicken', 'hive', 'chicken'],
  },
  stamp: {
    id: 'stamp',
    name: 'Postage Stamp',
    hook: 'Twelve tiles. Orders pay double.',
    startSeason: 0,
    days: 48,
    money: 120,
    land: 0,
    soil: 65,
    rules: { noExpansion: true, orderBonus: 2 },
    goal: { money: 1200 },
    tips: ['hive', 'chicken', 'chicken', 'hive', 'chicken', 'chicken'],
  },
};
