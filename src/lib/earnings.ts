// Earnings that wait in a save. A save can be copied, so a plain total could be
// paid once per copy. Each visit to a game therefore counts its earnings under
// an id of its own, and the server remembers which part of each it has paid.

/** One visit's unpaid score and pickups: from what is settled up to what was earned. */
export type Earning = [
  id: string,
  scoreFrom: number,
  scoreTo: number,
  pickupsFrom: number,
  pickupsTo: number,
];

/** Paid stretches of one visit's earnings, in order and apart. */
export type Ranges = Array<[from: number, to: number]>;

export interface PaidEarning {
  claim_id: string;
  score_paid: Ranges;
  pickups_paid: Ranges;
}

export const MAX_EARNINGS = 100;
const MAX_AMOUNT = 1e9;

const isAmount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= MAX_AMOUNT;

const isEarning = (value: unknown): value is Earning => {
  if (!Array.isArray(value) || value.length !== 5) return false;
  const [id, ...amounts] = value as unknown[];
  if (typeof id !== 'string' || !/^[\w-]{1,64}$/.test(id) || !amounts.every(isAmount)) return false;
  return amounts[0] <= amounts[1] && amounts[2] <= amounts[3];
};

export const isEarningList = (value: unknown): value is Earning[] =>
  Array.isArray(value) && value.length <= MAX_EARNINGS && value.every(isEarning);

export const toRanges = (value: unknown): Ranges =>
  Array.isArray(value)
    ? value.filter(
        (range): range is [number, number] =>
          Array.isArray(range) && range.length === 2 && range.every(isAmount) && range[0] < range[1]
      )
    : [];

/** Pay what is new in `from`..`to`, lowest first, up to `most`. */
const payRange = (paid: Ranges, from: number, to: number, most: number) => {
  const added: Ranges = [];
  let left = most;
  let at = from;
  for (const [start, end] of [...paid, [to, to] as [number, number]]) {
    const stop = Math.min(start, to, at + left);
    if (stop > at) {
      added.push([at, stop]);
      left -= stop - at;
    }
    at = Math.max(at, end);
    if (at >= to || left <= 0) break;
  }
  const ranges: Ranges = [];
  for (const [start, end] of [...paid, ...added].sort((a, b) => a[0] - b[0])) {
    const last = ranges[ranges.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else ranges.push([start, end]);
  }
  return { ranges, amount: most - left };
};

/**
 * What a run may still be paid of the earnings it brings, never more than the
 * run itself reported, and what is then paid of each. A run can arrive before an
 * earlier one that is still queued, so stretches are kept, not just a high mark.
 */
export const payEarnings = (
  run: { score: number; pickups: number },
  earnings: Earning[],
  alreadyPaid: PaidEarning[]
): { score: number; pickups: number; paid: PaidEarning[] } => {
  const ledger = new Map(alreadyPaid.map(row => [row.claim_id, row]));
  const changed = new Set<string>();
  let score = 0;
  let pickups = 0;
  for (const [id, scoreFrom, scoreTo, pickupsFrom, pickupsTo] of earnings) {
    const row = ledger.get(id);
    const forScore = payRange(row?.score_paid ?? [], scoreFrom, scoreTo, run.score - score);
    const forPickups = payRange(
      row?.pickups_paid ?? [],
      pickupsFrom,
      pickupsTo,
      run.pickups - pickups
    );
    if (forScore.amount + forPickups.amount === 0) continue;
    score += forScore.amount;
    pickups += forPickups.amount;
    ledger.set(id, {
      claim_id: id,
      score_paid: forScore.ranges,
      pickups_paid: forPickups.ranges,
    });
    changed.add(id);
  }
  return { score, pickups, paid: [...changed].map(id => ledger.get(id)!) };
};
