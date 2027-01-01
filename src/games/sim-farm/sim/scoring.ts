// Farm score. It grows only from things that really happen once: selling what
// the farm made, filling orders, finishing projects. Sleeping earns nothing.

import type { Farm } from './types';

/**
 * Points for a season's takings: triple while the farm is small, then one for
 * one, then half as much again for a great season, so better farming shows.
 * Runs are capped by time played, not here.
 */
export function revenuePoints(revenue: number): number {
  const r = Math.max(0, revenue);
  if (r <= 400) return r * 3;
  return 800 + r + Math.max(0, r - GREAT_SEASON) * 0.5;
}

const GREAT_SEASON = 4000;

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
