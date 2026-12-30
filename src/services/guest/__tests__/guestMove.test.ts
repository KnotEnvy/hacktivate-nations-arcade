// Guest progress going into an account: through the real progression route, so
// the server works out every coin, and nothing is paid twice whatever goes wrong.

import { deviceKeys, removeDevice } from '@/lib/deviceStorage';
import { createServer } from '../testing/fakeServer';
import { isFreshAccount, moveGuestProgress } from '../guestMove';
import {
  buyGuestGame,
  chooseGuestStarter,
  claimedSteps,
  claimGuest,
  readGuest,
  recordGuestRun,
  type GuestRun,
} from '../guestStore';

jest.mock('@/lib/supabase', () => ({ createSupabaseServerClient: jest.fn() }));

const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';

let runs = 0;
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

/** Guest picks snake, earns a second game, and plays it. */
const playedAsGuest = () => {
  chooseGuestStarter('snake');
  while (readGuest().coins < 100) recordGuestRun(run('snake'));
  buyGuestGame('memory');
  recordGuestRun(run('memory'));
  recordGuestRun(run('memory'));
  return readGuest();
};

let server: ReturnType<typeof createServer>;
const move = (user: string, isCurrent = () => true) =>
  moveGuestProgress({ userId: user, service: server.service, accessToken: user, isCurrent });

/** The account's rows exist from its first request, as they do after sign-in. */
const signIn = (user: string) => server.service.bootstrapTrusted({ accessToken: user });

beforeEach(() => {
  localStorage.clear();
  server = createServer();
  jest.spyOn(console, 'warn').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  jest.restoreAllMocks();
  // What storage refused is held by the page: clear that too.
  deviceKeys('').forEach(removeDevice);
});

describe('a new account', () => {
  test('gets the first game, the purchase and the coins, worked out by the server', async () => {
    const guest = playedAsGuest();
    await signIn(A);
    claimGuest(A, 'all');
    const result = await move(A);

    expect(result).toMatchObject({ status: 'done', left: 0, refused: 0 });
    expect(server.player(A).unlocked_games).toEqual(['snake', 'memory']);
    expect(server.player(A).settings.firstGame).toBe('snake');
    // Never less than this browser counted; achievements only add to it.
    expect(server.wallet(A).balance).toBeGreaterThanOrEqual(guest.coins);
    expect(server.receipts(A)).toBe(guest.runs);
    expect(claimedSteps(A)).toEqual([]);
    expect(readGuest().waiting).toBe(false);
    // No coin total is ever stated to the server.
    for (const { body } of server.state.requests) {
      expect(Object.keys(body)).not.toEqual(expect.arrayContaining(['coins']));
      expect(Object.keys(body)).not.toEqual(expect.arrayContaining(['balance']));
      expect(body.expectedCost).toBeUndefined();
    }
  });

  test.each(['lost', 'down'] as const)('a %s reply pays nothing twice', async fault => {
    playedAsGuest();
    const stored = { ...localStorage } as Record<string, string>;
    // What one clean pass gives, on a server of its own.
    await signIn(A);
    claimGuest(A, 'all');
    await move(A);
    const clean = { balance: server.wallet(A).balance, receipts: server.receipts(A) };

    localStorage.clear();
    Object.entries(stored).forEach(([key, value]) => localStorage.setItem(key, value));
    server = createServer();
    await signIn(A);
    claimGuest(A, 'all');
    // Fail a request further along each time: first game, a run, the purchase.
    for (let failing = 0; claimedSteps(A).length > 0 && failing < 8; failing += 1) {
      server.state.faults = [...Array(failing).fill(undefined), fault];
      await move(A);
    }
    server.state.faults = [];
    await move(A);
    expect(claimedSteps(A)).toEqual([]);
    expect(server.wallet(A).balance).toBe(clean.balance);
    expect(server.receipts(A)).toBe(clean.receipts);
    expect(server.player(A).unlocked_games).toEqual(['snake', 'memory']);
  });

  test('two tabs, or two presses, at once pay once', async () => {
    const guest = playedAsGuest();
    await signIn(A);
    claimGuest(A, 'all');
    claimGuest(A, 'all');
    await Promise.all([move(A), move(A)]);
    await move(A);
    expect(server.receipts(A)).toBe(guest.runs);
    expect(server.player(A).unlocked_games).toEqual(['snake', 'memory']);
  });

  test('closed halfway, it carries on and pays once', async () => {
    const guest = playedAsGuest();
    await signIn(A);
    claimGuest(A, 'all');
    let asked = 0;
    // The page goes after two steps.
    const first = await move(A, () => (asked += 1) <= 2);
    expect(first.status).toBe('stopped');
    expect(claimedSteps(A).length).toBeGreaterThan(0);
    expect((await move(A)).status).toBe('done');
    expect(server.receipts(A)).toBe(guest.runs);
    expect(server.player(A).unlocked_games).toEqual(['snake', 'memory']);
  });

  test('a second new account in the same browser gets none of it', async () => {
    playedAsGuest();
    await signIn(A);
    claimGuest(A, 'all');
    let asked = 0;
    await move(A, () => (asked += 1) <= 2);

    await signIn(B);
    expect(claimGuest(B, 'all')).toBe('nothing');
    expect(await move(B)).toMatchObject({ status: 'nothing' });
    expect(server.wallet(B).balance).toBe(0);
    expect(server.player(B).unlocked_games).toEqual([]);
    // And the first still gets the rest.
    expect((await move(A)).status).toBe('done');
  });

  test('a long history waits out the speed limit and loses nothing', async () => {
    chooseGuestStarter('snake');
    for (let i = 0; i < 45; i += 1) recordGuestRun(run('snake'));
    await signIn(A);
    claimGuest(A, 'all');
    const first = await move(A);
    expect(first).toMatchObject({ status: 'waiting', left: 15 });
    expect(first.retryInMs).toBeGreaterThan(0);
    server.state.now = () => Date.now() + 61_000;
    expect((await move(A)).status).toBe('done');
    expect(server.receipts(A)).toBe(45);
  });

  test('a run the server will not take is set aside, not retried for ever', async () => {
    chooseGuestStarter('snake');
    recordGuestRun(run('snake'));
    await signIn(A);
    claimGuest(A, 'all');
    const key = Object.keys(localStorage).find(k => k.startsWith('hna-guest-step:') && !k.endsWith(':start'))!;
    const step = JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem(key, JSON.stringify({ ...step, run: { ...step.run, score: -5 } }));
    expect(await move(A)).toMatchObject({ status: 'done', refused: 1 });
    expect(localStorage.getItem(key)).not.toBeNull();
    expect(await move(A)).toMatchObject({ status: 'nothing' });
  });

  test('coins spent meanwhile: the purchase and its runs wait, and are not dropped', async () => {
    playedAsGuest();
    await signIn(A);
    claimGuest(A, 'all');
    // The coins are spent on something else just before the purchase arrives.
    const real = server.service.unlockGameTrusted.bind(server.service);
    jest.spyOn(server.service, 'unlockGameTrusted').mockImplementationOnce(async (id, options) => {
      server.wallet(A).balance = 0;
      return real(id, options);
    });
    const stuck = await move(A);
    expect(stuck.status).toBe('stuck');
    expect(stuck.waitingFor).toEqual(['memory']);
    expect(claimedSteps(A).map(step => step.kind)).toEqual(['buy', 'run', 'run']);
    server.wallet(A).balance = 500;
    expect((await move(A)).status).toBe('done');
    expect(server.player(A).unlocked_games).toEqual(['snake', 'memory']);
  });

  test('stops at once for another account', async () => {
    playedAsGuest();
    await signIn(A);
    claimGuest(A, 'all');
    const before = server.state.requests.length;
    expect((await move(A, () => false)).status).toBe('stopped');
    expect(server.state.requests.length).toBe(before);
  });
});

describe('which account is new', () => {
  const player = { unlocked_games: [] as string[], unlocked_tiers: [0], games_played: 0, settings: {} };
  const wallet = { balance: 0, lifetime_earned: 0 };

  test('one that has nothing, or only the same free game and no play', () => {
    expect(isFreshAccount(player, wallet, 'snake')).toBe(true);
    expect(isFreshAccount({ ...player, unlocked_games: ['snake'], settings: { firstGame: 'snake' } }, wallet, 'snake')).toBe(true);
  });

  test.each([
    ['chose another game', { unlocked_games: ['memory'], settings: { firstGame: 'memory' } }, {}],
    ['has played', { games_played: 1 }, {}],
    ['has coins', {}, { balance: 5 }],
    ['has earned before', {}, { lifetime_earned: 5 }],
    ['has bought', { unlocked_games: ['snake', 'memory'], settings: { firstGame: 'snake' } }, {}],
    ['has a tier', { unlocked_tiers: [0, 1] }, {}],
  ])('not one that %s', (_what, p, w) => {
    expect(isFreshAccount({ ...player, ...p }, { ...wallet, ...w }, 'snake')).toBe(false);
  });
});
