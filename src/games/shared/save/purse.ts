// What a save still owes its player, visit by visit (see lib/earnings.ts). For a
// game whose earnings wait in the save until a run is finished.

import { isEarningList, MAX_EARNINGS, type Earning } from '@/lib/earnings';

/**
 * A name for the earnings of one visit. Take a new one each time the save is
 * read and each time it is paid: two copies of a save must never go on counting
 * under the same name. Not from Math.random, which seeded games replace.
 */
export const newVisit = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), byte =>
    byte.toString(16).padStart(2, '0')
  ).join('');

/** Saves from before visits were named have only a total. It is paid once. */
export const readOwed = (raw: unknown, score: number, pickups = 0): Earning[] => {
  if (isEarningList(raw)) return copyOwed(raw);
  return score > 0 || pickups > 0 ? [['legacy', 0, score, 0, pickups]] : [];
};

export const copyOwed = (owed: Earning[]): Earning[] => owed.map(entry => [...entry]);

export const owedTotals = (owed: Earning[]) => ({
  score: owed.reduce((sum, [, from, to]) => sum + to - from, 0),
  pickups: owed.reduce((sum, [, , , from, to]) => sum + to - from, 0),
});

export const earn = (owed: Earning[], visit: string, score: number, pickups = 0): void => {
  if (score <= 0 && pickups <= 0) return;
  let entry = owed[owed.length - 1];
  // After very many visits without a finished run, the last entry takes the rest.
  if (entry?.[0] !== visit && owed.length < MAX_EARNINGS) {
    entry = [visit, 0, 0, 0, 0];
    owed.push(entry);
  }
  entry[2] += score;
  entry[4] += pickups;
};

/** Take a paid score off, oldest first, as the server does. */
export const settleOwed = (owed: Earning[], score: number): Earning[] => {
  let left = score;
  return owed.flatMap(([id, from, to, pickupsFrom, pickupsTo]): Earning[] => {
    const start = Math.min(to, from + left);
    left -= start - from;
    return start < to || pickupsFrom < pickupsTo ? [[id, start, to, pickupsFrom, pickupsTo]] : [];
  });
};
