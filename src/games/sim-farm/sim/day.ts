// Sleeping: the night resolves, the morning arrives, seasons and years turn.

import {
  ANIMALS,
  HELPERS,
  RECIPES,
  type AnimalId,
  type HelperId,
} from '../content/farm';
import { GOODS, GOOD_IDS, isCrop } from '../content/goods';
import { CHALLENGES } from '../content/modes';
import { keptBack } from './advice';
import { held, spoil, take } from './barn';
import {
  clear,
  harvest,
  nightOnField,
  soak,
  turnSeason,
} from './field';
import { driftMarket, priceOf, quote, recordSale } from './market';
import {
  averageSoil,
  clamp,
  isRipe,
  maxEnergy,
  nextRandom,
  ownedTiles,
  rulesOf,
  seasonOf,
  tankSize,
  underGlass,
  wellYield,
  yearOf,
} from './rules';
import { addIncome, addPoints, revenuePoints } from './scoring';
import {
  expireOrders,
  goalsDone,
  producible,
  refreshOffers,
  settleGoals,
} from './town';
import {
  CAMPAIGN_DAYS,
  SEASON_DAYS,
  YEAR_DAYS,
  type Farm,
  type FarmEvent,
  type Ledger,
  type Result,
} from './types';
import { rollSky } from './weather';
import {
  eat,
  gather,
  nightInWorkshops,
  nightInYard,
  startAutoJobs,
} from './yard';

export const emptyLedger = (): Ledger => ({
  income: 0,
  spent: 0,
  harvests: 0,
  orders: 0,
  goals: 0,
  lost: 0,
  points: 0,
});

const PIP_TILES = 14;
const BRAM_TILES = 14;
const SPRINKLER_TILES = 8;

/** Tiles that will go thirsty, driest first. */
export function thirstyTiles(farm: Farm): number[] {
  return ownedTiles(farm)
    .filter(i => {
      const t = farm.tiles[i];
      return (
        t.crop !== null &&
        !t.dead &&
        !isRipe(t) &&
        !underGlass(farm, i) &&
        t.water <= 2
      );
    })
    .sort((a, b) => farm.tiles[a].water - farm.tiles[b].water);
}

function waterFree(farm: Farm, count: number): number {
  let watered = 0;
  for (const i of thirstyTiles(farm)) {
    if (watered >= count || farm.water < 1) break;
    farm.water -= 1;
    soak(farm.tiles[i]);
    watered++;
  }
  return watered;
}

/** Bram borrows no energy from the farmer. */
function bramsRound(farm: Farm): FarmEvent[] {
  const events: FarmEvent[] = [];
  const energy = farm.energy;
  let done = 0;
  for (const i of ownedTiles(farm)) {
    if (done >= BRAM_TILES) break;
    const tile = farm.tiles[i];
    farm.energy = 1;
    if (tile.crop && tile.pest && !tile.dead) {
      events.push(...clear(farm, i).events);
      done++;
    } else if (isRipe(tile)) {
      events.push(...harvest(farm, i).events);
      done++;
    }
  }
  farm.energy = energy;
  return events;
}

function tillysStall(farm: Farm): FarmEvent[] {
  const events: FarmEvent[] = [];
  const noRaw = rulesOf(farm).noRawSales === true;
  for (const good of GOOD_IDS) {
    if (noRaw && isCrop(good)) continue;
    // Hold back what orders, projects and the workshops are waiting for.
    let reserved = 0;
    for (const order of farm.orders) {
      if (order.good === good) reserved += order.qty;
    }
    for (const id of farm.auto) {
      for (const [need, qty] of RECIPES[id].takes) {
        if (need === good) reserved += qty * 3;
      }
    }
    if (good === 'wheat' || good === 'corn' || good === 'clover') {
      reserved +=
        3 * (farm.animals.chicken + farm.animals.cow * 2 + farm.animals.sheep);
    }
    let spare = held(farm, good) - reserved - keptBack(farm, good);
    let qty = 0;
    // Sell only while each unit still fetches a fair price.
    const before = farm.glut[good] ?? 0;
    while (spare > 0 && priceOf(farm, good) >= GOODS[good].price * 0.82) {
      recordSale(farm, good, 1);
      spare--;
      qty++;
    }
    farm.glut[good] = before;
    if (!qty) continue;
    const money = quote(farm, good, qty);
    take(farm, good, qty);
    recordSale(farm, good, qty);
    addIncome(farm, money);
    farm.totals.sales += money;
    events.push({ t: 'sale', good, qty, money });
  }
  return events;
}

/** What the hired hands and sprinklers do as the day starts. */
export function morningChores(farm: Farm): FarmEvent[] {
  const events: FarmEvent[] = [];
  const has = (id: HelperId) => farm.helpers.includes(id);
  waterFree(farm, farm.upgrades.sprinkler * SPRINKLER_TILES);
  if (has('bram')) events.push(...bramsRound(farm));
  if (has('pip')) waterFree(farm, PIP_TILES);
  if (has('nell')) {
    for (const id of ['chicken', 'cow', 'sheep', 'hive'] as AnimalId[]) {
      const count = farm.animals[id];
      if (count <= 0 || farm.tended[id]) continue;
      if (!eat(farm, ANIMALS[id].eats * count)) continue;
      farm.tended[id] = true;
      events.push(...gather(farm, id));
    }
  }
  if (has('tilly')) events.push(...tillysStall(farm));
  return events;
}

function payWages(farm: Farm): FarmEvent[] {
  const events: FarmEvent[] = [];
  farm.helpers = farm.helpers.filter(id => {
    const { wage, name } = HELPERS[id];
    if (farm.money >= wage) {
      farm.money -= wage;
      farm.ledger.spent += wage;
      return true;
    }
    events.push({ t: 'news', text: `${name} went home unpaid`, tone: 'bad' });
    return false;
  });
  return events;
}

function morningWeather(farm: Farm): FarmEvent[] {
  const w = farm.sky[0].w;
  const barrel = farm.upgrades.barrel * 6;
  if (w === 'rain' || w === 'storm') {
    for (const i of ownedTiles(farm)) {
      if (farm.tiles[i].tilled) soak(farm.tiles[i], w === 'storm' ? 6 : 5);
    }
    farm.water += (w === 'storm' ? 14 : 9) + barrel;
  } else if (w === 'snow') {
    for (const i of ownedTiles(farm)) {
      const tile = farm.tiles[i];
      if (tile.tilled) tile.water = Math.min(6, tile.water + 2);
    }
    farm.water += 4;
  }
  return [];
}

function reportSeason(farm: Farm): void {
  const ended = farm.day - 1;
  const soil = averageSoil(farm);
  // Good husbandry counts, but only for a farm that actually sold something.
  addPoints(farm, Math.min(soil * 3, revenuePoints(farm.ledger.income)));
  farm.totals.bestSeason = Math.max(farm.totals.bestSeason, farm.ledger.income);
  farm.totals.seasons += 1;
  let festival: number | null = null;
  if (farm.day % YEAR_DAYS === 0) {
    festival = farm.yearGoals;
    addPoints(farm, 300 * farm.yearGoals);
    farm.money += 40 * farm.yearGoals;
    farm.yearGoals = 0;
  }
  farm.report = {
    ...farm.ledger,
    year: yearOf(ended),
    season: seasonOf(ended),
    soil: Math.round(soil),
    festival,
  };
  farm.ledger = emptyLedger();
}

/** Nothing left to grow or sell and no money for seed: a neighbour helps. */
function rescue(farm: Farm): FarmEvent[] {
  // Once in four days at most. The saved field keeps its old name.
  const stretch = Math.floor(farm.day / 4);
  if (farm.money >= 12 || farm.lentSeason === stretch) return [];
  const alive = ownedTiles(farm).some(i => {
    const t = farm.tiles[i];
    return t.crop !== null && !t.dead;
  });
  const goods = Object.keys(farm.stock).length > 0;
  const animals = farm.animals.chicken + farm.animals.cow > 0;
  if (alive || goods || animals) return [];
  farm.money += 30;
  farm.lentSeason = stretch;
  return [{ t: 'news', text: 'Hazel left seed money', tone: 'good' }];
}

export function checkChallenge(farm: Farm): FarmEvent[] {
  if (!farm.challenge || farm.over) return [];
  const def = CHALLENGES[farm.challenge];
  const met =
    farm.money >= def.goal.money &&
    (def.goal.soil === undefined || averageSoil(farm) >= def.goal.soil);
  if (met) {
    farm.over = { won: true, goals: 0 };
    addPoints(farm, 1200);
    return [{ t: 'over' }];
  }
  if (farm.day - farm.start >= def.days) {
    farm.over = { won: false, goals: 0 };
    return [{ t: 'over' }];
  }
  return [];
}

export function sleep(farm: Farm): Result {
  if (farm.over) return { ok: false, why: 'The farm is done', events: [] };
  if (farm.report) return { ok: false, why: 'Read the report', events: [] };
  const events: FarmEvent[] = [{ t: 'day' }];
  const weather = farm.sky[0].w;
  events.push(...nightOnField(farm, weather));
  events.push(...nightInYard(farm));
  events.push(...nightInWorkshops(farm));
  events.push(...payWages(farm));
  const lost = spoil(farm);
  if (lost) events.push({ t: 'news', text: `${lost} spoiled`, tone: 'bad' });
  if (farm.goals.clinic?.done) farm.compost += 2;
  const options = producible(farm).filter(g => g !== 'clover');
  const craving = options.length
    ? options[Math.floor(nextRandom(farm) * options.length)]
    : null;
  const hadCraze = farm.hot !== null;
  driftMarket(farm, craving);
  if (!hadCraze && farm.hot) {
    const name = GOODS[farm.hot.good].name;
    events.push({ t: 'news', text: `Town wants ${name}!`, tone: 'good' });
  }

  farm.day += 1;
  farm.sky.shift();
  farm.sky.push(rollSky(farm, farm.day + 3, farm.sky[2]?.w));
  farm.energy = maxEnergy(farm);
  farm.water += wellYield(farm);

  if (farm.day % SEASON_DAYS === 0) {
    reportSeason(farm);
    events.push({ t: 'season' }, ...turnSeason(farm));
    if (farm.mode === 'campaign' && farm.day >= CAMPAIGN_DAYS) {
      const goals = goalsDone(farm);
      addPoints(farm, goals * 200);
      farm.over = { won: goals >= 6, goals };
      events.push({ t: 'over' });
    }
  }

  events.push(...morningWeather(farm));
  farm.water = clamp(Math.round(farm.water), 0, tankSize(farm));
  events.push(...expireOrders(farm));
  if (farm.day % 3 === 0 || farm.offers.length === 0) refreshOffers(farm);
  events.push(...morningChores(farm));
  startAutoJobs(farm);
  events.push(...settleGoals(farm));
  events.push(...rescue(farm), ...checkChallenge(farm));
  return { ok: true, events };
}
