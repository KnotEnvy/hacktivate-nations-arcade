// The one door into the rules: every screen, key and bot goes through act().

import {
  FEED_PRICE,
  FERT_PRICE,
  HELPERS,
  PARCELS,
  UPGRADES,
  type HelperId,
  type UpgradeId,
} from '../content/farm';
import { isCrop, type GoodId } from '../content/goods';
import { held, take } from './barn';
import { checkChallenge, sleep } from './day';
import {
  compost,
  clear,
  cover,
  fertilise,
  harvest,
  sow,
  till,
  water,
} from './field';
import { quote, recordSale } from './market';
import { landCost, maxEnergy, rulesOf, upgradeCost } from './rules';
import { addIncome } from './scoring';
import { accept, decline, deliver, give, pay } from './town';
import type { Command, Farm, FarmEvent, Result } from './types';
import { buyAnimal, make, sellAnimal, tend, toggleAuto } from './yard';

const fail = (why: string): Result => ({ ok: false, why, events: [] });
const done = (events: FarmEvent[]): Result => ({ ok: true, events });

export function sell(farm: Farm, good: GoodId, qty: number): Result {
  if (rulesOf(farm).noRawSales && isCrop(good)) return fail('Process it first');
  const count = Math.min(Math.floor(qty), held(farm, good));
  if (count <= 0) return fail('None to sell');
  const money = quote(farm, good, count);
  take(farm, good, count);
  recordSale(farm, good, count);
  addIncome(farm, money);
  farm.totals.sales += money;
  return done([{ t: 'sale', good, qty: count, money }]);
}

function charge(farm: Farm, money: number): boolean {
  if (farm.money < money) return false;
  farm.money -= money;
  farm.ledger.spent += money;
  return true;
}

function buyUpgrade(farm: Farm, id: UpgradeId): Result {
  const cost = upgradeCost(farm, id);
  if (cost === null) return fail('As good as it gets');
  if (!charge(farm, cost)) return fail('Not enough money');
  const before = maxEnergy(farm);
  farm.upgrades[id] += 1;
  farm.energy += maxEnergy(farm) - before;
  return done([
    { t: 'spend', money: cost },
    { t: 'build', id },
    { t: 'news', text: `${UPGRADES[id].name} built`, tone: 'good' },
  ]);
}

function buyLand(farm: Farm): Result {
  const cost = landCost(farm);
  if (cost === null || !PARCELS[farm.land + 1]) return fail('No more land');
  if (!charge(farm, cost)) return fail('Not enough money');
  farm.land += 1;
  return done([
    { t: 'spend', money: cost },
    { t: 'build', id: 'land' },
    { t: 'news', text: 'New land!', tone: 'good' },
  ]);
}

export function helperBlock(farm: Farm, id: HelperId): string | null {
  if (rulesOf(farm).noHelpers) return 'No helpers here';
  if (id === 'tilly' && farm.mode === 'campaign') {
    return farm.goals.bakery?.done ? null : 'Open the bakery first';
  }
  return farm.rep >= HELPERS[id].rep ? null : `Needs ${HELPERS[id].rep} renown`;
}

function hire(farm: Farm, id: HelperId): Result {
  if (farm.helpers.includes(id)) return fail('Already here');
  const block = helperBlock(farm, id);
  if (block) return fail(block);
  if (farm.money < HELPERS[id].wage) return fail('Not enough money');
  farm.helpers.push(id);
  return done([
    { t: 'news', text: `${HELPERS[id].name} joins`, tone: 'good' },
  ]);
}

function run(farm: Farm, cmd: Command): Result {
  switch (cmd.c) {
    case 'till':
      return till(farm, cmd.tile);
    case 'sow':
      return sow(farm, cmd.tile, cmd.crop);
    case 'water':
      return water(farm, cmd.tile);
    case 'harvest':
      return harvest(farm, cmd.tile);
    case 'clear':
      return clear(farm, cmd.tile);
    case 'cover':
      return cover(farm, cmd.tile);
    case 'compost':
      return compost(farm, cmd.tile);
    case 'fert':
      return fertilise(farm, cmd.tile, cmd.which);
    case 'sell':
      return sell(farm, cmd.good, cmd.qty);
    case 'buyFeed':
      return charge(farm, FEED_PRICE * cmd.qty)
        ? ((farm.feed += cmd.qty),
          done([{ t: 'spend', money: FEED_PRICE * cmd.qty }]))
        : fail('Not enough money');
    case 'buyFert':
      if (rulesOf(farm).noFertiliser) return fail('No sacks here');
      return charge(farm, FERT_PRICE * cmd.qty)
        ? ((farm.fert[cmd.which] += cmd.qty),
          done([{ t: 'spend', money: FERT_PRICE * cmd.qty }]))
        : fail('Not enough money');
    case 'buyAnimal':
      return buyAnimal(farm, cmd.animal);
    case 'sellAnimal':
      return sellAnimal(farm, cmd.animal);
    case 'tend':
      return tend(farm, cmd.animal);
    case 'upgrade':
      return buyUpgrade(farm, cmd.id);
    case 'land':
      return buyLand(farm);
    case 'make':
      return make(farm, cmd.recipe);
    case 'auto':
      return toggleAuto(farm, cmd.recipe);
    case 'hire':
      return hire(farm, cmd.helper);
    case 'fire':
      farm.helpers = farm.helpers.filter(h => h !== cmd.helper);
      return done([]);
    case 'accept':
      return accept(farm, cmd.id);
    case 'decline':
      return decline(farm, cmd.id);
    case 'deliver':
      return deliver(farm, cmd.id);
    case 'give':
      return give(farm, cmd.goal);
    case 'pay':
      return pay(farm, cmd.goal, cmd.money);
    case 'sleep':
      return sleep(farm);
    case 'closeReport':
      farm.report = null;
      return done([]);
  }
}

export function act(farm: Farm, cmd: Command): Result {
  if (farm.over && cmd.c !== 'closeReport') return fail('The farm is done');
  const result = run(farm, cmd);
  if (result.ok && cmd.c !== 'sleep') {
    result.events.push(...checkChallenge(farm));
  }
  return result;
}
