// Orders from the neighbours and the projects that wake the valley.

import { CROPS, CROP_IDS, inSeason } from '../content/crops';
import { ANIMALS, RECIPES, RECIPE_IDS } from '../content/farm';
import { GOODS, isCrop, type GoodId } from '../content/goods';
import { GOALS, GOAL_IDS, VILLAGERS, VILLAGER_IDS } from '../content/town';
import type { GoalId } from '../content/town';
import { held, take } from './barn';
import { clamp, nextRandom, rulesOf, seasonOf, yearOf } from './rules';
import { addIncome, addPoints } from './scoring';
import {
  SEASON_DAYS,
  type Farm,
  type FarmEvent,
  type GoalProgress,
  type Order,
  type Result,
} from './types';

const fail = (why: string): Result => ({ ok: false, why, events: [] });
const done = (events: FarmEvent[]): Result => ({ ok: true, events });

export const MAX_ORDERS = 3;
const OFFERS = 3;

/** Extra pay for keeping promises: +15% for each order in a row, up to +75%. */
export const streakBonus = (farm: Farm): number =>
  Math.min(5, farm.streak) * 0.15;

export const orderPay = (farm: Farm, order: Order): number =>
  Math.round(order.pay * (1 + streakBonus(farm)));

/** Goods the farm could plausibly hand over within a fortnight. */
export function producible(farm: Farm): GoodId[] {
  const out = new Set<GoodId>();
  const season = seasonOf(farm.day);
  const left = SEASON_DAYS - (farm.day % SEASON_DAYS);
  for (const id of CROP_IDS) {
    if (inSeason(id, season) && CROPS[id].days < left + 1) out.add(id);
  }
  for (const id of ['chicken', 'cow', 'sheep', 'hive'] as const) {
    if (farm.animals[id] > 0) out.add(ANIMALS[id].product);
  }
  for (const id of RECIPE_IDS) {
    const recipe = RECIPES[id];
    if (farm.upgrades[recipe.building] <= 0) continue;
    if (
      recipe.takes.every(
        ([good]) => out.has(good) || held(farm, good) > 0 || good === 'flour'
      )
    ) {
      out.add(recipe.makes);
    }
  }
  for (const id of Object.keys(farm.stock) as GoodId[]) {
    if (held(farm, id) >= 4) out.add(id);
  }
  return [...out];
}

function makeOffer(farm: Farm): Order | null {
  const options = producible(farm).filter(
    good =>
      good !== 'clover' &&
      !(rulesOf(farm).noRawSales && isCrop(good)) &&
      !farm.offers.some(o => o.good === good) &&
      !farm.orders.some(o => o.good === good)
  );
  if (!options.length) return null;
  const good = options[Math.floor(nextRandom(farm) * options.length)];
  const fans = VILLAGER_IDS.filter(id => VILLAGERS[id].wants.includes(good));
  const pool = fans.length ? fans : VILLAGER_IDS;
  const from = pool[Math.floor(nextRandom(farm) * pool.length)];
  const def = GOODS[good];
  const scale =
    0.3 + nextRandom(farm) * 0.35 + Math.min(2, yearOf(farm.day) - 1) * 0.2;
  const qty = Math.max(2, Math.round(def.appetite * scale));
  let pay = qty * def.price * def.season[seasonOf(farm.day)] * 1.4;
  pay *= 1 + farm.rep / 500;
  pay *= rulesOf(farm).orderBonus ?? 1;
  if (farm.goals.banquet?.done) pay *= 1.2;
  const grow = isCrop(good) ? CROPS[good].days : 4;
  const days = grow + 3 + Math.floor(nextRandom(farm) * 4);
  return {
    id: farm.nextId++,
    from,
    good,
    qty,
    pay: Math.round(pay),
    due: farm.day + 4,
    days,
  };
}

export function refreshOffers(farm: Farm): void {
  farm.offers = farm.offers.filter(o => o.due > farm.day);
  if (farm.offers.length >= OFFERS) return;
  // One new face at a time after the board is first filled.
  const wanted = farm.offers.length === 0 ? OFFERS : farm.offers.length + 1;
  while (farm.offers.length < wanted) {
    const offer = makeOffer(farm);
    if (!offer) break;
    farm.offers.push(offer);
  }
}

export function accept(farm: Farm, id: number): Result {
  const offer = farm.offers.find(o => o.id === id);
  if (!offer) return fail('Gone');
  if (farm.orders.length >= MAX_ORDERS) return fail('Three at most');
  farm.offers = farm.offers.filter(o => o.id !== id);
  farm.orders.push({ ...offer, due: farm.day + offer.days });
  return done([]);
}

export function decline(farm: Farm, id: number): Result {
  farm.offers = farm.offers.filter(o => o.id !== id);
  return done([]);
}

export function deliver(farm: Farm, id: number): Result {
  const order = farm.orders.find(o => o.id === id);
  if (!order) return fail('Gone');
  if (held(farm, order.good) < order.qty) return fail('Not enough yet');
  take(farm, order.good, order.qty);
  farm.orders = farm.orders.filter(o => o.id !== id);
  farm.rep = clamp(farm.rep + 4, 0, 100);
  const money = orderPay(farm, order);
  farm.streak += 1;
  farm.ledger.orders += 1;
  farm.totals.orders += 1;
  addIncome(farm, money);
  addPoints(farm, 80 + money * 0.3);
  return done([{ t: 'order', money }]);
}

export function expireOrders(farm: Farm): FarmEvent[] {
  const late = farm.orders.filter(o => o.due < farm.day);
  if (!late.length) return [];
  farm.orders = farm.orders.filter(o => o.due >= farm.day);
  farm.rep = clamp(farm.rep - 6 * late.length, 0, 100);
  farm.streak = 0;
  return late.map(o => ({
    t: 'news' as const,
    text: `Missed ${VILLAGERS[o.from].name}'s order`,
    tone: 'bad' as const,
  }));
}

export const progressOf = (farm: Farm, id: GoalId): GoalProgress =>
  farm.goals[id] ?? { given: {}, paid: 0, done: false };

/** Projects on the board now; challenge farms have none. */
export function openGoals(farm: Farm): GoalId[] {
  if (farm.mode === 'challenge') return [];
  const year = yearOf(farm.day);
  return GOAL_IDS.filter(id => GOALS[id].year <= year);
}

export const goalsDone = (farm: Farm): number =>
  GOAL_IDS.filter(id => farm.goals[id]?.done).length;

/** Close any project whose asks are already met. */
export const settleGoals = (farm: Farm): FarmEvent[] =>
  openGoals(farm).flatMap(id => finishIfMet(farm, id));

function finishIfMet(farm: Farm, id: GoalId): FarmEvent[] {
  const goal = GOALS[id];
  const progress = farm.goals[id];
  if (!progress || progress.done) return [];
  const met =
    progress.paid >= goal.money &&
    goal.asks.every(([good, qty]) => (progress.given[good] ?? 0) >= qty);
  if (!met) return [];
  progress.done = true;
  farm.rep = clamp(farm.rep + 10, 0, 100);
  farm.ledger.goals += 1;
  farm.yearGoals += 1;
  farm.totals.goals += 1;
  addPoints(farm, 500 + (goal.year - 1) * 900);
  return [
    { t: 'goal', id },
    { t: 'news', text: goal.perk, tone: 'good' },
  ];
}

export function give(farm: Farm, id: GoalId): Result {
  if (!openGoals(farm).includes(id)) return fail('Not yet');
  const progress = progressOf(farm, id);
  if (progress.done) return fail('Finished');
  let moved = 0;
  for (const [good, need] of GOALS[id].asks) {
    const given = progress.given[good] ?? 0;
    const taken = take(farm, good, need - given);
    if (taken) progress.given[good] = given + taken;
    moved += taken;
  }
  if (!moved) {
    const finished = finishIfMet(farm, id);
    return finished.length ? done(finished) : fail('Nothing to give yet');
  }
  farm.goals[id] = progress;
  addPoints(farm, moved * 4);
  return done(finishIfMet(farm, id));
}

/** `most` pays one instalment; without it, everything that can be. */
export function pay(farm: Farm, id: GoalId, most = Infinity): Result {
  if (!openGoals(farm).includes(id)) return fail('Not yet');
  const progress = progressOf(farm, id);
  const owed = GOALS[id].money - progress.paid;
  if (progress.done || owed <= 0) return fail('Paid');
  const money = Math.min(owed, most, Math.floor(farm.money));
  if (money <= 0) return fail('Not enough money');
  farm.money -= money;
  farm.ledger.spent += money;
  progress.paid += money;
  farm.goals[id] = progress;
  return done([{ t: 'spend', money }, ...finishIfMet(farm, id)]);
}
