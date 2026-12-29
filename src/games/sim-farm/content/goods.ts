// Everything that can sit in the barn and be sold.

import { CROP_IDS, type CropId } from './crops';

export const PRODUCT_IDS = [
  'egg',
  'milk',
  'wool',
  'honey',
  'flour',
  'bread',
  'jam',
  'pickles',
  'cake',
  'cheese',
  'oil',
  'cloth',
] as const;

export type ProductId = (typeof PRODUCT_IDS)[number];
export type GoodId = CropId | ProductId;

export const GOOD_IDS: readonly GoodId[] = [...CROP_IDS, ...PRODUCT_IDS];

export interface Good {
  id: GoodId;
  name: string;
  /** Price on a normal day, before season, gluts and drift. */
  price: number;
  /**
   * How many units the town soaks up before the price has roughly halved.
   * This is what stops one crop from being the answer.
   */
  appetite: number;
  /** Days it keeps in the barn; 0 = keeps. */
  keeps: number;
  /** Price multiplier per season: spring, summer, autumn, winter. */
  season: readonly [number, number, number, number];
}

const good = (
  id: GoodId,
  name: string,
  price: number,
  appetite: number,
  keeps: number,
  season: Good['season'] = [1, 1, 1, 1.15]
): Good => ({ id, name, price, appetite, keeps, season });

export const GOODS: Record<GoodId, Good> = {
  radish: good('radish', 'Radish', 3.5, 28, 6),
  lettuce: good('lettuce', 'Lettuce', 6, 22, 4, [1, 1.3, 1, 1.4]),
  peas: good('peas', 'Peas', 4.5, 36, 6),
  potato: good('potato', 'Potato', 4.5, 44, 24, [1, 0.95, 1.05, 1.35]),
  strawberry: good('strawberry', 'Strawberry', 7, 20, 4, [1.15, 1, 1.3, 1.6]),
  wheat: good('wheat', 'Wheat', 4, 70, 0, [1.15, 1, 0.95, 1.3]),
  carrot: good('carrot', 'Carrot', 5, 34, 12, [1.05, 0.95, 1, 1.25]),
  clover: good('clover', 'Clover', 1.5, 30, 10),
  tomato: good('tomato', 'Tomato', 7.5, 24, 5, [1.2, 1, 1.25, 1.6]),
  corn: good('corn', 'Corn', 5, 60, 0, [1.1, 1, 0.95, 1.2]),
  beans: good('beans', 'Beans', 5, 34, 6),
  melon: good('melon', 'Melon', 50, 8, 7, [1.1, 1, 1.25, 1.4]),
  sunflower: good('sunflower', 'Sunflower', 10, 16, 8),
  pumpkin: good('pumpkin', 'Pumpkin', 44, 9, 20, [1, 1, 1, 1.25]),
  cabbage: good('cabbage', 'Cabbage', 13, 16, 12, [1.05, 1.1, 1, 1.2]),
  kale: good('kale', 'Kale', 7, 24, 7, [1.1, 1.15, 1, 1.3]),
  egg: good('egg', 'Eggs', 7, 30, 8, [1, 1, 1.05, 1.35]),
  milk: good('milk', 'Milk', 24, 14, 4),
  wool: good('wool', 'Wool', 52, 8, 0, [0.9, 0.85, 1.1, 1.3]),
  honey: good('honey', 'Honey', 17, 12, 0),
  flour: good('flour', 'Flour', 22, 28, 30),
  bread: good('bread', 'Bread', 38, 16, 5),
  jam: good('jam', 'Jam', 56, 12, 0, [1.05, 1, 1.1, 1.3]),
  pickles: good('pickles', 'Pickles', 48, 14, 0, [1.1, 1, 1, 1.3]),
  cake: good('cake', 'Cake', 165, 5, 4),
  cheese: good('cheese', 'Cheese', 98, 10, 24),
  oil: good('oil', 'Oil', 78, 10, 0),
  cloth: good('cloth', 'Cloth', 205, 6, 0, [0.95, 0.9, 1.1, 1.25]),
};

export const isCrop = (id: GoodId): id is CropId =>
  (CROP_IDS as readonly string[]).includes(id);
