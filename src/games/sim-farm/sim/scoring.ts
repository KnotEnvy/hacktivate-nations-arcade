// Farm score. It grows only from things that really happen once: selling what
// the farm made, filling orders, finishing projects. Sleeping earns nothing.

import type { Farm } from './types';

/**
 * Points for a season's takings: generous to a small farm, flattening for a
 * big one so late-game fortunes do not swamp the arcade's coins.
 */
export function revenuePoints(revenue: number): number {
  const r = Math.max(0, revenue);
  return r <= 400 ? r * 3 : 1200 + 100 * (Math.sqrt(r) - 20);
}

export function addPoints(farm: Farm, points: number): void {
  const whole = Math.max(0, Math.round(points));
  farm.score += whole;
  farm.ledger.points += whole;
}

/** Record money earned from the farm's own produce. */
export function addIncome(farm: Farm, money: number): void {
  const before = revenuePoints(farm.ledger.income);
  farm.ledger.income += money;
  farm.money += money;
  addPoints(farm, revenuePoints(farm.ledger.income) - before);
}
