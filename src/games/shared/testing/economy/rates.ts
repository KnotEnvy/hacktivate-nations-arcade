// Coins per run and per minute for the recorded runs in samples.json, under
// today's payout settings and under the old one-rule-for-all.

import { NO_PERKS, runCoins } from '@/lib/payout';
import { ECONOMY } from '@/lib/constants';
import { LEVELS, type Level, type Sample } from './record';
import samples from './samples.json';

/** Coins a minute an average player should earn, by tier. */
export const TARGETS = [200, 250, 320, 400, 500];

export const RECORDED = samples as Record<string, Record<Level, Sample[]>>;

export interface Rate {
  seconds: number;
  perRun: number;
  perMinute: number;
}

const rate = (runs: Sample[], coins: (run: Sample) => number): Rate => {
  const seconds = runs.reduce((sum, run) => sum + run.seconds, 0);
  const total = runs.reduce((sum, run) => sum + coins(run), 0);
  return {
    seconds: seconds / runs.length,
    perRun: total / runs.length,
    // Over all the time played, not the mean of each run's own rate.
    perMinute: (total * 60) / seconds,
  };
};

export const paidNow = (gameId: string, run: Sample): number =>
  runCoins(
    { gameId, score: run.score, pickups: run.pickups, timePlayedMs: run.seconds * 1000 },
    NO_PERKS
  );

/** floor(score / 100) + 10 a pickup, as the server capped it. */
export const paidBefore = (run: Sample): number =>
  Math.min(
    ECONOMY.MAX_COINS_PER_RUN,
    Math.floor(run.score / ECONOMY.SCORE_TO_COINS_RATIO) + run.pickups * ECONOMY.PICKUP_COIN_VALUE
  );

const perLevel = (make: (level: Level) => Rate): Record<Level, Rate> =>
  Object.fromEntries(LEVELS.map(level => [level, make(level)])) as Record<Level, Rate>;

export const ratesFor = (gameId: string) => ({
  before: perLevel(level => rate(RECORDED[gameId][level], paidBefore)),
  after: perLevel(level => rate(RECORDED[gameId][level], run => paidNow(gameId, run))),
});
