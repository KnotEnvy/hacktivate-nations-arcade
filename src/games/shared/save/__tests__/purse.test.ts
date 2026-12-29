import { MAX_EARNINGS, type Earning } from '@/lib/earnings';
import { copyOwed, earn, newVisit, owedTotals, readOwed, settleOwed } from '../purse';

test('each visit has its own name, whatever a seeded game does to Math.random', () => {
  const random = jest.spyOn(Math, 'random').mockReturnValue(0.5);
  expect(newVisit()).not.toBe(newVisit());
  random.mockRestore();
});

test('a visit adds to its own entry only', () => {
  const owed: Earning[] = [['legacy', 0, 10, 0, 1]];
  earn(owed, 'a', 5, 0);
  earn(owed, 'a', 5, 2);
  earn(owed, 'a', 0, 0);
  expect(owed).toEqual([['legacy', 0, 10, 0, 1], ['a', 0, 10, 0, 2]]);
  expect(owedTotals(owed)).toEqual({ score: 20, pickups: 3 });
});

test('a paid score comes off oldest first', () => {
  const owed: Earning[] = [['a', 0, 10, 0, 0], ['b', 0, 10, 0, 0]];
  expect(settleOwed(owed, 14)).toEqual([['b', 4, 10, 0, 0]]);
  expect(settleOwed(owed, 99)).toEqual([]);
  expect(settleOwed(owed, 0)).toEqual(owed);
});

test('a save from before visits were named is owed its total', () => {
  expect(readOwed(undefined, 1234, 2)).toEqual([['legacy', 0, 1234, 0, 2]]);
  expect(readOwed('nonsense', 0, 0)).toEqual([]);
  expect(readOwed([['a', 0, 5, 0, 0]], 1234, 2)).toEqual([['a', 0, 5, 0, 0]]);
});

test('very many unfinished visits lose no score', () => {
  const owed: Earning[] = [];
  for (let i = 0; i < MAX_EARNINGS + 20; i += 1) earn(owed, `v${i}`, 1);
  expect(owed).toHaveLength(MAX_EARNINGS);
  expect(owedTotals(owed).score).toBe(MAX_EARNINGS + 20);
  expect(readOwed(copyOwed(owed), 0)).toEqual(owed);
});
