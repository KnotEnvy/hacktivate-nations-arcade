// The one next thing to do for the town: which project to work on and the single
// step that moves it. The farm screen shows it; the casual bot follows it.

import { CROPS, CROP_IDS, inSeason, type CropId } from '../content/crops';
import {
  ANIMALS,
  ANIMAL_IDS,
  RECIPES,
  RECIPE_IDS,
  SLOTS_PER_BUILDING,
  type AnimalId,
  type RecipeId,
  type UpgradeId,
} from '../content/farm';
import { GOODS, GOOD_IDS, isCrop, type GoodId } from '../content/goods';
import { CHALLENGES } from '../content/modes';
import { GOALS, type GoalId } from '../content/town';
import { held } from './barn';
import { quote } from './market';
import {
  averageSoil,
  canSow,
  ownedTiles,
  rulesOf,
  seasonOf,
  upgradeCost,
} from './rules';
import { openGoals, progressOf } from './town';
import type { Farm } from './types';
import { busySlots, hasIngredients, roomFor } from './yard';

export type Step =
  | { kind: 'give'; good: GoodId; qty: number }
  | { kind: 'pay'; money: number }
  | { kind: 'earn'; money: number }
  | { kind: 'sow'; crop: CropId }
  | { kind: 'rest'; crop: CropId }
  | { kind: 'grow'; good: GoodId }
  | { kind: 'wait'; crop: CropId; season: number }
  /** In season, but every bed is taken. */
  | { kind: 'room'; crop: CropId }
  | { kind: 'build'; id: UpgradeId; cost: number }
  | { kind: 'buy'; animal: AnimalId; cost: number }
  | { kind: 'make'; recipe: RecipeId }
  /** Selling what is in the barn would win the challenge. */
  | { kind: 'sell' };

export interface Advice {
  /** Null on a challenge farm, where the goal is the farm's own. */
  goal: GoalId | null;
  /** The good the step is about; null when only money is left. */
  good: GoodId | null;
  /** Given or in the barn, out of what is asked (money when `good` is null). */
  have: number;
  need: number;
  step: Step;
}

/** Soil below this and the field needs a rest more than the town needs crops. */
const TIRED = 34;

const makerOf = (good: GoodId): RecipeId | undefined =>
  RECIPE_IDS.find(id => RECIPES[id].makes === good);

const animalFor = (good: GoodId): AnimalId | undefined =>
  ANIMAL_IDS.find(id => ANIMALS[id].product === good);

const growing = (farm: Farm, crop: CropId): number =>
  ownedTiles(farm).filter(i => {
    const tile = farm.tiles[i];
    return tile.crop === crop && !tile.dead;
  }).length;

const restCrop = (farm: Farm): CropId =>
  (['peas', 'beans', 'clover'] as const).find(id =>
    inSeason(id, seasonOf(farm.day))
  ) ?? 'clover';

/** The next step towards having `qty` more of `good`. */
function towards(farm: Farm, good: GoodId, qty: number, depth: number): Step {
  if (isCrop(good)) {
    const season = seasonOf(farm.day);
    const beds = ownedTiles(farm);
    // Roughly two thirds of the packet's promise reaches the barn.
    const coming = growing(farm, good) * CROPS[good].units * 0.65;
    if (coming >= qty) return { kind: 'grow', good };
    const sowable = beds.filter(
      i => canSow(farm, i, good) && !farm.tiles[i].crop
    );
    if (sowable.length) {
      if (farm.money < CROPS[good].seed) {
        return { kind: 'earn', money: CROPS[good].seed };
      }
      return averageSoil(farm) < TIRED
        ? { kind: 'rest', crop: restCrop(farm) }
        : { kind: 'sow', crop: good };
    }
    if (beds.some(i => canSow(farm, i, good) || inSeason(good, season))) {
      return growing(farm, good)
        ? { kind: 'grow', good }
        : { kind: 'room', crop: good };
    }
    let next = season;
    for (let k = 1; k <= 4; k++) {
      next = (season + k) % 4;
      if (inSeason(good, next)) break;
    }
    return { kind: 'wait', crop: good, season: next };
  }
  const animal = animalFor(good);
  if (animal) {
    const { cost, every } = ANIMALS[animal];
    const owned = farm.animals[animal];
    // A herd that would take more than a fortnight wants another head.
    const slow = (owned * 14) / every < qty;
    if (
      roomFor(farm, animal) > 0 &&
      (owned === 0 || (slow && farm.money >= cost + 60))
    ) {
      return { kind: 'buy', animal, cost };
    }
    return { kind: 'grow', good };
  }
  const id = makerOf(good);
  if (!id) return { kind: 'grow', good };
  // Pickles can come from either vegetable: use whichever is to hand.
  const recipes = RECIPE_IDS.filter(r => RECIPES[r].makes === good);
  const recipe =
    recipes
      .map(r => RECIPES[r])
      .find(r =>
        r.takes.every(([g]) => !isCrop(g) || held(farm, g) > 0 || growing(farm, g) > 0 || inSeason(g, seasonOf(farm.day)))
      ) ?? RECIPES[id];
  if (farm.upgrades[recipe.building] <= 0) {
    return {
      kind: 'build',
      id: recipe.building,
      cost: upgradeCost(farm, recipe.building) ?? 0,
    };
  }
  if (farm.jobs.some(j => RECIPES[j.recipe].makes === good)) {
    return { kind: 'grow', good };
  }
  for (const [input, each] of recipe.takes) {
    const short = each * Math.ceil(qty / recipe.count) - held(farm, input);
    if (held(farm, input) < each && depth < 3) {
      return towards(farm, input, short, depth + 1);
    }
  }
  return { kind: 'make', recipe: recipe.id };
}

interface Want {
  good: GoodId;
  missing: number;
  given: number;
  asked: number;
}

function wants(farm: Farm, goal: GoalId): Want[] {
  const progress = progressOf(farm, goal);
  return GOALS[goal].asks
    .map(([good, asked]) => {
      const given = Math.min(asked, progress.given[good] ?? 0);
      return { good, given, asked, missing: asked - given };
    })
    .filter(w => w.missing > 0);
}

/** Steps the player can act on today beat ones that are only a wait. */
const PROMPTNESS: Record<Step['kind'], number> = {
  give: 8,
  pay: 8,
  sow: 4,
  rest: 4,
  make: 4,
  build: 3,
  buy: 3,
  grow: 1,
  earn: 0,
  wait: 0,
  room: 0,
  sell: 9,
};

/** Something to save for is no more pressing than money owed. */
const promptness = (farm: Farm, step: Step): number =>
  (step.kind === 'buy' || step.kind === 'build') && farm.money < step.cost
    ? 0.5
    : PROMPTNESS[step.kind];

/** Left in the purse after an instalment, so the beds can still be sown. */
const SEED_MONEY = 40;

/**
 * A big sum goes in by fifths: the building visibly rises, and the money is
 * banked before it can be spent on something else.
 */
function coins(purse: number, total: number, owed: number): Step {
  if (purse >= owed) return { kind: 'pay', money: owed };
  const fifth = Math.max(100, Math.ceil(total / 50) * 10);
  if (owed <= Math.max(150, fifth)) return { kind: 'earn', money: owed };
  return purse >= fifth + SEED_MONEY
    ? { kind: 'pay', money: fifth }
    : { kind: 'earn', money: fifth + SEED_MONEY };
}

/** The step for one project, and the good it concerns. */
function plan(farm: Farm, goal: GoalId): (Advice & { goal: GoalId }) | null {
  const def = GOALS[goal];
  const owed = def.money - progressOf(farm, goal).paid;
  const open = wants(farm, goal);
  const ready = open.find(w => held(farm, w.good) > 0);
  if (ready) {
    return {
      goal,
      good: ready.good,
      have: ready.given,
      need: ready.asked,
      step: {
        kind: 'give',
        good: ready.good,
        qty: Math.min(ready.missing, held(farm, ready.good)),
      },
    };
  }
  // Coins go in as soon as they can be spared, or once nothing else is asked.
  if (owed > 0 && (farm.money >= owed * 2 + 200 || !open.length)) {
    return {
      goal,
      good: null,
      have: def.money - owed,
      need: def.money,
      step: coins(farm.money, def.money, owed),
    };
  }
  // Of the goods still wanted, the one that can be worked on soonest.
  let best: (Advice & { goal: GoalId }) | null = null;
  for (const want of open) {
    const step = towards(farm, want.good, want.missing, 0);
    if (best && promptness(farm, step) <= promptness(farm, best.step)) continue;
    best = { goal, good: want.good, have: want.given, need: want.asked, step };
  }
  return best;
}

/** Money in hand plus what the barn would fetch today. */
export function worthNow(farm: Farm): number {
  const rawBarred = rulesOf(farm).noRawSales === true;
  return GOOD_IDS.reduce(
    (sum, good) =>
      rawBarred && isCrop(good) ? sum : sum + quote(farm, good, held(farm, good)),
    Math.floor(farm.money)
  );
}

const usedByWorkshop = (farm: Farm, crop: CropId): boolean =>
  RECIPE_IDS.some(
    id =>
      farm.upgrades[RECIPES[id].building] > 0 &&
      RECIPES[id].takes.some(([good]) => good === crop)
  );

/** The crop that earns most per bed per day from here to the deadline. */
function bestSeller(farm: Farm, daysLeft: number): CropId | null {
  const season = seasonOf(farm.day);
  const rules = rulesOf(farm);
  const beds = ownedTiles(farm);
  let best: CropId | null = null;
  let bestRate = 0;
  for (const id of CROP_IDS) {
    const crop = CROPS[id];
    if (crop.days >= daysLeft || crop.seed > farm.money) continue;
    if (!beds.some(i => canSow(farm, i, id))) continue;
    const price = GOODS[id].price * GOODS[id].season[season];
    let rate = (crop.units * price - crop.seed) / crop.days;
    if (rules.noRain && crop.thirst === 'thirsty') rate *= 0.4;
    if (rules.noRawSales && !usedByWorkshop(farm, id)) rate *= 0.1;
    if (rate > bestRate) {
      best = id;
      bestRate = rate;
    }
  }
  return best;
}

function adviseChallenge(farm: Farm): Advice | null {
  if (!farm.challenge) return null;
  const def = CHALLENGES[farm.challenge];
  const money = def.goal.money;
  const soil = def.goal.soil;
  const rich = soil === undefined || averageSoil(farm) >= soil;
  const have = Math.min(money, worthNow(farm));
  const about = { goal: null, good: null, have, need: money };
  if (have >= money && rich) return { ...about, step: { kind: 'sell' } };
  const daysLeft = def.days - (farm.day - farm.start);
  // Turn what is already in the barn into something worth more.
  const ready = RECIPE_IDS.find(
    id =>
      farm.upgrades[RECIPES[id].building] > 0 &&
      busySlots(farm, RECIPES[id].building) < SLOTS_PER_BUILDING &&
      hasIngredients(farm, id) &&
      RECIPES[id].days < daysLeft
  );
  if (ready) return { ...about, step: { kind: 'make', recipe: ready } };
  // Purchases only while there is time for them to pay for themselves.
  if (daysLeft >= 10) {
    const wanted: Partial<Record<UpgradeId | AnimalId, number>> = {};
    for (const item of def.tips) {
      const n = (wanted[item] ?? 0) + 1;
      wanted[item] = n;
      const animal = ANIMAL_IDS.find(id => id === item);
      if (animal) {
        if (farm.animals[animal] >= n || roomFor(farm, animal) <= 0) continue;
        const { cost } = ANIMALS[animal];
        if (farm.money >= cost + 30) {
          return { ...about, step: { kind: 'buy', animal, cost } };
        }
      } else {
        const id = item as UpgradeId;
        if (farm.upgrades[id] >= n) continue;
        const cost = upgradeCost(farm, id);
        if (cost !== null && farm.money >= cost + 30) {
          return { ...about, step: { kind: 'build', id, cost } };
        }
      }
      break;
    }
  }
  if (!rich) return { ...about, step: { kind: 'rest', crop: restCrop(farm) } };
  const crop = bestSeller(farm, daysLeft);
  return crop ? { ...about, step: { kind: 'sow', crop } } : null;
}

export function advise(farm: Farm): Advice | null {
  if (farm.over) return null;
  if (farm.challenge) return adviseChallenge(farm);
  let best: (Advice & { goal: GoalId }) | null = null;
  let bestScore = -Infinity;
  for (const goal of openGoals(farm)) {
    if (progressOf(farm, goal).done) continue;
    const advice = plan(farm, goal);
    if (!advice) continue;
    const def = GOALS[goal];
    const asked = def.asks.reduce((sum, [, n]) => sum + n, 0);
    const missing = wants(farm, goal).reduce((sum, w) => sum + w.missing, 0);
    // One year's projects are finished before the next year's are suggested.
    const value =
      promptness(farm, advice.step) + (1 - missing / asked) * 3 - def.year * 20;
    if (value > bestScore) {
      bestScore = value;
      best = advice;
    }
  }
  return best;
}

/** What the suggested project has still to be given. */
export function suggestedAsks(farm: Farm): Array<[GoodId, number]> {
  const goal = advise(farm)?.goal;
  return goal ? wants(farm, goal).map(w => [w.good, w.missing]) : [];
}

/**
 * Units of `good` that "sell all" leaves in the barn: what the projects of the
 * year being worked on, and any already begun, still ask for.
 */
export function keptBack(farm: Farm, good: GoodId): number {
  const suggested = advise(farm)?.goal;
  if (!suggested) return 0;
  const year = GOALS[suggested].year;
  let wanted = 0;
  for (const goal of openGoals(farm)) {
    const progress = progressOf(farm, goal);
    if (progress.done) continue;
    const begun = progress.paid > 0 || Object.keys(progress.given).length > 0;
    if (!begun && GOALS[goal].year > year) continue;
    wanted += wants(farm, goal).find(w => w.good === good)?.missing ?? 0;
  }
  return Math.min(wanted, held(farm, good));
}
