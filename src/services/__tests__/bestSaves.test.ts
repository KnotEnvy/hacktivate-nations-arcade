// An account's best scores on a browser that has never seen them: raised to the
// server's, never lowered, and never put where another account would read them.

import { OwnedBests } from '@/games/shared/save/ownedBests';
import { gameSaveKey, setSaveOwner } from '@/games/shared/save/GameSave';
import { peekSlot } from '@/games/shared/save/saveSlot';
import { deviceKeys, removeDevice } from '@/lib/deviceStorage';
import { raiseAccountBests } from '../bestSaves';

const A = 'account-a';
const B = 'account-b';

/** What the game itself would draw for this account. */
const inGame = (owner: string, gameId = 'tapdodge', key = 'tapdodge_best') => {
  setSaveOwner(owner);
  return new OwnedBests(gameId).read(key);
};

beforeEach(() => localStorage.clear());
afterEach(() => {
  setSaveOwner(null);
  deviceKeys('').forEach(removeDevice);
});

test('a new browser starts each free game from the account’s best', () => {
  raiseAccountBests(A, { tapdodge: 9999, snake: 120, breakout: 800, runner: 700 });
  expect(inGame(A)).toBe('9999');
  expect(inGame(A, 'snake', 'snake_best')).toBe('120');
  expect(inGame(A, 'breakout', 'breakout_high_score')).toBe('800');
  // The results panel's own figure, the only one the runner has.
  expect(localStorage.getItem(`hacktivate-best:${A}:runner`)).toBe('700');
});

test('a better best in this browser is never lowered', () => {
  localStorage.setItem(gameSaveKey('tapdodge', A), JSON.stringify({ tapdodge_best: '500' }));
  localStorage.setItem(`hacktivate-best:${A}:tapdodge`, '500');
  raiseAccountBests(A, { tapdodge: 300 });
  expect(inGame(A)).toBe('500');
  expect(localStorage.getItem(`hacktivate-best:${A}:tapdodge`)).toBe('500');
});

test('a higher old device-wide best is not hidden by the server’s', () => {
  localStorage.setItem('tapdodge_best', '500');
  raiseAccountBests(A, { tapdodge: 300 });
  expect(peekSlot(gameSaveKey('tapdodge', A))).toBeNull();
  expect(inGame(A)).toBe('500');
});

test('an old best another account took over does not count, and theirs is untouched', () => {
  localStorage.setItem('tapdodge_best', '500');
  expect(inGame(B)).toBe('500');
  raiseAccountBests(A, { tapdodge: 300 });
  expect(inGame(A)).toBe('300');
  expect(inGame(B)).toBe('500');
});
