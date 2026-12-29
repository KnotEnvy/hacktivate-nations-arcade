// Weather by season, and a forecast that is only sometimes right.

import { dayOfSeason, nextRandom, rulesOf, seasonOf } from './rules';
import type { Farm, Sky, Weather } from './types';

type Odds = ReadonlyArray<readonly [Weather, number]>;

const ODDS: readonly Odds[] = [
  [
    ['sun', 0.42],
    ['cloud', 0.27],
    ['rain', 0.25],
    ['storm', 0.04],
    ['frost', 0.02],
  ],
  [
    ['sun', 0.45],
    ['cloud', 0.15],
    ['rain', 0.14],
    ['storm', 0.08],
    ['heat', 0.18],
  ],
  [
    ['sun', 0.34],
    ['cloud', 0.3],
    ['rain', 0.27],
    ['storm', 0.06],
    ['frost', 0.02],
  ],
  [
    ['sun', 0.24],
    ['cloud', 0.34],
    ['snow', 0.3],
    ['frost', 0.12],
  ],
];

/** Chance the forecast is right, by how many days ahead it looks. */
export const FORECAST_ODDS = [1, 0.85, 0.68, 0.52] as const;

function pick(farm: Farm, odds: Odds): Weather {
  let total = 0;
  for (const [, weight] of odds) total += weight;
  let roll = nextRandom(farm) * total;
  for (const [weather, weight] of odds) {
    roll -= weight;
    if (roll <= 0) return weather;
  }
  return odds[0][0];
}

export function rollSky(farm: Farm, day: number, previous?: Weather): Sky {
  const season = seasonOf(day);
  const n = dayOfSeason(day);
  let odds = ODDS[season];
  // Cold snaps come at the edges of the growing year.
  if ((season === 0 && n <= 4) || (season === 2 && n >= 9)) {
    odds = [...odds, ['frost', 0.13]];
  }
  let w = pick(farm, odds);
  if (previous && nextRandom(farm) < 0.25) {
    if (odds.some(([x]) => x === previous)) w = previous;
  }
  // The first days of a new campaign are kind.
  if (farm.mode === 'campaign' && day < 6) {
    w = (['sun', 'sun', 'cloud', 'sun', 'rain', 'cloud'] as const)[day];
  }
  // Where it never rains, a wrong forecast must not promise rain either.
  const local = (sky: Weather): Weather => {
    if (!rulesOf(farm).noRain) return sky;
    if (sky === 'rain') return 'sun';
    return sky === 'storm' ? 'heat' : sky;
  };
  w = local(w);
  let alt = local(pick(farm, odds));
  for (let i = 0; i < 4 && alt === w; i++) alt = local(pick(farm, odds));
  return { w, u: nextRandom(farm), alt };
}

/** What the almanac shows for `ahead` days from now (0 = today). */
export function forecast(farm: Farm, ahead: number): Weather {
  const sky = farm.sky[ahead] ?? farm.sky[0];
  return sky.u < FORECAST_ODDS[Math.min(3, ahead)] ? sky.w : sky.alt;
}
