// Scripted farmers that play whole campaigns through act(). They exist to tune
// the economy and to keep it honest: does skill pay, can anything be milked?

import { CROPS, CROP_IDS, inSeason, type CropId } from '../content/crops';
import {
  ANIMALS,
  RECIPE_IDS,
  RECIPES,
  type AnimalId,
  type UpgradeId,
} from '../content/farm';
import { GOODS, GOOD_IDS, isCrop, type GoodId } from '../content/goods';
import { CHALLENGES, type ChallengeId } from '../content/modes';
import { GOALS } from '../content/town';
import { act, helperBlock } from '../sim/actions';
import { advise, keptBack } from '../sim/advice';
import { held, keepsFor } from '../sim/barn';
import { thirstyTiles } from '../sim/day';
import { priceMood, quote } from '../sim/market';
import { createRng } from '@/games/shared/fx/juice';
import {
  averageSoil,
  canSow,
  fertilityOf,
  isRipe,
  landCost,
  ownedTiles,
  rulesOf,
  seasonOf,
  sowingOutlook,
  underGlass,
  upgradeCost,
} from '../sim/rules';
import { goalsDone, openGoals, progressOf } from '../sim/town';
import {
  CAMPAIGN_DAYS,
  SEASON_DAYS,
  type Farm,
  type Order,
  type Report,
} from '../sim/types';
import { forecast } from '../sim/weather';
import { feedInStore, roomFor } from '../sim/yard';

type BotRng = () => number;

export type Strategy =
  | 'careless'
  | 'casual'
  | 'sensible'
  | 'expert'
  | 'single'
  | 'idle';

export interface BotOptions {
  strategy: Strategy;
  /** The one crop a single-crop farmer grows, per season. */
  only?: CropId[];
  seed?: number;
}

export interface Run {
  farm: Farm;
  reports: Report[];
  /** Money earned from produce over the whole run. */
  income: number;
  /** Commands that succeeded, a rough measure of decisions. */
  actions: number;
  /** Takings by good; orders are listed under 'order'. */
  earned: Partial<Record<GoodId | 'order', number>>;
}

const careful = (s: Strategy) => s === 'sensible' || s === 'expert';

/** Days left in which a crop sown today can still be picked. */
function daysLeft(farm: Farm, crop: CropId, tile: number): number {
  const ends = farm.challenge
    ? CHALLENGES[farm.challenge].days - (farm.day - farm.start)
    : 99;
  if (underGlass(farm, tile)) return ends;
  let left = SEASON_DAYS - (farm.day % SEASON_DAYS);
  let season = seasonOf(farm.day);
  for (let i = 0; i < 3; i++) {
    season = (season + 1) % 4;
    if (!inSeason(crop, season)) break;
    left += SEASON_DAYS;
  }
  return Math.min(left, ends);
}

interface Plan {
  planted: Map<CropId, number>;
}

/** Profit per day the expert expects from sowing `crop` on this tile. */
function worth(
  farm: Farm,
  tile: number,
  id: CropId,
  plan: Plan,
  expert: boolean
): number {
  const crop = CROPS[id];
  const left = daysLeft(farm, id, tile);
  const growth = seasonOf(farm.day) === 3 && !underGlass(farm, tile) ? 2 : 1;
  const first = crop.days * growth;
  if (left <= first) return -1;
  const horizon = Math.min(left, 18);
  const picks = crop.regrow
    ? 1 + Math.floor(Math.max(0, horizon - first) / (crop.regrow * growth))
    : 1;
  const span = first + (picks - 1) * crop.regrow * growth;
  const good = GOODS[id];
  const units = crop.units * sowingOutlook(farm.tiles[tile], id);
  const already =
    (plan.planted.get(id) ?? 0) * crop.units + held(farm, id) * 0.5;
  // A fickle market punishes a single crop harder, and the expert knows it.
  const flood = expert && rulesOf(farm).wildMarket ? 1.4 : 0.55;
  let price =
    (good.price * good.season[seasonOf(farm.day + first)]) /
    (1 + (flood * already) / good.appetite);
  if (expert) price = Math.max(price, processedValue(farm, id, plan));
  let value = units * picks * price - crop.seed;
  // With the purse nearly empty, quick cheap crops keep the farm moving.
  if (expert && farm.money < crop.seed * 8) value *= farm.money / (crop.seed * 8);
  if (crop.gives) value += (100 - farm.tiles[tile].soil.n) * 0.12;
  return value / span;
}

function chooseCrop(
  farm: Farm,
  tile: number,
  plan: Plan,
  options: BotOptions,
  rng: BotRng
): CropId | null {
  const open = CROP_IDS.filter(
    id => canSow(farm, tile, id) && CROPS[id].seed <= farm.money
  );
  if (options.strategy === 'single') {
    const want = options.only?.find(id => open.includes(id));
    return want ?? null;
  }
  const viable = open.filter(id => daysLeft(farm, id, tile) > CROPS[id].days);
  if (!viable.length) return null;
  if (options.strategy === 'careless') {
    return open[Math.floor(rng() * open.length)];
  }
  const sellable = viable.filter(
    id => !(farm.challenge === 'keeper' && !usedByRecipe(farm, id))
  );
  const pool = sellable.length ? sellable : viable;
  let best: CropId | null = null;
  let bestWorth = 0;
  for (const id of pool) {
    let w = worth(farm, tile, id, plan, options.strategy === 'expert');
    if (options.strategy === 'sensible') w *= 0.75 + rng() * 0.5;
    if (farm.challenge === 'tired' && CROPS[id].gives) {
      w += fertilityOf(farm.tiles[tile]) < 58 ? 9 : 1;
    }
    if (farm.challenge === 'dry' && CROPS[id].thirst === 'thirsty') w *= 0.4;
    for (const order of farm.orders) {
      if (order.good === id && held(farm, id) < order.qty) w *= 1.6;
    }
    for (const goal of openGoals(farm)) {
      const progress = progressOf(farm, goal);
      if (progress.done) continue;
      for (const [good, need] of GOALS[goal].asks) {
        if (good === id && (progress.given[good] ?? 0) + held(farm, id) < need) {
          w *= 1.5;
        }
        // The expert sows for a project first: it is worth more than the crop.
        if (
          options.strategy === 'expert' &&
          good === id &&
          (progress.given[good] ?? 0) + held(farm, id) + (plan.planted.get(id) ?? 0) * CROPS[id].units * 0.6 < need
        ) {
          w = w * 1.5 + 4;
        }
        // The expert plans backwards from a project that asks for made goods.
        if (options.strategy !== 'expert') continue;
        const short = need - (progress.given[good] ?? 0) - held(farm, good);
        for (const r of RECIPE_IDS) {
          const recipe = RECIPES[r];
          if (recipe.makes !== good || short <= 0) continue;
          if (farm.upgrades[recipe.building] <= 0) continue;
          for (const [input, qty] of recipe.takes) {
            const have = held(farm, id) + (plan.planted.get(id) ?? 0) * 3;
            if (input === id && have < short * qty) w = w * 2 + 6;
          }
        }
      }
    }
    if (w > bestWorth) {
      bestWorth = w;
      best = id;
    }
  }
  return best;
}

/** Whether the barn, the beds and the herd can cover an order in time. */
function canFill(farm: Farm, offer: Order): boolean {
  const promised = farm.orders.reduce(
    (sum, o) => sum + (o.good === offer.good ? o.qty : 0),
    0
  );
  let supply = held(farm, offer.good) - keptBack(farm, offer.good) - promised;
  const good = offer.good;
  if (isCrop(good)) {
    for (const i of ownedTiles(farm)) {
      const tile = farm.tiles[i];
      if (tile.crop === good && !tile.dead && CROPS[good].days - tile.age < offer.days - 1) {
        supply += CROPS[good].units * 0.6;
      }
    }
    // Room to sow more and still pick it before the day.
    const room = Math.min(
      ownedTiles(farm).filter(i => !farm.tiles[i].crop).length,
      Math.floor(farm.money / CROPS[good].seed)
    );
    if (inSeason(good, seasonOf(farm.day)) && CROPS[good].days + 1 < offer.days) {
      supply += room * CROPS[good].units * 0.4;
    }
  }
  for (const id of ['chicken', 'cow', 'sheep', 'hive'] as const) {
    if (ANIMALS[id].product === good) {
      supply += (farm.animals[id] * (offer.days - 1)) / ANIMALS[id].every * 0.7;
    }
  }
  for (const r of farm.auto) {
    const recipe = RECIPES[r];
    if (recipe.makes !== good) continue;
    let batches = Math.min(3, Math.floor((offer.days - 1) / recipe.days) * 3);
    for (const [input, qty] of recipe.takes) {
      batches = Math.min(batches, Math.floor(held(farm, input) / qty));
    }
    supply += batches * recipe.count;
  }
  return supply >= offer.qty;
}

/** What one unit of a crop is worth once the workshops have had it. */
function processedValue(farm: Farm, id: CropId, plan: Plan): number {
  let best = 0;
  for (const r of RECIPE_IDS) {
    const recipe = RECIPES[r];
    if (farm.upgrades[recipe.building] <= 0) continue;
    const input = recipe.takes.find(([good]) => good === id);
    if (!input) continue;
    const others = recipe.takes.reduce(
      (sum, [good, qty]) => (good === id ? sum : sum + GOODS[good].price * qty),
      0
    );
    const each = (GOODS[recipe.makes].price * recipe.count - others) / input[1];
    // A workshop only gets through so much: beyond that the crop sells raw.
    const queued = held(farm, id) + (plan.planted.get(id) ?? 0) * CROPS[id].units;
    if (queued < input[1] * 9) best = Math.max(best, each * 0.85);
  }
  return best;
}

const usedByRecipe = (farm: Farm, id: CropId): boolean =>
  RECIPE_IDS.some(
    r =>
      farm.upgrades[RECIPES[r].building] > 0 &&
      RECIPES[r].takes.some(([good]) => good === id)
  );

function reservedFor(farm: Farm, good: GoodId): number {
  let n = 0;
  for (const order of farm.orders) if (order.good === good) n += order.qty;
  for (const goal of openGoals(farm)) {
    const progress = progressOf(farm, goal);
    if (progress.done) continue;
    for (const [g, need] of GOALS[goal].asks) {
      if (g === good) n += need - (progress.given[g] ?? 0);
    }
  }
  for (const r of farm.auto) {
    for (const [g, qty] of RECIPES[r].takes) if (g === good) n += qty * 2;
  }
  return n;
}

const SHOPPING: ReadonlyArray<UpgradeId | 'land' | AnimalId> = [
  'land',
  'chicken',
  'chicken',
  'land',
  'well',
  'chicken',
  'chicken',
  'land',
  'barrel',
  'can',
  'house',
  'mill',
  'sprinkler',
  'hive',
  'hive',
  'kitchen',
  'cow',
  'cow',
  'land',
  'dairy',
  'cellar',
  'cow',
  'cow',
  'well',
  'sprinkler',
  'press',
  'sheep',
  'sheep',
  'loom',
  'house',
  'byre',
  'sheep',
  'sheep',
  'glass',
  'coop',
  'sprinkler',
  'scarecrow',
  'cloth',
];

type Item = UpgradeId | 'land' | AnimalId;

/** On a challenge farm only what can pay for itself in time is worth buying. */
const CHALLENGE_SHOPPING: Record<ChallengeId, readonly Item[]> = {
  dry: ['barrel', 'well'],
  tired: ['chicken', 'chicken', 'cow', 'cow', 'chicken', 'chicken'],
  onepair: ['chicken', 'chicken', 'chicken', 'chicken', 'hive', 'can'],
  frost: ['cow', 'chicken', 'chicken', 'cow', 'dairy'],
  keeper: ['mill', 'kitchen', 'hive', 'hive', 'cow', 'dairy', 'chicken'],
  market: ['hive', 'chicken', 'chicken'],
  stamp: ['hive', 'hive', 'chicken', 'chicken'],
};

function shop(farm: Farm, act_: (c: Parameters<typeof act>[1]) => boolean) {
  const wanted = new Map<string, number>();
  const reserve = 60 + ownedTiles(farm).length * 4;
  const list = farm.challenge ? CHALLENGE_SHOPPING[farm.challenge] : SHOPPING;
  if (farm.challenge) {
    const def = CHALLENGES[farm.challenge];
    if (def.days - (farm.day - farm.start) < 12) return;
  }
  for (const item of list) {
    const n = (wanted.get(item) ?? 0) + 1;
    wanted.set(item, n);
    if (item === 'land') {
      if (farm.land >= n) continue;
      const cost = landCost(farm);
      if (cost === null) continue;
      if (farm.money < cost + reserve) return;
      act_({ c: 'land' });
    } else if (item in ANIMALS) {
      const id = item as AnimalId;
      if (farm.animals[id] >= n || roomFor(farm, id) <= 0) continue;
      if (farm.money < ANIMALS[id].cost + reserve) return;
      act_({ c: 'buyAnimal', animal: id });
    } else {
      const id = item as UpgradeId;
      if (farm.upgrades[id] >= n) continue;
      const cost = upgradeCost(farm, id);
      if (cost === null) continue;
      if (farm.money < cost + reserve) return;
      act_({ c: 'upgrade', id });
    }
  }
}

/** Someone who does what the screen suggests and otherwise muddles along. */
function casualDay(
  farm: Farm,
  rng: BotRng,
  act_: (c: Parameters<typeof act>[1]) => boolean
): void {
  const tiles = ownedTiles(farm);
  for (const i of tiles) {
    const tile = farm.tiles[i];
    if (isRipe(tile)) act_({ c: 'harvest', tile: i });
    else if (tile.dead || tile.pest) act_({ c: 'clear', tile: i });
  }
  for (const id of ['chicken', 'cow', 'sheep', 'hive'] as const) {
    if (farm.animals[id] > 0) act_({ c: 'tend', animal: id });
  }
  for (const order of [...farm.orders]) act_({ c: 'deliver', id: order.id });
  for (const offer of [...farm.offers]) {
    if (held(farm, offer.good) >= offer.qty && rng() < 0.5) {
      act_({ c: 'accept', id: offer.id });
      act_({ c: 'deliver', id: offer.id });
    }
  }

  // The farm card: taken up most days, missed some.
  let wanted: CropId | null = null;
  const advice = rng() < 0.8 ? advise(farm) : null;
  if (advice) {
    const step = advice.step;
    if (step.kind === 'give' && advice.goal) act_({ c: 'give', goal: advice.goal });
    else if (step.kind === 'pay' && advice.goal) {
      act_({ c: 'pay', goal: advice.goal, money: step.money });
    }
    else if (step.kind === 'sell') {
      for (const good of GOOD_IDS) {
        if (held(farm, good)) act_({ c: 'sell', good, qty: held(farm, good) });
      }
    } else if (
      step.kind === 'sow' ||
      step.kind === 'rest' ||
      step.kind === 'room'
    ) {
      wanted = step.crop;
    }
    else if (step.kind === 'make') act_({ c: 'make', recipe: step.recipe });
    else if (step.kind === 'build' && farm.money >= step.cost + 40) {
      act_({ c: 'upgrade', id: step.id });
    } else if (step.kind === 'buy' && farm.money >= step.cost + 40) {
      act_({ c: 'buyAnimal', animal: step.animal });
    }
  }

  // Market: sells what the project does not need, when the barn is looked at.
  if (rng() < 0.7) {
    for (const good of GOOD_IDS) {
      const spare = held(farm, good) - keptBack(farm, good);
      if (spare > 0) act_({ c: 'sell', good, qty: spare });
    }
  }
  const land = landCost(farm);
  if (land !== null && farm.money >= land + 150) act_({ c: 'land' });

  const eats = farm.animals.chicken + farm.animals.cow * 2 + farm.animals.sheep;
  if (eats > 0 && feedInStore(farm) < eats * 2) {
    act_({ c: 'buyFeed', qty: Math.min(eats * 3, Math.floor(farm.money / 8)) });
  }
  for (const i of thirstyTiles(farm)) {
    if (rng() < 0.9) act_({ c: 'water', tile: i });
  }
  let suggested = 0;
  for (const i of tiles) {
    const tile = farm.tiles[i];
    if (tile.crop) continue;
    let crop: CropId | null = null;
    // Half the empty beds go to the project's crop, the rest to favourites.
    if (wanted && canSow(farm, i, wanted) && suggested * 2 <= tiles.length) {
      crop = wanted;
    } else {
      const favourites = CROP_IDS.filter(
        id => canSow(farm, i, id) && CROPS[id].seed <= farm.money && daysLeft(farm, id, i) > CROPS[id].days
      ).slice(0, 4);
      crop = favourites.length ? favourites[Math.floor(rng() * favourites.length)] : null;
    }
    if (!crop || CROPS[crop].seed > farm.money) continue;
    if (!tile.tilled && !act_({ c: 'till', tile: i })) continue;
    if (act_({ c: 'sow', tile: i, crop })) {
      if (crop === wanted) suggested++;
      act_({ c: 'water', tile: i });
    }
  }
}

function playDay(
  farm: Farm,
  options: BotOptions,
  rng: BotRng,
  act_: (c: Parameters<typeof act>[1]) => boolean
): void {
  const s = options.strategy;
  if (s === 'idle') return;
  if (s === 'casual') return casualDay(farm, rng, act_);
  const lazy = s === 'careless';
  const tiles = ownedTiles(farm);

  for (const i of tiles) {
    const tile = farm.tiles[i];
    if (
      farm.challenge === 'tired' &&
      careful(s) &&
      tile.crop === 'clover' &&
      tile.age >= 2 &&
      fertilityOf(tile) < 60
    ) {
      act_({ c: 'clear', tile: i });
    } else if (isRipe(tile) && (!lazy || rng() < 0.6)) {
      act_({ c: 'harvest', tile: i });
    } else if (tile.dead || (tile.pest && s !== 'careless')) {
      act_({ c: 'clear', tile: i });
    }
  }

  if (careful(s) || s === 'single') {
    for (const goal of openGoals(farm)) {
      act_({ c: 'give', goal });
      const owed = GOALS[goal].money - progressOf(farm, goal).paid;
      // Early coins are better spent on the farm; in the last year, pay up.
      const last = farm.day >= CAMPAIGN_DAYS - SEASON_DAYS * 2;
      if (owed > 0 && farm.money > (last ? owed : owed * 1.5 + 200)) {
        act_({ c: 'pay', goal });
      }
    }
    for (const order of [...farm.orders]) act_({ c: 'deliver', id: order.id });
    for (const offer of [...farm.offers]) {
      if (s === 'expert') {
        // In a short challenge a missed promise costs little: reach further.
        // In a short challenge a missed promise costs little: reach for one
        // there is money to sow for.
        const worthTrying =
          farm.challenge !== null &&
          isCrop(offer.good) &&
          inSeason(offer.good, seasonOf(farm.day)) &&
          CROPS[offer.good].days + 1 < offer.days &&
          farm.money >= CROPS[offer.good].seed * (offer.qty / 3) &&
          farm.orders.length < 2;
        if (canFill(farm, offer) || worthTrying) {
          act_({ c: 'accept', id: offer.id });
        } else act_({ c: 'decline', id: offer.id });
        continue;
      }
      const crop = isCrop(offer.good) ? offer.good : null;
      const can =
        held(farm, offer.good) >= offer.qty * 0.6 ||
        (crop !== null && inSeason(crop, seasonOf(farm.day))) ||
        (!crop && held(farm, offer.good) > 0);
      if (can && rng() < 0.4) act_({ c: 'accept', id: offer.id });
    }
  }

  if (careful(s)) {
    for (const r of RECIPE_IDS) {
      if (farm.upgrades[RECIPES[r].building] > 0 && !farm.auto.includes(r)) {
        act_({ c: 'auto', recipe: r });
      }
      act_({ c: 'make', recipe: r });
    }
  }

  // Cash in the moment a challenge can be won.
  if (farm.challenge) {
    const def = CHALLENGES[farm.challenge];
    const worthNow = GOOD_IDS.reduce(
      (sum, good) =>
        sum +
        (farm.challenge === 'keeper' && isCrop(good)
          ? 0
          : quote(farm, good, held(farm, good))),
      farm.money
    );
    const last = def.days - (farm.day - farm.start) <= 2;
    if (worthNow >= def.goal.money || last) {
      for (const good of GOOD_IDS) {
        if (held(farm, good)) {
          act_({ c: 'sell', good, qty: held(farm, good) });
        }
      }
    }
  }

  // Sell.
  for (const good of GOOD_IDS) {
    let qty = held(farm, good);
    if (!qty) continue;
    if (s === 'expert') {
      const stack = farm.stock[good]!;
      const keeps = keepsFor(farm, good);
      const urgent = keeps > 0 && stack.age >= keeps - 2;
      const fodder =
        good === 'wheat' || good === 'corn' || good === 'clover'
          ? 2 * (farm.animals.chicken + farm.animals.cow * 2 + farm.animals.sheep)
          : 0;
      qty = Math.max(0, qty - reservedFor(farm, good) - fodder);
      if (!urgent) {
        if (priceMood(farm, good) < 0.85) continue;
        qty = Math.min(qty, Math.ceil(GOODS[good].appetite * 0.45));
      }
    } else if (s === 'sensible') {
      const reserved = reservedFor(farm, good);
      qty = Math.max(0, qty - reserved);
      if (priceMood(farm, good) < 0.6 && rng() < 0.7) continue;
    } else if (lazy && rng() < 0.5) {
      continue;
    }
    if (qty > 0) act_({ c: 'sell', good, qty });
  }

  if (careful(s) || s === 'single') {
    // The expert builds for the next project before anything else.
    if (s === 'expert' && !farm.challenge) {
      const step = advise(farm)?.step;
      if (step?.kind === 'build' && farm.money > step.cost + 100) {
        act_({ c: 'upgrade', id: step.id });
      } else if (step?.kind === 'buy' && farm.money > step.cost + 100) {
        act_({ c: 'buyAnimal', animal: step.animal });
      }
    }
    shop(farm, act_);
    for (const helper of ['pip', 'bram', 'nell', 'tilly'] as const) {
      if (farm.helpers.includes(helper) || helperBlock(farm, helper)) continue;
      const need =
        helper === 'pip'
          ? tiles.length >= 18
          : helper === 'bram'
            ? tiles.length >= 24
            : helper === 'nell'
              ? farm.animals.chicken + farm.animals.cow >= 4
              : false;
      if (need && farm.money > 200) act_({ c: 'hire', helper });
    }
  }

  const animals = farm.animals;
  const eats = animals.chicken + animals.cow * 2 + animals.sheep;
  if (eats > 0 && feedInStore(farm) < eats * 2) {
    act_({ c: 'buyFeed', qty: Math.min(eats * 3, Math.floor(farm.money / 8)) });
  }
  for (const id of ['chicken', 'cow', 'sheep', 'hive'] as const) {
    if (animals[id] > 0 && (!lazy || rng() < 0.6)) {
      act_({ c: 'tend', animal: id });
    }
  }

  // Water what needs it, then sow, then water the new sowings.
  const waterAll = () => {
    for (const i of thirstyTiles(farm)) {
      if (lazy && rng() < 0.45) continue;
      act_({ c: 'water', tile: i });
    }
  };
  waterAll();

  if (farm.upgrades.cloth > 0 && forecast(farm, 0) === 'frost' && !lazy) {
    for (const i of tiles) {
      const t = farm.tiles[i];
      if (t.crop && CROPS[t.crop].frostTender) act_({ c: 'cover', tile: i });
    }
  }

  if (careful(s) && farm.compost >= 1) {
    const poor = [...tiles].sort(
      (a, b) => fertilityOf(farm.tiles[a]) - fertilityOf(farm.tiles[b])
    );
    for (const i of poor) {
      if (farm.compost < 1 || fertilityOf(farm.tiles[i]) > 70) break;
      act_({ c: 'compost', tile: i });
    }
  }

  const plan: Plan = { planted: new Map() };
  for (const i of tiles) {
    const c = farm.tiles[i].crop;
    if (c) plan.planted.set(c, (plan.planted.get(c) ?? 0) + 1);
  }
  for (const i of tiles) {
    const tile = farm.tiles[i];
    if (tile.crop) continue;
    const crop = chooseCrop(farm, i, plan, options, rng);
    if (!crop) continue;
    if (!tile.tilled && !act_({ c: 'till', tile: i })) continue;
    if (act_({ c: 'sow', tile: i, crop })) {
      plan.planted.set(crop, (plan.planted.get(crop) ?? 0) + 1);
      act_({ c: 'water', tile: i });
    }
  }
}

export function playFarm(
  farm: Farm,
  options: BotOptions,
  days: number
): Run {
  const rng = createRng(options.seed ?? 7);
  const run: Run = { farm, reports: [], income: 0, actions: 0, earned: {} };
  const act_ = (cmd: Parameters<typeof act>[1]): boolean => {
    const result = act(farm, cmd);
    if (result.ok) {
      run.actions++;
      for (const e of result.events) {
        if (e.t !== 'sale' && e.t !== 'order') continue;
        run.income += e.money;
        const key = e.t === 'sale' ? e.good : 'order';
        run.earned[key] = (run.earned[key] ?? 0) + e.money;
      }
    }
    return result.ok;
  };
  const end = farm.day + days;
  while (farm.day < end && !farm.over) {
    playDay(farm, options, rng, act_);
    if (farm.over) break;
    act_({ c: 'sleep' });
    if (farm.report) {
      run.reports.push(farm.report);
      act_({ c: 'closeReport' });
    }
  }
  return run;
}

export const summary = (run: Run) => ({
  money: Math.round(run.farm.money),
  income: Math.round(run.income),
  score: run.farm.score,
  goals: goalsDone(run.farm),
  soil: Math.round(averageSoil(run.farm)),
  land: run.farm.land,
  bestSeason: Math.round(run.farm.totals.bestSeason),
  day: run.farm.day,
});
