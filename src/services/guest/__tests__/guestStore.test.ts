// What a guest has, kept in this browser: how it is worked out, and how it is
// handed to one account and no other.

import { deviceKeys, removeDevice } from '@/lib/deviceStorage';
import {
  buyGuestGame,
  chooseGuestStarter,
  claimedSteps,
  claimGuest,
  declineGuest,
  GUEST_RUN_LIMIT,
  guestDeclined,
  readGuest,
  recordGuestRun,
  setGuestActive,
  type GuestRun,
} from '../guestStore';
import { heldSaves } from '../guestSaves';
import { gameSaveKey } from '@/games/shared/save/GameSave';
import { NO_PERKS, runCoins } from '@/lib/payout';

const A = 'account-a';
const B = 'account-b';

let runs = 0;
/** A run that pays: two minutes of play with a good score. */
const run = (gameId: string, over: Partial<GuestRun> = {}): GuestRun => ({
  gameId,
  score: 1000,
  pickups: 20,
  timePlayedMs: 120_000,
  metrics: {},
  clientMutationId: `run-${(runs += 1)}`,
  finishedAt: Date.now(),
  ...over,
});
const worth = (entry: GuestRun) => runCoins(entry, NO_PERKS, 1);

/** Play until this browser counts at least this many coins. */
const earn = (gameId: string, coins: number) => {
  while (readGuest().coins < coins) recordGuestRun(run(gameId));
};

/** Storage that refuses every write, as a full or blocked browser does. */
const refuseWrites = () =>
  jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('quota', 'QuotaExceededError');
  });

beforeEach(() => {
  localStorage.clear();
});
afterEach(() => {
  jest.restoreAllMocks();
  // What storage refused is held by the page: clear that too.
  deviceKeys('').forEach(removeDevice);
});

describe('playing as a guest', () => {
  test('starts with nothing, and takes one of the free games', () => {
    expect(readGuest()).toMatchObject({ starter: null, games: [], coins: 0, hasProgress: false });
    expect(chooseGuestStarter('space')).toBe(false);
    expect(chooseGuestStarter('snake')).toBe(true);
    // The first choice stands.
    expect(chooseGuestStarter('memory')).toBe(false);
    expect(readGuest()).toMatchObject({ starter: 'snake', games: ['snake'], hasProgress: true });
  });

  test('counts coins by the same rules as an account, and keeps them over a reload', () => {
    chooseGuestStarter('snake');
    const first = run('snake');
    expect(recordGuestRun(first)).toMatchObject({ added: worth(first) });
    expect(worth(first)).toBeGreaterThan(0);
    // Nothing is held in the page: this is read from storage again.
    expect(readGuest().coins).toBe(worth(first));
  });

  test('a run told twice counts once', () => {
    chooseGuestStarter('snake');
    const one = run('snake', { score: 500 });
    recordGuestRun(one);
    // The same run again, with its final figures.
    const final = { ...one, score: 1000 };
    recordGuestRun(final);
    expect(readGuest().coins).toBe(worth(final));
    expect(readGuest().runs).toBe(1);
  });

  test('a run the server would refuse adds nothing', () => {
    chooseGuestStarter('snake');
    const answer = recordGuestRun(run('snake', { score: -1 }));
    expect(answer.added).toBe(0);
    expect(answer.refused).toBeTruthy();
    expect(readGuest().coins).toBe(0);
  });

  test('a run of a game this guest does not have adds nothing', () => {
    chooseGuestStarter('snake');
    expect(recordGuestRun(run('memory')).added).toBe(0);
    expect(readGuest().coins).toBe(0);
  });

  test('buys the other free games at the normal price, and no dearer game', () => {
    chooseGuestStarter('snake');
    expect(buyGuestGame('memory')).toMatchObject({ ok: false, reason: 'coins', cost: 100 });
    earn('snake', 400);
    const before = readGuest().coins;
    expect(buyGuestGame('memory')).toEqual({ ok: true, cost: 100 });
    expect(buyGuestGame('breakout')).toEqual({ ok: true, cost: 200 });
    expect(buyGuestGame('memory')).toMatchObject({ ok: false, reason: 'owned' });
    expect(buyGuestGame('space')).toMatchObject({ ok: false, reason: 'not-free' });
    expect(readGuest()).toMatchObject({
      games: ['snake', 'memory', 'breakout'],
      coins: before - 300,
    });
  });

  test('two tabs buying at once never spend more than there is', () => {
    chooseGuestStarter('snake');
    earn('snake', 100);
    const coins = readGuest().coins;
    buyGuestGame('memory');
    // Another tab, which saw the coins before that purchase, stored its own.
    localStorage.setItem(
      Object.keys(localStorage)
        .find(key => key.endsWith(':buy-memory'))!
        .replace(/buy-memory$/, 'buy-breakout'),
      JSON.stringify({ kind: 'buy', id: 'buy-breakout', seq: Date.now() + 5, gameId: 'breakout' })
    );
    const view = readGuest();
    expect(view.coins).toBeGreaterThanOrEqual(0);
    expect(view.games).toEqual(coins >= 300 ? ['snake', 'memory', 'breakout'] : ['snake', 'memory']);
  });

  test('holds a limited number of runs, and says so', () => {
    chooseGuestStarter('snake');
    for (let i = 0; i < GUEST_RUN_LIMIT; i += 1) recordGuestRun(run('snake'));
    const full = readGuest();
    expect(full).toMatchObject({ runs: GUEST_RUN_LIMIT, full: true });
    expect(recordGuestRun(run('snake'))).toMatchObject({ added: 0, full: true });
    expect(readGuest().coins).toBe(full.coins);
  });

  test('works when the browser will not store anything, and says so', () => {
    refuseWrites();
    setGuestActive(true);
    expect(chooseGuestStarter('snake')).toBe(true);
    recordGuestRun(run('snake'));
    expect(readGuest()).toMatchObject({ starter: 'snake', kept: false, active: true });
    expect(readGuest().coins).toBeGreaterThan(0);
  });

  test('says it is kept when it is', () => {
    chooseGuestStarter('snake');
    expect(readGuest().kept).toBe(true);
  });

  test('is remembered as the way in, until turned off', () => {
    setGuestActive(true);
    expect(readGuest().active).toBe(true);
    setGuestActive(false);
    expect(readGuest().active).toBe(false);
  });
});

describe('handing it to an account', () => {
  const played = () => {
    chooseGuestStarter('snake');
    earn('snake', 100);
    buyGuestGame('memory');
    recordGuestRun(run('memory'));
    localStorage.setItem(gameSaveKey('memory', 'guest'), '{"memory_bests_4x4_classic":"x"}');
  };

  test('moves everything in one step, and no second account can have it', () => {
    played();
    const steps = readGuest().runs + 2;
    expect(claimGuest(A, 'all')).toBe('claimed');
    expect(claimedSteps(A)).toHaveLength(steps);
    expect(readGuest()).toMatchObject({ starter: null, coins: 0, hasProgress: false, waiting: true });
    expect(localStorage.getItem(gameSaveKey('memory', 'guest'))).toBeNull();
    expect(heldSaves(A).map(save => save.gameId)).toEqual(['memory']);

    expect(claimGuest(B, 'all')).toBe('nothing');
    expect(claimedSteps(B)).toEqual([]);
    expect(heldSaves(B)).toEqual([]);
    // Pressing again moves nothing twice.
    expect(claimGuest(A, 'all')).toBe('nothing');
    expect(claimedSteps(A)).toHaveLength(steps);
  });

  test('keeps the steps in the order they happened', () => {
    played();
    claimGuest(A, 'all');
    expect(claimedSteps(A).map(step => step.kind).slice(0, 2)).toEqual(['start', 'run']);
    const kinds = claimedSteps(A).map(step => step.kind);
    expect(kinds.indexOf('buy')).toBeLessThan(kinds.length - 1);
    expect(kinds[kinds.length - 1]).toBe('run');
  });

  test('new play after it is someone else’s to start', () => {
    played();
    claimGuest(A, 'all');
    expect(chooseGuestStarter('breakout')).toBe(true);
    recordGuestRun(run('breakout'));
    expect(claimedSteps(A).every(step => step.kind !== 'start' || step.gameId === 'snake')).toBe(true);
    expect(claimGuest(B, 'all')).toBe('claimed');
    expect(claimedSteps(B).map(step => step.kind)).toEqual(['start', 'run']);
  });

  test('for an existing account only the saves go; coins and games stay here', () => {
    played();
    const before = readGuest();
    expect(claimGuest(A, 'saves')).toBe('claimed');
    expect(claimedSteps(A)).toEqual([]);
    expect(heldSaves(A).map(save => save.gameId)).toEqual(['memory']);
    expect(readGuest()).toMatchObject({ coins: before.coins, games: before.games });
    // It was asked and answered.
    expect(guestDeclined(A)).toBe(true);
    expect(guestDeclined(B)).toBe(false);
  });

  test('saying no is remembered for that account only, and moves nothing', () => {
    played();
    declineGuest(A);
    expect(guestDeclined(A)).toBe(true);
    expect(guestDeclined(B)).toBe(false);
    expect(readGuest().hasProgress).toBe(true);
    expect(localStorage.getItem(gameSaveKey('memory', 'guest'))).not.toBeNull();
  });

  test('nothing moves when the browser cannot record who it went to', () => {
    played();
    const before = JSON.stringify({ ...localStorage });
    refuseWrites();
    expect(claimGuest(A, 'all')).toBe('not-stored');
    jest.restoreAllMocks();
    expect(claimedSteps(A)).toEqual([]);
    expect(readGuest().hasProgress).toBe(true);
    expect(localStorage.getItem(gameSaveKey('memory', 'guest'))).not.toBeNull();
    expect(Object.keys(JSON.parse(before))).toEqual(
      expect.arrayContaining(Object.keys({ ...localStorage }).filter(key => key.startsWith('hna-guest')))
    );
  });
});
