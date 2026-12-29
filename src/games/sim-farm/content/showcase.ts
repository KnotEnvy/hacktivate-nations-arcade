// A farm in full swing, for the picture behind the title.

import { newFarm } from '../sim/newFarm';
import { owns } from '../sim/rules';
import type { Farm } from '../sim/types';
import { CROPS, type CropId } from './crops';

/** Row by row; a number is how far grown, 0..1. */
const BEDS: ReadonlyArray<ReadonlyArray<readonly [CropId, number]>> = [
  [['sunflower', 1], ['sunflower', 1], ['corn', 1], ['corn', 1], ['tomato', 1], ['tomato', 0.7], ['sunflower', 1], ['sunflower', 1]],
  [['corn', 1], ['wheat', 1], ['wheat', 1], ['beans', 1], ['beans', 0.7], ['wheat', 1], ['wheat', 1], ['corn', 1]],
  [['cabbage', 1], ['cabbage', 0.7], ['carrot', 1], ['carrot', 1], ['kale', 1], ['kale', 0.7], ['lettuce', 1], ['lettuce', 1]],
  [['pumpkin', 1], ['pumpkin', 1], ['radish', 1], ['radish', 0.4], ['peas', 1], ['peas', 0.7], ['melon', 1], ['pumpkin', 1]],
  [['strawberry', 1], ['strawberry', 0.7], ['potato', 1], ['potato', 0.4], ['clover', 1], ['clover', 1], ['strawberry', 1], ['potato', 1]],
];

export function showcaseFarm(season = 2): Farm {
  const farm = newFarm('endless', 7);
  farm.day = season * 12 + 3;
  farm.land = 4;
  farm.money = 2400;
  Object.assign(farm.upgrades, {
    house: 2,
    well: 2,
    barrel: 1,
    coop: 1,
    byre: 1,
    mill: 1,
    kitchen: 1,
    dairy: 1,
  });
  Object.assign(farm.animals, { chicken: 7, cow: 2, sheep: 3, hive: 3 });
  farm.goals = {
    bridge: { given: {}, paid: 0, done: true },
    bakery: { given: {}, paid: 0, done: true },
    school: { given: {}, paid: 0, done: true },
    windmill: { given: {}, paid: 0, done: true },
  };
  farm.sky[0] = { w: 'sun', u: 0, alt: 'cloud' };
  farm.tiles.forEach((tile, i) => {
    if (!owns(farm, i)) return;
    const [crop, grown] = BEDS[Math.floor(i / 8)][i % 8];
    tile.tilled = true;
    tile.crop = crop;
    tile.age = CROPS[crop].days * grown;
    tile.water = 4;
  });
  return farm;
}
