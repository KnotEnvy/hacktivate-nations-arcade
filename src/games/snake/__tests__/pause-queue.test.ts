import { TurnQueue } from '../systems/TurnQueue';

it('forgets pending turns without changing the heading', () => {
  const turns = new TurnQueue('right');
  turns.push('up');
  turns.clear();
  expect(turns.queued()).toEqual([]);
  expect(turns.next()).toBe('right');
});
