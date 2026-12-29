// Questions about a farm that several parts of the rules (and the screens) ask.

import { CROPS, inSeason, type CropId } from '../content/crops';
import {
  FIELD_COLS,
  FIELD_ROWS,
  PARCELS,
  UPGRADES,
  type UpgradeId,
} from '../content/farm';
import { CHALLENGES, type ChallengeRules } from '../content/modes';
import { SEASON_DAYS, YEAR_DAYS, type Farm, type Tile } from './types';

export const seasonOf = (day: number): number =>
  Math.floor(day / SEASON_DAYS) % 4;
export const dayOfSeason = (day: number): number => (day % SEASON_DAYS) + 1;
export const yearOf = (day: number): number =>
  Math.floor(day / YEAR_DAYS) + 1;

export function nextRandom(farm: { rng: number }): number {
  farm.rng = (farm.rng + 0x6d2b79f5) >>> 0;
  const a = farm.rng;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const clamp = (v: number, lo: number, hi: number): number =>
  v < lo ? lo : v > hi ? hi : v;

const NO_RULES: ChallengeRules = {};

export const rulesOf = (farm: Farm): ChallengeRules =>
  farm.challenge ? CHALLENGES[farm.challenge].rules : NO_RULES;

export const tileCol = (i: number): number => i % FIELD_COLS;
export const tileRow = (i: number): number => Math.floor(i / FIELD_COLS);

/** The field is centred on the middle columns as it grows. */
export function ownedRect(land: number): {
  col: number;
  row: number;
  cols: number;
  rows: number;
} {
  const parcel = PARCELS[clamp(land, 0, PARCELS.length - 1)];
  return {
    col: Math.floor((FIELD_COLS - parcel.cols) / 2),
    row: 0,
    cols: parcel.cols,
    rows: parcel.rows,
  };
}

export function owns(farm: Farm, i: number): boolean {
  if (i < 0 || i >= FIELD_COLS * FIELD_ROWS) return false;
  const r = ownedRect(farm.land);
  const col = tileCol(i);
  const row = tileRow(i);
  return (
    col >= r.col && col < r.col + r.cols && row >= r.row && row < r.row + r.rows
  );
}

export function ownedTiles(farm: Farm): number[] {
  const out: number[] = [];
  for (let i = 0; i < farm.tiles.length; i++) if (owns(farm, i)) out.push(i);
  return out;
}

export const underGlass = (farm: Farm, i: number): boolean =>
  farm.upgrades.glass > 0 && tileRow(i) === 0;

export const canSow = (farm: Farm, i: number, crop: CropId): boolean =>
  underGlass(farm, i) || inSeason(crop, seasonOf(farm.day));

export const isRipe = (tile: Tile): boolean =>
  tile.crop !== null && !tile.dead && tile.age >= CROPS[tile.crop].days;

/** 0 just sown .. 4 ready. */
export function growthStage(tile: Tile): number {
  if (!tile.crop) return 0;
  const k = tile.age / CROPS[tile.crop].days;
  if (k >= 1) return 4;
  if (k <= 0) return 0;
  return 1 + Math.min(2, Math.floor(k * 3));
}

export const fertilityOf = (tile: Tile): number =>
  (tile.soil.n + tile.soil.p + tile.soil.k) / 3;

export function averageSoil(farm: Farm): number {
  const tiles = ownedTiles(farm);
  let sum = 0;
  for (const i of tiles) sum += fertilityOf(farm.tiles[i]);
  return tiles.length ? sum / tiles.length : 0;
}

/** How well this soil feeds this crop, 0..1. */
export function soilFit(tile: Tile, crop: CropId): number {
  const takes = CROPS[crop].takes;
  let fit = 1;
  for (const key of ['n', 'p', 'k'] as const) {
    if (takes[key] <= 0) continue;
    fit = Math.min(fit, tile.soil[key] / (takes[key] * 1.8 + 14));
  }
  return clamp(fit, 0, 1);
}

/** The multiplier soil, rotation and neighbours give a sowing here. */
export function sowingOutlook(tile: Tile, crop: CropId): number {
  const family = CROPS[crop].family;
  const repeat = tile.last === family ? tile.repeat + 1 : 0;
  const rotation = repeat === 0 ? 1 : repeat === 1 ? 0.7 : 0.5;
  const boost = tile.last === 'legume' && family !== 'legume' ? 1.15 : 1;
  return (0.35 + 0.65 * soilFit(tile, crop)) * rotation * boost;
}

export const maxEnergy = (farm: Farm): number => {
  const base = rulesOf(farm).energy;
  if (base !== undefined) return base;
  return 30 + farm.upgrades.house * 8 + (farm.goals.school?.done ? 4 : 0);
};

export const tankSize = (farm: Farm): number =>
  (rulesOf(farm).tankSize ?? 28) + farm.upgrades.barrel * 30;

export const wellYield = (farm: Farm): number =>
  (rulesOf(farm).wellYield ?? 12) +
  farm.upgrades.well * 10 +
  (farm.goals.windmill?.done ? 10 : 0);

export const waterCost = (farm: Farm): number =>
  farm.upgrades.can > 0 ? 0.5 : 1;

export const coopSize = (farm: Farm): number =>
  farm.upgrades.coop > 0 ? 12 : 6;
export const byreSize = (farm: Farm): number =>
  farm.upgrades.byre > 0 ? 8 : 4;

export const upgradeCost = (farm: Farm, id: UpgradeId): number | null =>
  UPGRADES[id].costs[farm.upgrades[id]] ?? null;

export const landCost = (farm: Farm): number | null =>
  rulesOf(farm).noExpansion ? null : (PARCELS[farm.land + 1]?.cost ?? null);
