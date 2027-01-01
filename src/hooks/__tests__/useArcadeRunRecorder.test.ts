import { act, renderHook, waitFor } from '@testing-library/react';
import { useArcadeRunRecorder } from '@/hooks/useArcadeRunRecorder';
import { createDailyChallengeId } from '@/lib/challenges';
import type { Earning } from '@/lib/earnings';
import { AchievementService } from '@/services/AchievementService';
import { ChallengeService } from '@/services/ChallengeService';
import { CurrencyService } from '@/services/CurrencyService';
import {
  TrustedProgressionRequestError,
  type SupabaseArcadeService,
} from '@/services/SupabaseArcadeService';
import { SupabaseSyncOutbox, type Delivery, type OutboxOperation } from '@/services/SupabaseSyncOutbox';
import { UserService } from '@/services/UserServices';
import { announceRun } from '@/services/runReceipts';
import { BlockDefenseGame } from '@/games/block-defense/BlockDefenseGame';
import { SimFarmGame } from '@/games/sim-farm/SimFarmGame';
import { initGame } from '@/games/shared/gameTestHarness';

const challengeId = createDailyChallengeId(
  new Date().toISOString().slice(0, 10),
  'cross_high_scorer'
);

const gameData = {
  score: 6000,
  pickups: 5,
  timePlayedMs: 90000,
  coinsEarned: 110,
  jumps: 3,
  powerupTypesUsed: ['a', 'b'],
};

const setup = (record: jest.Mock) => {
  const achievementService = new AchievementService();
  const challengeService = new ChallengeService();
  const currencyService = new CurrencyService();
  const userService = new UserService();
  achievementService.init();
  currencyService.init();
  userService.init();
  challengeService.setChallenges([
    {
      id: challengeId,
      title: 'High Scorer',
      description: '',
      type: 'daily',
      target: 5000,
      progress: 0,
      reward: 200,
      completed: false,
      expiresAt: new Date(Date.now() + 60_000),
    },
  ]);

  const outbox = new SupabaseSyncOutbox('u1');
  const service = { recordTrustedGameSession: record } as unknown as SupabaseArcadeService;
  let signedIn = 'u1';
  const options = {
    session: { access_token: 'token', user: { id: 'u1' } } as never,
    achievementService,
    challengeService,
    currencyService,
    userService,
    runWhileHydrating: (callback: () => void) => callback(),
    reconcileTrustedBalance: (balance: number) => currencyService.setBalance(balance),
    keepReceipt: (operation: OutboxOperation, ownerId: string) => {
      outbox.enqueue(operation, { draft: true, ownerId });
    },
    deliver: async (operation: OutboxOperation, ownerId?: string): Promise<Delivery> => {
      const entry = outbox.enqueue(operation, { ownerId });
      if (entry.ownerId !== signedIn) return { status: 'waiting' };
      const delivery = outbox.waitFor(entry.id);
      void outbox.flush(service, 'token');
      return delivery;
    },
    refreshAccount: jest.fn(async () => {
      currencyService.setBalance(40);
      return true;
    }),
    notify: jest.fn(),
    playSound: jest.fn(),
    onBackPay: jest.fn(),
  };
  const hook = renderHook(() => useArcadeRunRecorder(options));
  const signInAs = (id: string) => {
    signedIn = id;
    outbox.setOwner(id);
    options.session = { access_token: 'token', user: { id } } as never;
    hook.rerender();
  };
  return { ...options, hook, outbox, service, signInAs };
};

const titles = (notify: jest.Mock) => notify.mock.calls.map(([, title, message]) => `${title}|${message}`);

describe('useArcadeRunRecorder', () => {
  beforeEach(() => {
    localStorage.clear();
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    jest.spyOn(console, 'log').mockImplementation(() => {});
  });

  afterEach(() => jest.restoreAllMocks());

  test('sends every numeric metric and applies only what the server says', async () => {
    const record = jest.fn().mockResolvedValue({
      balance: 500,
      rewardAwarded: 110,
      level: 2,
      experience: 2100,
      achievementIds: ['first_jump'],
      challenges: [{ challengeId, progress: 5000, completed: true }],
      challengeRewards: [{ challengeId, title: 'High Scorer', reward: 200 }],
    });
    const { hook, achievementService, currencyService, userService, challengeService, notify } =
      setup(record);
    achievementService.trackGameSpecificStat('runner', 'near_misses', 4);

    act(() => hook.result.current.recordRun('runner', gameData));
    await waitFor(() => expect(currencyService.getCurrentCoins()).toBe(500));

    expect(record.mock.calls[0][0].metrics).toEqual({
      jumps: 3,
      powerupTypesUsed: 2,
      powerup_types: 2,
      near_misses: 4,
    });
    expect(userService.getProfile()).toMatchObject({ level: 2, experience: 2100 });
    expect(userService.getStats()).toMatchObject({ gamesPlayed: 1, totalJumps: 3, challengesCompleted: 1 });
    expect(challengeService.getChallenges()[0]).toMatchObject({ progress: 5000, completed: true });
    expect(titles(notify)).toEqual(
      expect.arrayContaining([
        'Level Up!|You reached level 2!',
        'Challenge Complete!|High Scorer - +200 coins',
      ])
    );
    expect(notify.mock.calls.filter(([type]) => type === 'achievement')).toHaveLength(1);
  });

  test('passes on what old achievements were paid along with a run, with no pop-ups for them', async () => {
    const backPay = { coins: 450, achievements: 6, upTo: 3 };
    const { hook, onBackPay, notify, currencyService, userService } = setup(
      jest.fn().mockResolvedValue({ balance: 560, rewardAwarded: 110, level: 1, experience: 110, backPay })
    );
    act(() => hook.result.current.recordRun('runner', gameData));
    await waitFor(() => expect(onBackPay).toHaveBeenCalledWith(backPay));
    expect(currencyService.getCurrentCoins()).toBe(560);
    // Experience for the run's own 110 coins, none for the 450.
    expect(userService.getProfile()).toMatchObject({
      level: 1,
      experience: UserService.experienceForRun(110, gameData.timePlayedMs ?? 0, 1),
    });
    expect(notify).not.toHaveBeenCalled();
  });

  test('queues the run and estimates it when the server cannot be reached', async () => {
    const record = jest.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    const { hook, currencyService, userService, outbox, notify } = setup(record);

    act(() => hook.result.current.recordRun('runner', gameData));
    await waitFor(() => expect(userService.getProfile().experience).toBe(330));

    expect(outbox.getItems()[0]).toMatchObject({
      kind: 'trusted-session-record',
      payload: { gameId: 'runner', score: 6000, clientMutationId: expect.any(String) },
    });
    expect(currencyService.getCurrentCoins()).toBeGreaterThanOrEqual(200);
    expect(titles(notify)).toContain('Challenge Complete!|High Scorer - +200 coins');

    // The replay pays the same challenge: it is not announced twice.
    notify.mockClear();
    act(() =>
      hook.result.current.applySessionResult({
        balance: 900,
        level: 1,
        experience: 710,
        challengeRewards: [{ challengeId, title: 'High Scorer', reward: 200 }],
      })
    );
    expect(notify).not.toHaveBeenCalled();
    expect(currencyService.getCurrentCoins()).toBe(900);
  });

  test('tells the player when a run is refused, and keeps none of it', async () => {
    const record = jest
      .fn()
      .mockRejectedValue(new TrustedProgressionRequestError('score is outside the limits.', 400));
    const { hook, currencyService, userService, outbox } = setup(record);

    act(() => hook.result.current.recordRun('runner', gameData));
    await waitFor(() =>
      expect(hook.result.current.problem).toBe(
        'That run was not accepted, so it was not saved or paid.'
      )
    );
    await waitFor(() => expect(currencyService.getCurrentCoins()).toBe(40));

    expect(outbox.getItems()).toEqual([]);
    expect(userService.getProfile().experience).toBe(0);
    expect(userService.getStats().gamesPlayed).toBe(0);
  });

  test('keeps a run for later when the server does not have the unlock yet', async () => {
    const reason = 'Coastline Turbo is not unlocked on this account.';
    const record = jest
      .fn()
      .mockRejectedValue(new TrustedProgressionRequestError(reason, 409, 'not_unlocked'));
    const { hook, userService, outbox } = setup(record);

    act(() => hook.result.current.recordRun('runner', gameData));
    await waitFor(() => expect(hook.result.current.problem).toBe(`Run not saved yet: ${reason}`));

    // Its unlock may still arrive, so the run is kept but nothing is shown for it.
    expect(outbox.getItems()).toHaveLength(1);
    expect(userService.getProfile().experience).toBe(0);
    expect(userService.getStats().gamesPlayed).toBe(0);
  });

  test('sends the time the run was played, not the time it was handed over', async () => {
    const record = jest.fn().mockResolvedValue({ balance: 500, rewardAwarded: 110 });
    const { hook } = setup(record);
    const now = jest.spyOn(Date, 'now').mockReturnValue(1_000_000);
    act(() => hook.result.current.startPlaying());
    act(() => announceRun('runner', gameData));

    now.mockReturnValue(9_000_000);
    act(() => hook.result.current.recordRun('runner', gameData));

    await waitFor(() => expect(record).toHaveBeenCalled());
    expect(record.mock.calls[0][0].finishedAt).toBe(1_000_000);
  });

  test('says so when a run was too late to count toward daily challenges', async () => {
    const { hook } = setup(
      jest.fn().mockResolvedValue({ balance: 20, rewardAwarded: 10, challengesClosed: true })
    );
    act(() => hook.result.current.recordRun('runner', gameData));
    await waitFor(() => expect(hook.result.current.problem).toMatch(/did not count toward daily/));
  });

  test('says so when part of a run was paid before from another copy of the save', async () => {
    const { hook } = setup(
      jest.fn().mockResolvedValue({ balance: 20, rewardAwarded: 0, alreadyPaid: true })
    );
    act(() => hook.result.current.recordRun('runner', gameData));
    await waitFor(() => expect(hook.result.current.problem).toMatch(/already paid/));
  });

  test('never lowers a level, and claims no coins for a server without 005', async () => {
    const record = jest.fn().mockResolvedValue({
      balance: 20,
      rewardAwarded: 10,
      achievementIds: ['first_jump'],
    });
    const { hook, userService, notify, currencyService } = setup(record);
    userService.updateProfile({ level: 5, experience: 18000 });

    act(() => hook.result.current.recordRun('runner', gameData));
    await waitFor(() => expect(currencyService.getCurrentCoins()).toBe(20));
    act(() =>
      hook.result.current.applySessionResult({ balance: 20, level: 1, experience: 0 })
    );

    expect(userService.getProfile().level).toBe(5);
    expect(userService.getProfile().experience).toBeGreaterThan(18000);
    expect(titles(notify)).toEqual(expect.arrayContaining(['Taking Flight|Unlocked']));
    expect(titles(notify)).toContain('Challenge Complete!|High Scorer');
  });

  test('has the run on disk before the server answers', () => {
    const { hook, outbox } = setup(jest.fn(() => new Promise(() => {})));

    act(() => hook.result.current.recordRun('runner', gameData));

    // What a new page finds after this tab was closed.
    const [kept] = new SupabaseSyncOutbox('u1').getItems();
    expect(kept).toMatchObject({ payload: { gameId: 'runner', score: 6000 } });
    expect(outbox.getItems()).toHaveLength(1);
  });

  test.each([
    ['sim-farm', () => new SimFarmGame()],
    ['block-defense', () => new BlockDefenseGame()],
  ])('%s has a receipt before it clears what it owes', (id, create) => {
    localStorage.setItem('hacktivate-session-owner', 'u1');
    const { hook } = setup(jest.fn(() => new Promise(() => {})));
    act(() => hook.result.current.startPlaying());
    const game = create();
    initGame(game);
    const inside = game as unknown as {
      session?: { save: { unpaid: number; owed: Earning[] } };
      campaign?: { save: { unpaid: number; owed: Earning[] } };
    };
    const { save } = (inside.session ?? inside.campaign)!;
    save.unpaid = 500;
    save.owed = [['visit', 0, 500, 0, 0]];
    // Only a run that was played is kept, or clears anything.
    (game as unknown as { playTime: number }).playTime = 1;

    const savedAt: string[] = [];
    const write = Storage.prototype.setItem;
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key: string,
      value: string
    ) {
      if (key.startsWith('hacktivate-sync-op')) savedAt.push('receipt');
      if (key === `hna-save:${id}:u1` && JSON.parse(value).unpaid === 0) savedAt.push('cleared');
      write.call(this, key, value);
    });
    act(() => game.finishRun?.());

    expect(savedAt[0]).toBe('receipt');
    expect(savedAt).toContain('cleared');

    // Handing it over afterwards is the same run, not a second one.
    const [draft] = new SupabaseSyncOutbox('u1').getItems();
    act(() => hook.result.current.recordRun(id, game.getScore()));
    const items = new SupabaseSyncOutbox('u1').getItems();
    expect(items).toHaveLength(1);
    expect(items[0].payload).toMatchObject({
      clientMutationId: (draft.payload as { clientMutationId: string }).clientMutationId,
      earnings: [['visit', 0, 500, 0, 0]],
    });
    expect(items[0].draft).toBeUndefined();
  });

  test('keeps a run for the account that played it, and pays it on their return', async () => {
    const record = jest.fn().mockResolvedValue({ balance: 500, rewardAwarded: 110 });
    const { hook, outbox, service, signInAs, currencyService, notify } = setup(record);
    act(() => hook.result.current.startPlaying());
    act(() => announceRun('runner', gameData));

    act(() => signInAs('u2'));
    act(() => hook.result.current.finishOpenRun('runner', gameData));
    await act(async () => {
      await outbox.flush(service, 'token');
    });
    expect(record).not.toHaveBeenCalled();
    expect(currencyService.getCurrentCoins()).toBe(0);
    expect(notify).not.toHaveBeenCalled();

    act(() => signInAs('u1'));
    await act(async () => {
      await outbox.flush(service, 'token');
    });
    expect(record).toHaveBeenCalledTimes(1);
    expect(outbox.getItems()).toEqual([]);
  });

  test('says so when bonus rewards are held for a database that is behind', async () => {
    const { hook } = setup(
      jest.fn().mockResolvedValue({ balance: 20, rewardAwarded: 10, rewardsHeld: true })
    );
    act(() => hook.result.current.recordRun('runner', gameData));
    await waitFor(() => expect(hook.result.current.problem).toMatch(/on hold/));
  });
});
