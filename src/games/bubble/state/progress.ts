// Which tanks are open and how well each was cleared.

import { LEVELS } from '../content/levels';

export interface BubbleSave {
  v: 1;
  /** Highest tank that may be chosen, 0-based; LEVELS.length is Open Water. */
  unlocked: number;
  stars: number[];
  best: number;
}

const whole = (value: unknown, max: number): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(max, Math.floor(value)))
    : 0;

export function parseSave(raw: unknown): BubbleSave {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<
    string,
    unknown
  >;
  const stars = Array.isArray(r.stars) ? r.stars : [];
  return {
    v: 1,
    unlocked: whole(r.unlocked, LEVELS.length),
    stars: LEVELS.map((_, i) => whole(stars[i], 3)),
    best: whole(r.best, 1e9),
  };
}

export function withClear(
  save: BubbleSave,
  level: number,
  stars: number
): BubbleSave {
  const next = save.stars.slice();
  if (level < next.length) next[level] = Math.max(next[level], stars);
  return {
    ...save,
    unlocked: Math.max(save.unlocked, Math.min(LEVELS.length, level + 1)),
    stars: next,
  };
}
