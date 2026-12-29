// Steps the long and short game tests share.

import { definition } from '../definition';
import type { Driver } from './driver';

/** A season on Rookie with the young club. */
export function startSeason(d: Driver): void {
  d.click('season');
  d.click('club-comets');
  d.click('diff-rookie');
  d.click('start');
}

/**
 * The finished run is one the server would accept: score and every metric
 * inside the game's scoring limits. Returns the metrics it sent.
 */
export function withinLimits(d: Driver): string[] {
  const limits = definition.scoring!;
  const result = d.game.getScore() as unknown as Record<string, number>;
  const seconds = result.timePlayedMs / 1000;
  expect(result.score).toBeGreaterThan(0);
  expect(result.score).toBeLessThanOrEqual(limits.maxScore);
  expect(result.score).toBeLessThanOrEqual(
    limits.scoreGrace! + limits.maxScorePerSecond * seconds
  );
  const sent: string[] = [];
  for (const [key, max] of Object.entries(limits.metrics!)) {
    expect(result[key]).toBeLessThanOrEqual(max);
    if (result[key] > 0) sent.push(key);
  }
  return sent;
}
