// Saves made as a guest, once an account has accepted them: kept for that account,
// shown as locked until it owns the game, and never written over its own.

import { deviceKeys, removeDevice } from '@/lib/deviceStorage';
import {
  describeGuestSave,
  dropSettled,
  heldSaves,
  heldStatus,
  holdGuestSaves,
  isGuestSaveSettled,
  keepAccountSave,
  placeAutomatic,
  takeHeldSave,
} from '../guestSaves';
import { gameSaveKey } from '@/games/shared/save/GameSave';
import { peekSlot } from '@/games/shared/save/saveSlot';

const A = 'account-a';
const B = 'account-b';
const bests = (value: string) => JSON.stringify({ breakout_high_score: value });
const guestSlot = gameSaveKey('breakout', 'guest');
const slotOf = (owner: string) => gameSaveKey('breakout', owner);

beforeEach(() => localStorage.clear());
afterEach(() => {
  jest.restoreAllMocks();
  // What storage refused is held by the page: clear that too.
  deviceKeys('').forEach(removeDevice);
});

/** The guest picked snake, earned breakout and saved in it. */
const savedInBreakout = () => localStorage.setItem(guestSlot, bests('900'));

test('an account that does not own the game keeps the save, locked, for itself', () => {
  savedInBreakout();
  expect(holdGuestSaves(A, false)).toEqual(['breakout']);
  expect(localStorage.getItem(guestSlot)).toBeNull();
  const [held] = heldSaves(A);
  expect(held.raw).toBe(bests('900'));
  expect(heldStatus(A, held, ['snake'])).toBe('locked');
  expect(heldSaves(B)).toEqual([]);
  expect(peekSlot(slotOf(B))).toBeNull();
});

test('it is offered once the game is unlocked, and goes in when taken', () => {
  savedInBreakout();
  holdGuestSaves(A, false);
  const [held] = heldSaves(A);
  expect(heldStatus(A, held, ['snake', 'breakout'])).toBe('ready');
  // An existing account is asked: nothing goes in by itself.
  expect(placeAutomatic(A, ['snake', 'breakout'])).toEqual([]);
  expect(peekSlot(slotOf(A))).toBeNull();

  expect(takeHeldSave(A, 'breakout')).toBe(true);
  expect(peekSlot(slotOf(A))).toBe(bests('900'));
  expect(heldSaves(A)).toEqual([]);
  // Taking it again changes nothing.
  expect(takeHeldSave(A, 'breakout')).toBe(false);
});

test('the account’s own save is never written over by itself', () => {
  const own = JSON.stringify({ level: 9 });
  localStorage.setItem(gameSaveKey('bubble', 'guest'), JSON.stringify({ level: 2 }));
  localStorage.setItem(gameSaveKey('bubble', A), own);
  holdGuestSaves(A, true);
  const [held] = heldSaves(A);
  expect(heldStatus(A, held, ['bubble'])).toBe('clash');
  expect(placeAutomatic(A, ['bubble'])).toEqual([]);
  expect(peekSlot(gameSaveKey('bubble', A))).toBe(own);
  expect(heldSaves(A)).toHaveLength(1);
});

test('keeping the account’s save lets the browser’s go, only when asked', () => {
  savedInBreakout();
  localStorage.setItem(slotOf(A), bests('50'));
  holdGuestSaves(A, false);
  keepAccountSave(A, 'breakout');
  expect(peekSlot(slotOf(A))).toBe(bests('50'));
  expect(heldSaves(A)).toEqual([]);
});

test('choosing the browser’s save over the account’s keeps a copy of the account’s', () => {
  savedInBreakout();
  localStorage.setItem(slotOf(A), bests('50'));
  holdGuestSaves(A, false);
  expect(takeHeldSave(A, 'breakout')).toBe(true);
  expect(peekSlot(slotOf(A))).toBe(bests('900'));
  expect(Object.values({ ...localStorage })).toContain(bests('50'));
});

test('a new account’s saves go in as its games arrive', () => {
  savedInBreakout();
  holdGuestSaves(A, true);
  expect(placeAutomatic(A, ['snake'])).toEqual([]);
  expect(placeAutomatic(A, ['snake', 'breakout'])).toEqual(['breakout']);
  expect(peekSlot(slotOf(A))).toBe(bests('900'));
});

test('a save stays where it was when it cannot be written down for the account', () => {
  savedInBreakout();
  jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('quota', 'QuotaExceededError');
  });
  expect(holdGuestSaves(A, false)).toEqual([]);
  jest.restoreAllMocks();
  expect(localStorage.getItem(guestSlot)).toBe(bests('900'));
});

describe('a save that is only bests', () => {
  test.each([['9999'], ['900']])(
    'is not a question when the account has %s to the browser’s 900',
    best => {
      savedInBreakout();
      localStorage.setItem(slotOf(A), bests(best));
      expect(isGuestSaveSettled(A, 'breakout')).toBe(true);
      holdGuestSaves(A, false);
      expect(dropSettled(A)).toBe(true);
      expect(heldSaves(A)).toEqual([]);
      expect(peekSlot(slotOf(A))).toBe(bests(best));
    }
  );

  test('is asked about when this browser’s is higher', () => {
    savedInBreakout();
    localStorage.setItem(slotOf(A), bests('50'));
    expect(isGuestSaveSettled(A, 'breakout')).toBe(false);
    holdGuestSaves(A, false);
    expect(dropSettled(A)).toBe(false);
    expect(heldStatus(A, heldSaves(A)[0], ['breakout'])).toBe('clash');
    expect(peekSlot(slotOf(A))).toBe(bests('50'));
  });

  test('keeps every better time the account has when the browser’s is used', () => {
    const own = { minesweeper_best_beginner: '20', minesweeper_best_expert: '200' };
    localStorage.setItem(gameSaveKey('minesweeper', A), JSON.stringify(own));
    localStorage.setItem(
      gameSaveKey('minesweeper', 'guest'),
      JSON.stringify({ minesweeper_best_beginner: '30', minesweeper_best_expert: '150' })
    );
    holdGuestSaves(A, false);
    expect(heldStatus(A, heldSaves(A)[0], ['minesweeper'])).toBe('clash');
    takeHeldSave(A, 'minesweeper');
    expect(JSON.parse(peekSlot(gameSaveKey('minesweeper', A))!)).toEqual({
      minesweeper_best_beginner: '20',
      minesweeper_best_expert: '150',
    });
  });

  test('judges memory by moves in classic and time when timed, lower being better', () => {
    const table = (leastMoves: number, bestTime: number) =>
      JSON.stringify({ leastMoves, bestTime });
    const key = 'memory_bests_4x4_classic';
    localStorage.setItem(gameSaveKey('memory', A), JSON.stringify({ [key]: table(10, 90) }));
    localStorage.setItem(
      gameSaveKey('memory', 'guest'),
      JSON.stringify({ [key]: table(12, 30) })
    );
    // Quicker, but classic is judged by moves.
    expect(isGuestSaveSettled(A, 'memory')).toBe(true);
    holdGuestSaves(A, true);
    expect(placeAutomatic(A, ['memory'])).toEqual(['memory']);
    const merged = JSON.parse(peekSlot(gameSaveKey('memory', A))!) as Record<string, string>;
    expect(JSON.parse(merged[key])).toEqual({ leastMoves: 10, bestTime: 30 });
  });

  test('goes into a new account by itself, the higher of the two kept', () => {
    savedInBreakout();
    localStorage.setItem(slotOf(A), bests('9999'));
    holdGuestSaves(A, true);
    expect(dropSettled(A)).toBe(false);
    expect(placeAutomatic(A, ['breakout'])).toEqual(['breakout']);
    expect(peekSlot(slotOf(A))).toBe(bests('9999'));
    expect(heldSaves(A)).toEqual([]);
  });
});

test.each([
  ['breakout', { breakout_high_score: '900' }, 'Best score 900'],
  ['snake', { snake_best: '40' }, 'Best score 40'],
  ['minesweeper', { minesweeper_best_beginner: '32.4' }, 'Beginner cleared in 32.4 s'],
  [
    'memory',
    { 'memory_bests_4x4_classic': '{"leastMoves":12,"bestTime":30}' },
    '4×4 classic: 12 moves',
  ],
])('says what a %s save holds', (gameId, payload, words) => {
  expect(describeGuestSave(gameId, JSON.stringify(payload))).toBe(words);
});
