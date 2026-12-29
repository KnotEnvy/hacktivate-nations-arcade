// Animals in the yard and the workshops behind the house.

import {
  ANIMALS,
  MAX_HIVES,
  RECIPES,
  SLOTS_PER_BUILDING,
  type AnimalId,
  type RecipeId,
} from '../content/farm';
import { GOODS, type GoodId } from '../content/goods';
import { suggestedAsks } from './advice';
import { held, store, take } from './barn';
import {
  byreSize,
  coopSize,
  nextRandom,
  ownedTiles,
  seasonOf,
} from './rules';
import type { Farm, FarmEvent, Result } from './types';

const fail = (why: string): Result => ({ ok: false, why, events: [] });
const done = (events: FarmEvent[]): Result => ({ ok: true, events });

/** Bought sacks go first, so home-grown grain can be saved for the mill. */
const FODDER: readonly GoodId[] = ['clover', 'wheat', 'corn'];

export const feedInStore = (farm: Farm): number =>
  farm.feed + FODDER.reduce((sum, good) => sum + held(farm, good), 0);

export function eat(farm: Farm, units: number): boolean {
  if (feedInStore(farm) < units) return false;
  let left = units;
  const sacks = Math.min(left, farm.feed);
  farm.feed -= sacks;
  left -= sacks;
  for (const good of FODDER) {
    if (left <= 0) break;
    left -= take(farm, good, left);
  }
  return true;
}

export const roomFor = (farm: Farm, id: AnimalId): number => {
  if (id === 'chicken') return coopSize(farm) - farm.animals.chicken;
  if (id === 'hive') return MAX_HIVES - farm.animals.hive;
  return byreSize(farm) - farm.animals.cow - farm.animals.sheep;
};

export function buyAnimal(farm: Farm, id: AnimalId): Result {
  const animal = ANIMALS[id];
  if (roomFor(farm, id) <= 0) return fail('No room');
  if (farm.money < animal.cost) return fail('Not enough money');
  farm.money -= animal.cost;
  farm.ledger.spent += animal.cost;
  farm.animals[id] += 1;
  return done([{ t: 'spend', money: animal.cost }]);
}

export function sellAnimal(farm: Farm, id: AnimalId): Result {
  if (farm.animals[id] <= 0) return fail('None to sell');
  farm.animals[id] -= 1;
  const money = Math.floor(ANIMALS[id].cost / 2);
  // Stock sold back is not farm takings: it earns no score.
  farm.money += money;
  return done([{ t: 'spend', money: -money }]);
}

/** Feed and collect: once a day for each kind of animal. */
export function tend(farm: Farm, id: AnimalId): Result {
  const count = farm.animals[id];
  const animal = ANIMALS[id];
  if (count <= 0) return fail('None yet');
  if (farm.tended[id]) return fail('Done for today');
  if (farm.energy < 2) return fail('Out of energy');
  if (!eat(farm, animal.eats * count)) return fail('No feed');
  farm.energy -= 2;
  farm.tended[id] = true;
  return done(gather(farm, id));
}

/** The day's produce from fed animals. */
export function gather(farm: Farm, id: AnimalId): FarmEvent[] {
  const count = farm.animals[id];
  const season = seasonOf(farm.day);
  let qty = 0;
  if (id === 'chicken') {
    for (let i = 0; i < count; i++) {
      if (season !== 3 || nextRandom(farm) < 0.5) qty++;
    }
  } else if (id === 'cow') {
    qty = count;
  } else if (id === 'sheep') {
    farm.woolDays += 1;
    if (farm.woolDays >= ANIMALS.sheep.every) {
      farm.woolDays = 0;
      qty = count;
    }
  } else if (season !== 3) {
    farm.honeyDays += 1;
    if (farm.honeyDays >= ANIMALS.hive.every) {
      farm.honeyDays = 0;
      const flowers = ownedTiles(farm).filter(i => {
        const c = farm.tiles[i].crop;
        return c === 'sunflower' || c === 'clover';
      }).length;
      qty = count * (flowers >= 4 ? 3 : 2);
    }
  }
  farm.compost += ANIMALS[id].manure * count;
  const good = ANIMALS[id].product;
  store(farm, good, qty);
  return [{ t: 'collect', animal: id, good, qty }];
}

/** Animals left unfed for days wander off to a neighbour. */
export function nightInYard(farm: Farm): FarmEvent[] {
  const hungry = (['chicken', 'cow', 'sheep'] as const).filter(
    id => farm.animals[id] > 0 && !farm.tended[id]
  );
  farm.hunger = hungry.length ? farm.hunger + 1 : 0;
  farm.tended = { chicken: false, cow: false, sheep: false, hive: false };
  if (farm.hunger < 4) return [];
  farm.hunger = 2;
  const id = hungry[0];
  farm.animals[id] -= 1;
  return [
    {
      t: 'news',
      text: `A hungry ${ANIMALS[id].name.toLowerCase()} left`,
      tone: 'bad',
    },
  ];
}

export function busySlots(farm: Farm, building: string): number {
  return farm.jobs.filter(job => RECIPES[job.recipe].building === building)
    .length;
}

export const hasIngredients = (farm: Farm, id: RecipeId): boolean =>
  RECIPES[id].takes.every(([good, qty]) => held(farm, good) >= qty);

export function make(farm: Farm, id: RecipeId): Result {
  const recipe = RECIPES[id];
  if (farm.upgrades[recipe.building] <= 0) return fail('Build it first');
  if (busySlots(farm, recipe.building) >= SLOTS_PER_BUILDING) {
    return fail('All busy');
  }
  if (!hasIngredients(farm, id)) return fail('Not enough in the barn');
  for (const [good, qty] of recipe.takes) take(farm, good, qty);
  farm.jobs.push({ recipe: id, left: recipe.days });
  return done([{ t: 'build', id }]);
}

export function toggleAuto(farm: Farm, id: RecipeId): Result {
  if (farm.upgrades[RECIPES[id].building] <= 0) return fail('Build it first');
  farm.auto = farm.auto.includes(id)
    ? farm.auto.filter(other => other !== id)
    : [...farm.auto, id];
  return done([]);
}

export function nightInWorkshops(farm: Farm): FarmEvent[] {
  const events: FarmEvent[] = [];
  farm.jobs = farm.jobs.filter(job => {
    job.left -= 1;
    if (job.left > 0) return true;
    const recipe = RECIPES[job.recipe];
    store(farm, recipe.makes, recipe.count);
    farm.totals.made += recipe.count;
    events.push({
      t: 'news',
      text: `${GOODS[recipe.makes].name} ready`,
      tone: 'good',
    });
    return false;
  });
  return events;
}

export function startAutoJobs(farm: Farm): void {
  // Deeper recipes first, so cake gets the flour before bread does.
  const order = [...farm.auto].sort(
    (a, b) => RECIPES[b].takes.length - RECIPES[a].takes.length
  );
  // Workshops never eat what the suggested project is waiting to be given.
  const pledged = new Map(suggestedAsks(farm));
  for (const id of order) {
    const spares = () =>
      RECIPES[id].takes.every(
        ([good, qty]) => held(farm, good) - (pledged.get(good) ?? 0) >= qty
      );
    while (spares() && make(farm, id).ok) {
      // Fill the free slots.
    }
  }
}
