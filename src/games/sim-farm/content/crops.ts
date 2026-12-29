// The sixteen crops. A crop is a bet on a tile: seed money and days against a
// harvest, paid for out of one particular mix of soil nutrients.

export type Family = 'leaf' | 'root' | 'legume' | 'grain' | 'fruit' | 'flower';

export const CROP_IDS = [
  'radish',
  'lettuce',
  'peas',
  'potato',
  'strawberry',
  'wheat',
  'carrot',
  'clover',
  'tomato',
  'corn',
  'beans',
  'melon',
  'sunflower',
  'pumpkin',
  'cabbage',
  'kale',
] as const;

export type CropId = (typeof CROP_IDS)[number];

export type Thirst = 'thirsty' | 'normal' | 'hardy';

export interface Nutrients {
  n: number;
  p: number;
  k: number;
}

export interface Crop {
  id: CropId;
  name: string;
  family: Family;
  /** Bitmask of seasons it may be sown and survive in: 1 spring .. 8 winter. */
  seasons: number;
  seed: number;
  days: number;
  /** Days between pickings for plants that keep bearing; 0 = one harvest. */
  regrow: number;
  units: number;
  thirst: Thirst;
  /** Taken from the tile at each harvest. */
  takes: Nutrients;
  /** Nitrogen fixed into the soil at harvest (legumes). */
  gives: number;
  frostTender: boolean;
  tall: boolean;
}

const SPRING = 1;
const SUMMER = 2;
const AUTUMN = 4;
const WINTER = 8;

const crop = (
  id: CropId,
  name: string,
  family: Family,
  seasons: number,
  seed: number,
  days: number,
  units: number,
  thirst: Thirst,
  n: number,
  p: number,
  k: number,
  extra: Partial<Crop> = {}
): Crop => ({
  id,
  name,
  family,
  seasons,
  seed,
  days,
  units,
  thirst,
  takes: { n, p, k },
  regrow: 0,
  gives: 0,
  frostTender: false,
  tall: false,
  ...extra,
});

export const CROPS: Record<CropId, Crop> = {
  radish: crop(
    'radish',
    'Radish',
    'root',
    SPRING | AUTUMN,
    5,
    3,
    4,
    'normal',
    6,
    12,
    4
  ),
  lettuce: crop(
    'lettuce',
    'Lettuce',
    'leaf',
    SPRING | AUTUMN,
    7,
    4,
    4,
    'thirsty',
    20,
    4,
    6,
    { frostTender: true }
  ),
  peas: crop(
    'peas',
    'Peas',
    'legume',
    SPRING,
    9,
    5,
    6,
    'normal',
    0,
    10,
    8,
    { gives: 20 }
  ),
  potato: crop(
    'potato',
    'Potato',
    'root',
    SPRING | SUMMER,
    12,
    6,
    8,
    'hardy',
    6,
    14,
    18
  ),
  strawberry: crop(
    'strawberry',
    'Strawberry',
    'fruit',
    SPRING | SUMMER,
    32,
    6,
    4,
    'thirsty',
    4,
    6,
    11,
    { regrow: 3, frostTender: true }
  ),
  wheat: crop(
    'wheat',
    'Wheat',
    'grain',
    SPRING | AUTUMN | WINTER,
    6,
    7,
    8,
    'hardy',
    16,
    10,
    4
  ),
  carrot: crop(
    'carrot',
    'Carrot',
    'root',
    SPRING | SUMMER | AUTUMN,
    8,
    5,
    6,
    'normal',
    4,
    18,
    8
  ),
  clover: crop(
    'clover',
    'Clover',
    'legume',
    SPRING | SUMMER | AUTUMN | WINTER,
    3,
    4,
    4,
    'hardy',
    0,
    4,
    4,
    { gives: 24 }
  ),
  tomato: crop(
    'tomato',
    'Tomato',
    'fruit',
    SUMMER,
    26,
    6,
    5,
    'thirsty',
    8,
    6,
    13,
    { regrow: 3, frostTender: true, tall: true }
  ),
  corn: crop(
    'corn',
    'Corn',
    'grain',
    SUMMER,
    12,
    8,
    10,
    'normal',
    30,
    12,
    8,
    { tall: true, frostTender: true }
  ),
  beans: crop(
    'beans',
    'Beans',
    'legume',
    SUMMER,
    10,
    5,
    6,
    'normal',
    0,
    10,
    8,
    { gives: 22, frostTender: true }
  ),
  melon: crop(
    'melon',
    'Melon',
    'fruit',
    SUMMER,
    24,
    9,
    2,
    'thirsty',
    14,
    10,
    30,
    { frostTender: true }
  ),
  sunflower: crop(
    'sunflower',
    'Sunflower',
    'flower',
    SUMMER,
    10,
    6,
    3,
    'hardy',
    6,
    16,
    14,
    { tall: true }
  ),
  pumpkin: crop(
    'pumpkin',
    'Pumpkin',
    'fruit',
    AUTUMN,
    20,
    8,
    2,
    'normal',
    18,
    14,
    24,
    { frostTender: true }
  ),
  cabbage: crop(
    'cabbage',
    'Cabbage',
    'leaf',
    AUTUMN,
    10,
    6,
    3,
    'normal',
    26,
    6,
    10
  ),
  kale: crop(
    'kale',
    'Kale',
    'leaf',
    AUTUMN | WINTER,
    11,
    5,
    5,
    'normal',
    16,
    8,
    6
  ),
};

export const FAMILY_NAMES: Record<Family, string> = {
  leaf: 'Leaves',
  root: 'Roots',
  legume: 'Beans and peas',
  grain: 'Grain',
  fruit: 'Fruit',
  flower: 'Flowers',
};

export const inSeason = (id: CropId, season: number): boolean =>
  (CROPS[id].seasons & (1 << season)) !== 0;
