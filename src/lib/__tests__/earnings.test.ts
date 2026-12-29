import { isEarningList, payEarnings, toRanges, type Earning } from '@/lib/earnings';

const paid = (id: string, ranges: Array<[number, number]>) => ({
  claim_id: id,
  score_paid: ranges,
  pickups_paid: [],
});

describe('payEarnings', () => {
  test('pays new earnings in full and remembers them', () => {
    const run = { score: 100, pickups: 3 };
    const first = payEarnings(run, [['a', 0, 100, 0, 3]], []);
    expect(first).toEqual({
      score: 100,
      pickups: 3,
      paid: [{ claim_id: 'a', score_paid: [[0, 100]], pickups_paid: [[0, 3]] }],
    });
    expect(payEarnings(run, [['a', 0, 100, 0, 3]], first.paid)).toEqual({
      score: 0,
      pickups: 0,
      paid: [],
    });
  });

  test('fills the gaps between what was paid, and joins them', () => {
    const result = payEarnings(
      { score: 1000, pickups: 0 },
      [['a', 0, 100, 0, 0]],
      [paid('a', [[10, 20], [50, 60]])]
    );
    expect(result.score).toBe(80);
    expect(result.paid).toEqual([paid('a', [[0, 100]])]);
  });

  test('never pays more than the run reported, oldest first', () => {
    const result = payEarnings(
      { score: 30, pickups: 0 },
      [['a', 0, 20, 0, 0], ['b', 0, 100, 0, 0], ['c', 0, 5, 0, 0]],
      [paid('a', [[0, 5]])]
    );
    expect(result.score).toBe(30);
    expect(result.paid).toEqual([paid('a', [[0, 20]]), paid('b', [[0, 15]])]);
  });

  test('the same earnings named twice in one run pay once', () => {
    const twice: Earning[] = [['a', 0, 50, 0, 2], ['a', 0, 50, 0, 2]];
    expect(payEarnings({ score: 100, pickups: 4 }, twice, [])).toMatchObject({
      score: 50,
      pickups: 2,
    });
  });

  test('any order of arrival pays every point exactly once', () => {
    // A small fixed generator, so a failure can be repeated.
    let seed = 7;
    const next = (most: number) => (seed = (seed * 48271) % 2147483647) % most;
    for (let round = 0; round < 200; round += 1) {
      const points = new Set<number>();
      let ledger: ReturnType<typeof payEarnings>['paid'] = [];
      let total = 0;
      for (let i = 0; i < 8; i += 1) {
        const from = next(40);
        const to = from + next(40);
        const result = payEarnings({ score: 1000, pickups: 0 }, [['a', from, to, 0, 0]], ledger);
        for (let point = from; point < to; point += 1) points.add(point);
        if (result.paid.length > 0) ledger = result.paid;
        total += result.score;
      }
      expect(total).toBe(points.size);
    }
  });
});

test('only a short, well-formed list is accepted', () => {
  expect(isEarningList([])).toBe(true);
  expect(isEarningList([['legacy', 0, 5, 0, 0]])).toBe(true);
  for (const bad of [
    undefined,
    'a',
    [['a', 0, 5]],
    [['a', 5, 0, 0, 0]],
    [['a', -1, 5, 0, 0]],
    [['a', 0, 1.5, 0, 0]],
    [['', 0, 5, 0, 0]],
    [['a b', 0, 5, 0, 0]],
    [['a', 0, 1e12, 0, 0]],
    Array.from({ length: 101 }, () => ['a', 0, 1, 0, 0]),
  ]) {
    expect(isEarningList(bad)).toBe(false);
  }
  expect(toRanges([[0, 5], [9, 3], 'x', null])).toEqual([[0, 5]]);
});
