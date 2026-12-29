// Prices that move on their own and sag when the farm floods the town.

import { GOODS, GOOD_IDS, type GoodId } from '../content/goods';
import { clamp, nextRandom, rulesOf, seasonOf } from './rules';
import type { Farm } from './types';

const ANIMAL_GOODS: readonly GoodId[] = [
  'egg',
  'milk',
  'wool',
  'honey',
  'cheese',
  'cloth',
];

/** The price of one unit given how much has lately been sold. */
function unitPrice(farm: Farm, good: GoodId, glut: number): number {
  const def = GOODS[good];
  let price = def.price * def.season[seasonOf(farm.day)];
  price *= 1 + (farm.drift[good] ?? 0);
  price *= Math.max(0.22, 1 / (1 + 0.8 * glut));
  if (farm.hot?.good === good) price *= 1.6;
  if (farm.goals.bridge?.done) price *= 1.08;
  if (farm.goals.fair?.done && ANIMAL_GOODS.includes(good)) price *= 1.12;
  return price;
}

export const priceOf = (farm: Farm, good: GoodId): number =>
  unitPrice(farm, good, farm.glut[good] ?? 0);

/** Today's price against an ordinary day: above 1 is a good day to sell. */
export const priceMood = (farm: Farm, good: GoodId): number =>
  priceOf(farm, good) / GOODS[good].price;

const glutStep = (farm: Farm, good: GoodId): number =>
  (rulesOf(farm).wildMarket ? 1.6 : 1) / GOODS[good].appetite;

/** What selling `qty` now would pay, each unit a little less than the last. */
export function quote(farm: Farm, good: GoodId, qty: number): number {
  let glut = farm.glut[good] ?? 0;
  const step = glutStep(farm, good);
  let total = 0;
  for (let i = 0; i < qty; i++) {
    total += unitPrice(farm, good, glut);
    glut += step;
  }
  return Math.round(total);
}

export function recordSale(farm: Farm, good: GoodId, qty: number): void {
  farm.glut[good] = (farm.glut[good] ?? 0) + qty * glutStep(farm, good);
}

function gauss(farm: Farm): number {
  return nextRandom(farm) + nextRandom(farm) + nextRandom(farm) - 1.5;
}

/** Overnight: gluts ease, prices wander, sometimes a craze starts. */
export function driftMarket(farm: Farm, craving: GoodId | null): void {
  const wild = rulesOf(farm).wildMarket === true;
  for (const good of GOOD_IDS) {
    const glut = (farm.glut[good] ?? 0) * 0.72;
    if (glut < 0.02) delete farm.glut[good];
    else farm.glut[good] = glut;
    const drift =
      (farm.drift[good] ?? 0) * (wild ? 0.7 : 0.8) +
      gauss(farm) * (wild ? 0.34 : 0.11);
    farm.drift[good] = clamp(drift, wild ? -0.6 : -0.35, wild ? 0.9 : 0.4);
    const history = farm.history[good] ?? [];
    history.push(Math.round(priceOf(farm, good) * 10) / 10);
    farm.history[good] = history.slice(-8);
  }
  if (farm.hot) {
    farm.hot.days -= 1;
    if (farm.hot.days <= 0) farm.hot = null;
  } else if (craving && nextRandom(farm) < (wild ? 0.25 : 0.11)) {
    farm.hot = { good: craving, days: 2 };
  }
}
