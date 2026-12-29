// The first morning of a campaign, endless valley or challenge farm.

import {
  FIELD_COLS,
  FIELD_ROWS,
  UPGRADE_IDS,
  type UpgradeId,
} from '../content/farm';
import { GOODS, GOOD_IDS } from '../content/goods';
import { CHALLENGES, type ChallengeId, type ModeId } from '../content/modes';
import { emptyLedger } from './day';
import { maxEnergy, nextRandom, tankSize } from './rules';
import { refreshOffers } from './town';
import { SEASON_DAYS, type Farm, type Sky, type Tile } from './types';
import { rollSky } from './weather';

const emptyUpgrades = (): Record<UpgradeId, number> =>
  Object.fromEntries(UPGRADE_IDS.map(id => [id, 0])) as Record<
    UpgradeId,
    number
  >;

export function newTile(n: number, p: number, k: number): Tile {
  return {
    tilled: false,
    crop: null,
    age: 0,
    water: 0,
    dry: 0,
    over: 0,
    soil: { n, p, k },
    last: null,
    repeat: 0,
    boost: false,
    pest: false,
    dead: false,
    covered: false,
    harm: 0,
  };
}

export function newFarm(
  mode: ModeId,
  seed: number,
  challenge: ChallengeId | null = null
): Farm {
  const rules = mode === 'challenge' && challenge ? CHALLENGES[challenge] : null;
  const start = rules ? rules.startSeason * SEASON_DAYS : 0;
  const base = rules?.soil ?? 62;
  const farm: Farm = {
    mode,
    challenge: rules ? rules.id : null,
    rng: seed >>> 0,
    day: start,
    start,
    money: rules?.money ?? 130,
    energy: 0,
    water: 0,
    land: rules?.land ?? 0,
    tiles: [],
    upgrades: { ...emptyUpgrades(), ...rules?.upgrades },
    animals: { chicken: 0, cow: 0, sheep: 0, hive: 0, ...rules?.animals },
    tended: { chicken: false, cow: false, sheep: false, hive: false },
    hunger: 0,
    woolDays: 0,
    honeyDays: 0,
    stock: {},
    feed: rules?.animals ? 12 : 0,
    compost: 0,
    fert: { n: 0, p: 0, k: 0 },
    jobs: [],
    auto: [],
    helpers: rules?.helpers ? [...rules.helpers] : [],
    drift: {},
    glut: {},
    history: {},
    hot: null,
    sky: [],
    offers: [],
    orders: [],
    nextId: 1,
    goals: {},
    rep: 0,
    streak: 0,
    ledger: emptyLedger(),
    yearGoals: 0,
    totals: {
      harvests: 0,
      sales: 0,
      orders: 0,
      made: 0,
      goals: 0,
      rotated: 0,
      bestSeason: 0,
      seasons: 0,
    },
    score: 0,
    report: null,
    over: null,
    lentSeason: -1,
  };
  for (let i = 0; i < FIELD_COLS * FIELD_ROWS; i++) {
    const near = (bias: number) =>
      Math.round(base + bias + (nextRandom(farm) - 0.5) * 12);
    farm.tiles.push(newTile(near(0), near(0), near(0)));
  }
  let previous: Sky['w'] | undefined;
  for (let d = 0; d < 4; d++) {
    const sky = rollSky(farm, start + d, previous);
    // Nothing nasty on a farm's first morning.
    if (d === 0 && (sky.w === 'storm' || sky.w === 'frost')) sky.w = 'cloud';
    farm.sky.push(sky);
    previous = sky.w;
  }
  for (const good of GOOD_IDS) {
    farm.history[good] = [GOODS[good].price];
  }
  farm.energy = maxEnergy(farm);
  farm.water = tankSize(farm);
  refreshOffers(farm);
  return farm;
}
