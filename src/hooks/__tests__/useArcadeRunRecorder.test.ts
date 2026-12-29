import { act, renderHook, waitFor } from '@testing-library/react';
import { useArcadeRunRecorder } from '@/hooks/useArcadeRunRecorder';
import { createDailyChallengeId } from '@/lib/challenges';
import { AchievementService } from '@/services/AchievementService';
import { ChallengeService } from '@/services/ChallengeService';
import { CurrencyService } from '@/services/CurrencyService';
import {
  TrustedProgressionRequestError,
  type SupabaseArcadeService,
} from '@/services/SupabaseArcadeService';
import { UserService } from '@/services/UserServices';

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

  const options = {
    session: { access_token: 'token' } as never,
    supabaseService: {
      recordTrustedGameSession: record,
      bootstrapTrusted: jest.fn().mockResolvedValue({ wallet: { balance: 40 } }),
    } as unknown as SupabaseArcadeService,
    achievementService,
    challengeService,
    currencyService,
    userService,
    runWhileHydrating: (callback: () => void) => callback(),
    reconcileTrustedBalance: (balance: number) => currencyService.setBalance(balance),
    queueSyncOperation: jest.fn(),
    notify: jest.fn(),
    playSound: jest.fn(),
  };
  const hook = renderHook(() => useArcadeRunRecorder(options));
  return { ...options, hook };
};

const titles = (notify: jest.Mock) => notify.mock.calls.map(([, title, message]) => `${title}|${message}`);

describe('useArcadeRunRecorder', () => {
  beforeEach(() => {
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

  test('queues the run and estimates it when the server cannot be reached', async () => {
    const record = jest.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    const { hook, currencyService, userService, queueSyncOperation, notify } = setup(record);

    act(() => hook.result.current.recordRun('runner', gameData));
    await waitFor(() => expect(queueSyncOperation).toHaveBeenCalled());

    expect(queueSyncOperation.mock.calls[0][0]).toMatchObject({
      kind: 'trusted-session-record',
      payload: { gameId: 'runner', score: 6000, clientMutationId: expect.any(String) },
    });
    expect(userService.getProfile().experience).toBe(330);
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
    const { hook, currencyService, userService, queueSyncOperation } = setup(record);

    act(() => hook.result.current.recordRun('runner', gameData));
    await waitFor(() =>
      expect(hook.result.current.problem).toBe('Run not saved: score is outside the limits.')
    );
    await waitFor(() => expect(currencyService.getCurrentCoins()).toBe(40));

    expect(queueSyncOperation).not.toHaveBeenCalled();
    expect(userService.getProfile().experience).toBe(0);
    expect(userService.getStats().gamesPlayed).toBe(0);
  });

  test('keeps a run for later when the server does not have the unlock yet', async () => {
    const reason = 'Speed Racer is not unlocked on this account.';
    const record = jest.fn().mockRejectedValue(new TrustedProgressionRequestError(reason, 409));
    const { hook, userService, queueSyncOperation } = setup(record);

    act(() => hook.result.current.recordRun('runner', gameData));
    await waitFor(() => expect(hook.result.current.problem).toBe(`Run not saved yet: ${reason}`));

    // The unlock may be queued ahead of it, so the run is kept but nothing is shown for it.
    expect(queueSyncOperation).toHaveBeenCalledTimes(1);
    expect(userService.getProfile().experience).toBe(0);
    expect(userService.getStats().gamesPlayed).toBe(0);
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
});
