// What money buys: land, buildings and tools, animals, processing and help.

import type { GoodId } from './goods';

export const FIELD_COLS = 8;
export const FIELD_ROWS = 5;

export interface Parcel {
  cols: number;
  rows: number;
  cost: number;
}

/** The field grows one strip at a time; index = `land` in the save. */
export const PARCELS: readonly Parcel[] = [
  { cols: 4, rows: 3, cost: 0 },
  { cols: 6, rows: 3, cost: 160 },
  { cols: 6, rows: 4, cost: 380 },
  { cols: 8, rows: 4, cost: 750 },
  { cols: 8, rows: 5, cost: 1300 },
];

export const UPGRADE_IDS = [
  'house',
  'can',
  'well',
  'barrel',
  'sprinkler',
  'scarecrow',
  'cloth',
  'cellar',
  'glass',
  'coop',
  'byre',
  'mill',
  'kitchen',
  'dairy',
  'press',
  'loom',
] as const;

export type UpgradeId = (typeof UPGRADE_IDS)[number];

export interface Upgrade {
  id: UpgradeId;
  name: string;
  /** One cost per level. */
  costs: readonly number[];
  blurb: string;
  group: 'farm' | 'water' | 'make' | 'animals';
}

const upgrade = (
  id: UpgradeId,
  name: string,
  group: Upgrade['group'],
  costs: number[],
  blurb: string
): Upgrade => ({ id, name, group, costs, blurb });

export const UPGRADES: Record<UpgradeId, Upgrade> = {
  house: upgrade(
    'house',
    'Farmhouse',
    'farm',
    [320, 850],
    '+8 energy a day'
  ),
  can: upgrade('can', 'Copper can', 'water', [140], 'Watering costs half'),
  well: upgrade(
    'well',
    'Deeper well',
    'water',
    [200, 450],
    '+10 water a day'
  ),
  barrel: upgrade('barrel', 'Rain barrels', 'water', [120], 'Holds 30 more'),
  sprinkler: upgrade(
    'sprinkler',
    'Sprinklers',
    'water',
    [240, 360, 480],
    'Waters 8 tiles itself'
  ),
  scarecrow: upgrade('scarecrow', 'Scarecrow', 'farm', [45], 'Scares crows'),
  cloth: upgrade('cloth', 'Frost cloth', 'farm', [90], 'Cover before frost'),
  cellar: upgrade(
    'cellar',
    'Cellar',
    'farm',
    [300],
    'Food keeps twice as long'
  ),
  glass: upgrade(
    'glass',
    'Glasshouse',
    'farm',
    [900],
    'Top row: any season'
  ),
  coop: upgrade('coop', 'Big coop', 'animals', [180], '12 hens, not 6'),
  byre: upgrade('byre', 'Big barn', 'animals', [320], '8 cows and sheep'),
  mill: upgrade('mill', 'Mill', 'make', [260], 'Grinds flour'),
  kitchen: upgrade('kitchen', 'Kitchen', 'make', [420], 'Bread, jam, cake'),
  dairy: upgrade('dairy', 'Dairy', 'make', [480], 'Makes cheese'),
  press: upgrade('press', 'Oil press', 'make', [280], 'Presses oil'),
  loom: upgrade('loom', 'Loom', 'make', [360], 'Weaves cloth'),
};

export const ANIMAL_IDS = ['chicken', 'cow', 'sheep', 'hive'] as const;
export type AnimalId = (typeof ANIMAL_IDS)[number];

export interface Animal {
  id: AnimalId;
  name: string;
  cost: number;
  /** Feed units eaten a day. */
  eats: number;
  product: GoodId;
  /** Days between products. */
  every: number;
  /** Compost made per day per head. */
  manure: number;
}

export const ANIMALS: Record<AnimalId, Animal> = {
  chicken: {
    id: 'chicken',
    name: 'Hen',
    cost: 40,
    eats: 1,
    product: 'egg',
    every: 1,
    manure: 0.08,
  },
  cow: {
    id: 'cow',
    name: 'Cow',
    cost: 230,
    eats: 2,
    product: 'milk',
    every: 1,
    manure: 0.35,
  },
  sheep: {
    id: 'sheep',
    name: 'Sheep',
    cost: 160,
    eats: 1,
    product: 'wool',
    every: 4,
    manure: 0.2,
  },
  hive: {
    id: 'hive',
    name: 'Beehive',
    cost: 95,
    eats: 0,
    product: 'honey',
    every: 4,
    manure: 0,
  },
};

export const MAX_HIVES = 4;
/** A bought sack of feed. */
export const FEED_PRICE = 4;
/** Fertiliser sacks: +FERT_ADD of one nutrient on one tile. */
export const FERT_PRICE = 7;
export const FERT_ADD = 30;
export const COMPOST_ADD = 18;

export const RECIPE_IDS = [
  'flour',
  'bread',
  'jam',
  'pickledCarrot',
  'pickledCabbage',
  'cake',
  'cheese',
  'oil',
  'cloth',
] as const;

export type RecipeId = (typeof RECIPE_IDS)[number];

export interface Recipe {
  id: RecipeId;
  building: UpgradeId;
  takes: ReadonlyArray<readonly [GoodId, number]>;
  makes: GoodId;
  count: number;
  days: number;
}

const recipe = (
  id: RecipeId,
  building: UpgradeId,
  takes: Array<[GoodId, number]>,
  makes: GoodId,
  count: number,
  days: number
): Recipe => ({ id, building, takes, makes, count, days });

export const RECIPES: Record<RecipeId, Recipe> = {
  flour: recipe('flour', 'mill', [['wheat', 4]], 'flour', 1, 1),
  bread: recipe(
    'bread',
    'kitchen',
    [
      ['flour', 2],
      ['egg', 2],
    ],
    'bread',
    2,
    1
  ),
  jam: recipe('jam', 'kitchen', [['strawberry', 4]], 'jam', 1, 2),
  pickledCarrot: recipe(
    'pickledCarrot',
    'kitchen',
    [['carrot', 5]],
    'pickles',
    1,
    2
  ),
  pickledCabbage: recipe(
    'pickledCabbage',
    'kitchen',
    [['cabbage', 2]],
    'pickles',
    1,
    2
  ),
  cake: recipe(
    'cake',
    'kitchen',
    [
      ['flour', 1],
      ['egg', 3],
      ['milk', 1],
      ['strawberry', 2],
    ],
    'cake',
    1,
    1
  ),
  cheese: recipe('cheese', 'dairy', [['milk', 2]], 'cheese', 1, 3),
  oil: recipe('oil', 'press', [['sunflower', 4]], 'oil', 1, 2),
  cloth: recipe('cloth', 'loom', [['wool', 2]], 'cloth', 1, 3),
};

export const SLOTS_PER_BUILDING = 3;

export const HELPER_IDS = ['pip', 'bram', 'nell', 'tilly'] as const;
export type HelperId = (typeof HELPER_IDS)[number];

export interface Helper {
  id: HelperId;
  name: string;
  job: string;
  wage: number;
  /** Reputation needed before they will come. */
  rep: number;
}

export const HELPERS: Record<HelperId, Helper> = {
  pip: {
    id: 'pip',
    name: 'Pip',
    job: 'Waters 14 dry tiles',
    wage: 7,
    rep: 0,
  },
  bram: {
    id: 'bram',
    name: 'Bram',
    job: 'Picks ripe, clears pests',
    wage: 10,
    rep: 8,
  },
  nell: { id: 'nell', name: 'Nell', job: 'Tends the animals', wage: 8, rep: 4 },
  tilly: {
    id: 'tilly',
    name: 'Tilly',
    job: 'Sells when prices are fair',
    wage: 6,
    rep: 15,
  },
};
