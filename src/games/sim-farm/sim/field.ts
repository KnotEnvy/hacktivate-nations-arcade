// One tile at a time: digging, sowing, watering, picking, and what a night does.

import { CROPS, type CropId } from '../content/crops';
import {
  COMPOST_ADD,
  FERT_ADD,
  FIELD_COLS,
  FIELD_ROWS,
  MAX_HIVES,
} from '../content/farm';
import { store } from './barn';
import { addPoints } from './scoring';
import {
  canSow,
  clamp,
  isRipe,
  nextRandom,
  ownedTiles,
  owns,
  seasonOf,
  soilFit,
  tileCol,
  tileRow,
  underGlass,
  waterCost,
} from './rules';
import { PEST_NEWS, type Farm, type FarmEvent, type Result, type Tile, type Weather } from './types';

const fail = (why: string): Result => ({ ok: false, why, events: [] });
const done = (events: FarmEvent[]): Result => ({ ok: true, events });

function spend(farm: Farm, energy: number): boolean {
  if (farm.energy < energy) return false;
  farm.energy -= energy;
  return true;
}

export function till(farm: Farm, i: number): Result {
  const tile = farm.tiles[i];
  if (!owns(farm, i)) return fail('Not your land');
  if (tile.tilled) return fail('Already dug');
  if (!spend(farm, 1)) return fail('Out of energy');
  tile.tilled = true;
  return done([{ t: 'till', tile: i }]);
}

export function sow(farm: Farm, i: number, id: CropId): Result {
  const tile = farm.tiles[i];
  const crop = CROPS[id];
  if (!owns(farm, i)) return fail('Not your land');
  if (!tile.tilled) return fail('Dig first');
  if (tile.crop) return fail('Already planted');
  if (!canSow(farm, i, id)) return fail('Wrong season');
  if (farm.money < crop.seed) return fail('Not enough money');
  if (!spend(farm, 1)) return fail('Out of energy');
  farm.money -= crop.seed;
  farm.ledger.spent += crop.seed;
  tile.crop = id;
  tile.age = 0;
  tile.dry = 0;
  tile.over = 0;
  tile.harm = 0;
  tile.dead = false;
  tile.pest = false;
  tile.boost = tile.last === 'legume' && crop.family !== 'legume';
  tile.repeat = tile.last === crop.family ? tile.repeat + 1 : 0;
  return done([{ t: 'sow', tile: i }]);
}

export function soak(tile: Tile, level = 5): void {
  tile.water = Math.max(tile.water, level);
  tile.dry = 0;
}

export function water(farm: Farm, i: number): Result {
  const tile = farm.tiles[i];
  if (!owns(farm, i)) return fail('Not your land');
  if (!tile.tilled || tile.dead) return fail('Nothing to water');
  if (tile.water >= 5) return fail('Already wet');
  if (farm.water < 1) return fail('The tank is dry');
  if (!spend(farm, waterCost(farm))) return fail('Out of energy');
  farm.water -= 1;
  soak(tile);
  return done([{ t: 'water', tile: i }]);
}

/** Units a ripe tile gives, before the luck of rounding. */
export function harvestSize(farm: Farm, tile: Tile): number {
  if (!tile.crop) return 0;
  const crop = CROPS[tile.crop];
  const rich =
    tile.soil.n >= 65 && tile.soil.p >= 65 && tile.soil.k >= 65 ? 0.15 : 0;
  const fertility = 0.35 + 0.65 * soilFit(tile, crop.id) + rich;
  const rotation = tile.repeat === 0 ? 1 : tile.repeat === 1 ? 0.7 : 0.5;
  const boost = tile.boost ? 1.15 : 1;
  const bees =
    crop.family === 'fruit' ||
    crop.family === 'legume' ||
    crop.family === 'flower'
      ? 1 + 0.07 * Math.min(farm.animals.hive, MAX_HIVES - 1)
      : 1;
  const tired = tile.over > 4 ? Math.max(0.2, 1 - 0.2 * (tile.over - 4)) : 1;
  return (
    crop.units *
    fertility *
    rotation *
    boost *
    bees *
    tired *
    (1 - clamp(tile.harm, 0, 1))
  );
}

function leaveGround(tile: Tile): void {
  if (tile.crop) tile.last = CROPS[tile.crop].family;
  tile.crop = null;
  tile.age = 0;
  tile.dry = 0;
  tile.over = 0;
  tile.harm = 0;
  tile.pest = false;
  tile.dead = false;
  tile.covered = false;
}

export function harvest(farm: Farm, i: number): Result {
  const tile = farm.tiles[i];
  if (!owns(farm, i)) return fail('Not your land');
  if (!isRipe(tile) || !tile.crop) return fail('Not ripe yet');
  if (!spend(farm, 1)) return fail('Out of energy');
  const crop = CROPS[tile.crop];
  const exact = harvestSize(farm, tile);
  const qty = Math.max(1, Math.floor(exact + nextRandom(farm)));
  store(farm, crop.id, qty);
  for (const key of ['n', 'p', 'k'] as const) {
    tile.soil[key] = clamp(tile.soil[key] - crop.takes[key], 0, 100);
  }
  tile.soil.n = clamp(tile.soil.n + crop.gives, 0, 100);
  farm.ledger.harvests += 1;
  farm.totals.harvests += 1;
  // A full basket counts for a little, even before it is sold.
  addPoints(farm, qty);
  if (tile.repeat === 0 && tile.last !== null) farm.totals.rotated += 1;
  if (crop.regrow) {
    tile.age = crop.days - crop.regrow;
    tile.over = 0;
  } else {
    leaveGround(tile);
  }
  return done([{ t: 'harvest', tile: i, good: crop.id, qty }]);
}

/** Shoo pests, pull dead stalks, or dig a crop back into the ground. */
export function clear(farm: Farm, i: number): Result {
  const tile = farm.tiles[i];
  if (!owns(farm, i)) return fail('Not your land');
  if (!tile.crop) return fail('Nothing there');
  if (!spend(farm, 1)) return fail('Out of energy');
  if (tile.pest && !tile.dead) {
    tile.pest = false;
    return done([{ t: 'pest', tile: i }]);
  }
  // Young clover dug in feeds the soil.
  if (tile.crop === 'clover' && !tile.dead && tile.age >= 2) {
    tile.soil.n = clamp(tile.soil.n + 22, 0, 100);
    tile.soil.p = clamp(tile.soil.p + 10, 0, 100);
    tile.soil.k = clamp(tile.soil.k + 10, 0, 100);
  }
  leaveGround(tile);
  return done([{ t: 'clear', tile: i }]);
}

export function compost(farm: Farm, i: number): Result {
  const tile = farm.tiles[i];
  if (!owns(farm, i)) return fail('Not your land');
  if (farm.compost < 1) return fail('No compost');
  if (tile.soil.n >= 95 && tile.soil.p >= 95 && tile.soil.k >= 95) {
    return fail('Already rich');
  }
  if (!spend(farm, 1)) return fail('Out of energy');
  farm.compost -= 1;
  for (const key of ['n', 'p', 'k'] as const) {
    tile.soil[key] = clamp(tile.soil[key] + COMPOST_ADD, 0, 100);
  }
  return done([{ t: 'soil', tile: i }]);
}

export function fertilise(
  farm: Farm,
  i: number,
  which: 'n' | 'p' | 'k'
): Result {
  const tile = farm.tiles[i];
  if (!owns(farm, i)) return fail('Not your land');
  if (farm.fert[which] < 1) return fail('No sacks left');
  if (tile.soil[which] >= 95) return fail('Already rich');
  if (!spend(farm, 1)) return fail('Out of energy');
  farm.fert[which] -= 1;
  tile.soil[which] = clamp(tile.soil[which] + FERT_ADD, 0, 100);
  return done([{ t: 'soil', tile: i }]);
}

export function cover(farm: Farm, i: number): Result {
  const tile = farm.tiles[i];
  if (!owns(farm, i)) return fail('Not your land');
  if (farm.upgrades.cloth < 1) return fail('No frost cloth');
  if (!tile.crop || tile.covered) return fail('Nothing to cover');
  if (!spend(farm, 0.5)) return fail('Out of energy');
  tile.covered = true;
  return done([{ t: 'cover', tile: i }]);
}

const THIRST_LIMIT = { thirsty: 2, normal: 3, hardy: 4 } as const;
const EVAPORATION: Record<Weather, number> = {
  sun: 2,
  cloud: 1,
  rain: 0,
  storm: 0,
  heat: 3,
  frost: 1,
  snow: 0,
};

function neighbours(i: number): number[] {
  const out: number[] = [];
  const col = tileCol(i);
  const row = tileRow(i);
  if (col > 0) out.push(i - 1);
  if (col < FIELD_COLS - 1) out.push(i + 1);
  if (row > 0) out.push(i - FIELD_COLS);
  if (row < FIELD_ROWS - 1) out.push(i + FIELD_COLS);
  return out;
}

/** Monoculture draws pests; flowers and clover keep them away. */
export function pestRisk(farm: Farm, i: number): number {
  const tile = farm.tiles[i];
  if (!tile.crop) return 0;
  const season = seasonOf(farm.day);
  if (season === 3) return 0;
  let same = 0;
  let friends = 0;
  for (const j of neighbours(i)) {
    const other = farm.tiles[j].crop;
    if (other === tile.crop) same++;
    if (other && (CROPS[other].family === 'flower' || other === 'clover')) {
      friends++;
    }
  }
  let p = (season === 1 ? 0.022 : 0.012) + 0.017 * same - 0.02 * friends;
  if (farm.animals.chicken > 0) p *= 0.7;
  return clamp(p, 0, 0.16);
}

/** The day's weather has had its way: grow, wilt, freeze, rot. */
export function nightOnField(farm: Farm, weather: Weather): FarmEvent[] {
  const events: FarmEvent[] = [];
  const season = seasonOf(farm.day);
  let frozen = 0;
  let parched = 0;
  let pests = 0;
  for (const i of ownedTiles(farm)) {
    const tile = farm.tiles[i];
    const glass = underGlass(farm, i);
    // Rain, worms and weathering slowly give back what crops take.
    for (const key of ['n', 'p', 'k'] as const) {
      if (tile.soil[key] < 46) tile.soil[key] += tile.soil[key] < 32 ? 2 : 1;
    }
    if (!tile.crop) {
      const gain = season === 3 ? 1 : tile.tilled ? 2 : 3;
      const ceiling = tile.tilled ? 55 : 62;
      for (const key of ['n', 'p', 'k'] as const) {
        if (tile.soil[key] < ceiling) {
          tile.soil[key] = Math.min(ceiling, tile.soil[key] + gain);
        }
      }
    } else if (!tile.dead) {
      const crop = CROPS[tile.crop];
      if (weather === 'frost' && crop.frostTender && !glass && !tile.covered) {
        tile.dead = true;
        frozen++;
        events.push({ t: 'die', tile: i });
      } else if (tile.age >= crop.days) {
        tile.over += 1;
        if (tile.over >= 10) {
          tile.dead = true;
          events.push({ t: 'die', tile: i });
        }
      } else if (tile.water > 0 || glass) {
        const before = tile.age;
        tile.age += season === 3 && !glass ? 0.5 : 1;
        tile.dry = 0;
        if (tile.age >= crop.days) events.push({ t: 'ripe', tile: i });
        else if (before < 1 && tile.age >= 1) {
          events.push({ t: 'sprout', tile: i });
        }
      } else {
        tile.dry += 1;
        if (tile.dry >= THIRST_LIMIT[crop.thirst]) {
          tile.dead = true;
          parched++;
          events.push({ t: 'die', tile: i });
        }
      }
      if (weather === 'storm' && crop.tall && !glass && !tile.dead) {
        tile.harm = clamp(tile.harm + 0.2, 0, 0.6);
      }
      if (tile.pest) tile.harm = clamp(tile.harm + 0.12, 0, 0.7);
      else if (!glass && nextRandom(farm) < pestRisk(farm, i)) {
        tile.pest = true;
        pests++;
      }
    }
    tile.covered = false;
    const thirst = tile.crop ? CROPS[tile.crop].thirst : 'normal';
    let loss = EVAPORATION[weather];
    if (loss > 0 && thirst === 'thirsty') loss += 1;
    if (loss > 0 && thirst === 'hardy') loss -= 1;
    tile.water = Math.max(0, tile.water - loss);
  }
  if (frozen) {
    events.push({ t: 'news', text: `Frost took ${frozen}`, tone: 'bad' });
  }
  if (parched) {
    events.push({ t: 'news', text: `${parched} dried out`, tone: 'bad' });
  }
  if (pests) events.push({ t: 'news', text: PEST_NEWS, tone: 'bad' });
  // Crows go for unguarded grain.
  if (farm.upgrades.scarecrow < 1 && season !== 3 && nextRandom(farm) < 0.07) {
    const target = ownedTiles(farm).find(i => {
      const t = farm.tiles[i];
      return (
        t.crop !== null &&
        !t.dead &&
        !underGlass(farm, i) &&
        (CROPS[t.crop].family === 'grain' || t.crop === 'sunflower') &&
        t.age >= CROPS[t.crop].days - 1
      );
    });
    if (target !== undefined) {
      farm.tiles[target].harm = clamp(farm.tiles[target].harm + 0.3, 0, 0.7);
      events.push({ t: 'news', text: 'Crows in the grain', tone: 'bad' });
    }
  }
  return events;
}

/** A season turns: whatever cannot live in the new one withers. */
export function turnSeason(farm: Farm): FarmEvent[] {
  const events: FarmEvent[] = [];
  let lost = 0;
  for (const i of ownedTiles(farm)) {
    const tile = farm.tiles[i];
    if (tile.crop && !tile.dead && !canSow(farm, i, tile.crop)) {
      tile.dead = true;
      lost++;
      events.push({ t: 'die', tile: i });
    }
  }
  if (lost) {
    events.push({ t: 'news', text: `${lost} withered`, tone: 'bad' });
  }
  return events;
}
