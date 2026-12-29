// The one place a run becomes coins. The server, the live counter, the results
// screen and every in-game "+N coins" come through here, so what a player is
// shown is what they are paid.

import { getGameDefinition } from '@/games/definitions';
import type { PayoutRules } from '@/games/shared/definition';
import { ECONOMY } from '@/lib/constants';
import type { RewardModifiers } from '@/services/CurrencyService';

export const DEFAULT_PAYOUT: PayoutRules = {
  scorePerCoin: ECONOMY.SCORE_TO_COINS_RATIO,
  coinsPerPickup: ECONOMY.PICKUP_COIN_VALUE,
};

export const NO_PERKS: RewardModifiers = {
  coinMultiplier: 1,
  minCoinsPerGame: 0,
  bonusCoinsPerScore: 0,
};

export interface RunFacts {
  gameId: string;
  score: number;
  pickups: number;
  timePlayedMs: number;
}

export const payoutRules = (gameId: string): PayoutRules =>
  getGameDefinition(gameId)?.payout ?? DEFAULT_PAYOUT;

const whole = (value: number): number =>
  Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;

// Rates such as 0.2 are not exact in binary; without this 3 / 0.1 pays 29.
const floor = (value: number): number => Math.floor(value + 1e-9);

export function runCoins(
  run: RunFacts,
  modifiers: RewardModifiers,
  dailyMultiplier = 1,
  rules: PayoutRules = payoutRules(run.gameId)
): number {
  const score = whole(run.score);
  const pickups = whole(run.pickups);
  const timeMs = Math.min(whole(run.timePlayedMs), ECONOMY.MAX_RUN_TIME_MS);

  const fromScore = floor(score / rules.scorePerCoin);
  let base = fromScore + floor(pickups * rules.coinsPerPickup);
  if (rules.maxCoinsPerMinute !== undefined) {
    // The ceiling ramps up over a run's first seconds. A flat rate would pay a
    // three-second run in full, and restarting over and over would pay.
    const ramp = Math.min(1, timeMs / ECONOMY.FULL_CEILING_AFTER_MS);
    base = Math.min(base, floor((rules.maxCoinsPerMinute * timeMs * ramp) / 60_000));
  }

  let total = floor(base * dailyMultiplier * modifiers.coinMultiplier);
  // The High Score Dividend perk: a tenth again of what the score earned.
  total += Math.floor(Math.min(fromScore, base) / 10) * modifiers.bonusCoinsPerScore;

  // A guaranteed minimum only for a run that was played, or restarting pays.
  if (timeMs >= ECONOMY.MIN_RUN_MS_FOR_MINIMUM && (score > 0 || pickups > 0)) {
    total = Math.max(total, modifiers.minCoinsPerGame);
  }

  return Math.min(total, ECONOMY.MAX_COINS_PER_RUN);
}
