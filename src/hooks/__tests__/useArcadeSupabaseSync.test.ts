import { act, renderHook, waitFor } from '@testing-library/react';
import type { Session } from '@supabase/supabase-js';
import { getSupabaseBrowserClient } from '@/lib/supabase';
import { GameSaveSync } from '@/services/GameSaveSync';
import { SupabaseArcadeService } from '@/services/SupabaseArcadeService';
import { SupabaseSyncOutbox } from '@/services/SupabaseSyncOutbox';
import { useArcadeSupabaseSync } from '@/hooks/useArcadeSupabaseSync';

jest.mock('@/lib/supabase', () => ({
  getSupabaseBrowserClient: jest.fn(),
  createSupabaseAccessTokenClient: jest.fn(() => ({
    from: jest.fn(() => ({
      select: jest.fn().mockReturnThis(),
      eq: jest.fn().mockReturnThis(),
      gte: jest.fn().mockResolvedValue({ data: [], error: null }),
      single: jest.fn().mockResolvedValue({ data: null, error: { code: 'PGRST116' } }),
    })),
  })),
}));

const mockedGetSupabaseBrowserClient = jest.mocked(getSupabaseBrowserClient);
const queuedOnDisk = () => new SupabaseSyncOutbox('user-1').getItems();

type HookOptions = Parameters<typeof useArcadeSupabaseSync>[0];

const createSession = (userId = 'user-1'): Session =>
  ({
    access_token: 'token-123',
    user: {
      id: userId,
      email: 'player@example.com',
      user_metadata: {},
    },
  }) as Session;

const createServices = (overrides: {
  profile?: {
    username: string;
    avatar: string;
    level: number;
    experience: number;
    totalPlayTime: number;
    gamesPlayed: number;
    totalCoins: number;
    joinedAt: Date;
    lastActiveAt: Date;
  };
  stats?: {
    gamesPlayed: number;
    coinsEarned: number;
    achievementsUnlocked: number;
    challengesCompleted: number;
    totalDistance?: number;
    maxSpeed?: number;
    maxCombo?: number;
    totalJumps?: number;
    powerupsUsed?: number;
  };
} = {}) => {
  const challengeCallbacks: Array<(value: Array<{ id: string; progress: number; completed: boolean }>) => void> = [];
  const userCallbacks: Array<() => void> = [];

  const challengeService = {
    init: jest.fn(),
    onChallengesChanged: jest.fn(callback => {
      challengeCallbacks.push(callback);
      return () => {
        const index = challengeCallbacks.indexOf(callback);
        if (index >= 0) {
          challengeCallbacks.splice(index, 1);
        }
      };
    }),
    getChallenges: jest.fn(() => []),
    setChallenges: jest.fn(),
    setPlayer: jest.fn(),
  };

  const achievementService = {
    setUnlockedAchievements: jest.fn(),
    getUnlockedAchievementIds: jest.fn(() => []),
  };

  const currencyService = {
    setBalance: jest.fn(),
    getCurrentCoins: jest.fn(() => 25),
  };

  const profile = overrides.profile ?? {
    username: 'Player',
    avatar: '🕹️',
    level: 3,
    experience: 320,
    totalPlayTime: 180,
    gamesPlayed: 7,
    totalCoins: 25,
    joinedAt: new Date('2026-01-01T00:00:00.000Z'),
    lastActiveAt: new Date('2026-04-15T00:00:00.000Z'),
  };

  const stats = overrides.stats ?? {
    gamesPlayed: 7,
    coinsEarned: 120,
    achievementsUnlocked: 0,
    challengesCompleted: 0,
  };

  const userService = {
    getProfile: jest.fn(() => profile),
    getStats: jest.fn(() => stats),
    setProfile: jest.fn(),
    setStats: jest.fn(),
    updateProfile: jest.fn(),
    onUserDataChanged: jest.fn(callback => {
      userCallbacks.push(callback);
      return () => {
        const index = userCallbacks.indexOf(callback);
        if (index >= 0) {
          userCallbacks.splice(index, 1);
        }
      };
    }),
  };

  return {
    achievementService,
    challengeService,
    currencyService,
    userService,
  };
};

const mockHydrationQueries = () => {
  jest
    .spyOn(SupabaseArcadeService.prototype, 'fetchProfile')
    .mockResolvedValue({
      id: 'user-1',
      username: 'ServerPlayer',
      avatar: '🎮',
      created_at: '2026-01-01T00:00:00.000Z',
    } as never);
  jest
    .spyOn(SupabaseArcadeService.prototype, 'fetchPlayerState')
    .mockResolvedValue({
      user_id: 'user-1',
      level: 4,
      experience: 450,
      total_play_time: 240,
      games_played: 9,
      last_active_at: '2026-04-15T00:00:00.000Z',
      unlocked_tiers: [0],
      unlocked_games: ['runner'],
      stats: { coinsEarned: 140, achievementsUnlocked: 1, challengesCompleted: 0 },
    } as never);
  jest
    .spyOn(SupabaseArcadeService.prototype, 'fetchWallet')
    .mockResolvedValue({
      user_id: 'user-1',
      balance: 25,
      lifetime_earned: 140,
    } as never);
  jest
    .spyOn(SupabaseArcadeService.prototype, 'fetchAchievements')
    .mockResolvedValue([]);
  jest
    .spyOn(SupabaseArcadeService.prototype, 'fetchChallenges')
    .mockResolvedValue([]);
  jest
    .spyOn(SupabaseArcadeService.prototype, 'fetchDailyChallenges')
    .mockResolvedValue({ day: '2026-04-15', challenges: [] } as never);
  jest
    .spyOn(SupabaseArcadeService.prototype, 'fetchGameSave')
    .mockResolvedValue(null);
  jest
    .spyOn(SupabaseArcadeService.prototype, 'upsertGameSave')
    .mockResolvedValue('2026-07-15T10:00:00.000Z');
};

const flushEffects = async () => {
  await act(async () => {
    await Promise.resolve();
  });
};

const renderSupabaseSyncHook = (
  overrides: Partial<HookOptions> = {}
) => {
  const services = createServices();
  const session = createSession();
  const saveUnlockState = jest.fn();
  const resetLocalState = jest.fn();

  const options: HookOptions = {
    session,
    achievementService: services.achievementService as never,
    challengeService: services.challengeService as never,
    currencyService: services.currencyService as never,
    userService: services.userService as never,
    unlocksRef: {
      current: {
        tiers: [0],
        games: ['runner'],
        starter: 'runner',
      },
    },
    saveUnlockState,
    resetLocalState,
    ...overrides,
  };

  const hook = renderHook(() => useArcadeSupabaseSync(options));
  return {
    ...hook,
    options,
    services,
    saveUnlockState,
    resetLocalState,
  };
};

describe('useArcadeSupabaseSync', () => {
  beforeEach(() => {
    localStorage.clear();
    jest.spyOn(console, 'warn').mockImplementation(() => {});
    mockedGetSupabaseBrowserClient.mockReturnValue({} as never);
    mockHydrationQueries();
    jest
      .spyOn(SupabaseArcadeService.prototype, 'syncChallengesTrusted')
      .mockResolvedValue({ synced: 0 });
    jest
      .spyOn(SupabaseArcadeService.prototype, 'createProfile')
      // What the database does with a name it refuses.
      .mockImplementation(async ({ id, username }) =>
        ({ id, username: username === 'refused' ? 'Player' : username }) as never
      );
    jest.spyOn(SupabaseArcadeService.prototype, 'updateAvatar').mockResolvedValue();
    jest
      .spyOn(SupabaseArcadeService.prototype, 'fetchBackPay')
      .mockResolvedValue({ balance: 25, backPay: null });
    jest.spyOn(SupabaseArcadeService.prototype, 'markBackPaySeen').mockResolvedValue();
    jest
      .spyOn(SupabaseArcadeService.prototype, 'upsertPlayerState')
      .mockResolvedValue({ user_id: 'user-1' } as never);
    jest
      .spyOn(SupabaseArcadeService.prototype, 'upsertWallet')
      .mockResolvedValue({ user_id: 'user-1' } as never);
    jest
      .spyOn(SupabaseArcadeService.prototype, 'bootstrapTrusted')
      .mockResolvedValue({
        playerState: {
          user_id: 'user-1',
          level: 1,
          experience: 0,
          total_play_time: 0,
          games_played: 0,
          last_active_at: null,
          unlocked_tiers: [0],
          unlocked_games: ['runner'],
          stats: {},
          settings: {},
          updated_at: '2026-01-01T00:00:00.000Z',
        },
        wallet: {
          user_id: 'user-1',
          balance: 0,
          lifetime_earned: 0,
          updated_at: '2026-01-01T00:00:00.000Z',
        },
      } as never);
    jest
      .spyOn(SupabaseArcadeService.prototype, 'unlockGameTrusted')
      .mockResolvedValue({
        balance: 77,
        unlockedTiers: [0, 2],
        unlockedGames: ['runner', 'space'],
      });
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.useRealTimers();
  });

  it('reconciles cloud game saves exactly once after account hydration', async () => {
    const reconcileSpy = jest
      .spyOn(GameSaveSync.prototype, 'reconcile')
      .mockResolvedValue([]);

    renderSupabaseSyncHook();

    await waitFor(() => {
      expect(reconcileSpy).toHaveBeenCalledTimes(1);
    });
    await flushEffects();
    expect(reconcileSpy).toHaveBeenCalledTimes(1);
  });

  it('surfaces a guest save offer and resolves it one time', async () => {
    jest
      .spyOn(GameSaveSync.prototype, 'reconcile')
      .mockResolvedValue([{ gameId: 'dungeon-crawl', title: 'Dungeon Crawl' }]);
    const declineSpy = jest
      .spyOn(GameSaveSync.prototype, 'declineGuestSave')
      .mockImplementation(() => {});

    const { result } = renderSupabaseSyncHook();

    await waitFor(() => {
      expect(result.current.guestSaveOffers).toHaveLength(1);
    });

    act(() => {
      result.current.resolveGuestSaveOffer('dungeon-crawl', false);
    });

    expect(declineSpy).toHaveBeenCalledWith('dungeon-crawl');
    expect(result.current.guestSaveOffers).toEqual([]);
  });

  it('pushGameSave delegates to a scoped pushIfChanged', async () => {
    jest.spyOn(GameSaveSync.prototype, 'reconcile').mockResolvedValue([]);
    const pushSpy = jest
      .spyOn(GameSaveSync.prototype, 'pushIfChanged')
      .mockResolvedValue();

    const { result } = renderSupabaseSyncHook();

    await waitFor(() => {
      expect(result.current.supabaseService).not.toBeNull();
    });

    act(() => {
      result.current.pushGameSave('dungeon-crawl');
    });

    await waitFor(() => {
      expect(pushSpy).toHaveBeenCalledWith(
        expect.any(SupabaseArcadeService),
        'token-123',
        'dungeon-crawl'
      );
    });
  });

  it('queues a profile sync when the permitted debounced write fails', async () => {
    jest.useFakeTimers();
    jest
      .spyOn(SupabaseArcadeService.prototype, 'updateAvatar')
      .mockRejectedValue(new Error('profile write failed'));

    const { result } = renderSupabaseSyncHook();

    await flushEffects();
    await waitFor(() => {
      expect(result.current.supabaseService).not.toBeNull();
    });

    act(() => {
      result.current.schedulePlayerSync();
      jest.advanceTimersByTime(600);
    });
    await flushEffects();

    await waitFor(() => {
      expect(result.current.pendingSyncCount).toBe(1);
    });

    const queued = queuedOnDisk();
    expect(queued.map(entry => entry.kind)).toEqual(['profile-sync']);
    // A name sent late could undo a change made on another device.
    expect(queued[0].payload).toEqual({ id: 'user-1', avatar: '🕹️' });
  });

  it('flushes queued trusted unlocks and reconciles balance plus unlock state', async () => {
    const { result, services, saveUnlockState } = renderSupabaseSyncHook();

    await flushEffects();
    await waitFor(() => {
      expect(result.current.supabaseService).not.toBeNull();
    });

    await act(async () => {
      result.current.queueSyncOperation({
        kind: 'trusted-game-unlock',
        payload: { gameId: 'space' },
      });
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(result.current.pendingSyncCount).toBe(0);
    });

    expect(SupabaseArcadeService.prototype.unlockGameTrusted).toHaveBeenCalledWith(
      'space',
      { accessToken: 'token-123' }
    );
    expect(services.currencyService.setBalance).toHaveBeenLastCalledWith(77);
    expect(services.userService.updateProfile).toHaveBeenLastCalledWith({
      totalCoins: 77,
    });
    expect(saveUnlockState).toHaveBeenLastCalledWith(
      [0, 2],
      ['runner', 'space'],
      { sync: false }
    );
  });

  it('queues rich trusted session payloads without dropping gameplay metrics', async () => {
    const session = {
      ...createSession(),
      access_token: '',
    } as Session;
    const { result } = renderSupabaseSyncHook({ session });

    await flushEffects();
    await waitFor(() => {
      expect(result.current.supabaseService).not.toBeNull();
    });

    const richSessionRecord = {
      kind: 'trusted-session-record',
      payload: {
        gameId: 'runner',
        score: 999.8,
        pickups: 14.2,
        timePlayedMs: 12_345,
        metrics: {
          distance: 5_000,
          combo: 20,
          powerup_types: 4,
        },
        clientMutationId: 'session-queue-1',
      },
    } as Parameters<typeof result.current.queueSyncOperation>[0];

    act(() => {
      result.current.queueSyncOperation(richSessionRecord);
    });

    await flushEffects();

    expect(result.current.pendingSyncCount).toBe(1);
    const queued = queuedOnDisk();
    expect(queued).toHaveLength(1);
    expect(queued[0]).toMatchObject({
      kind: 'trusted-session-record',
      payload: richSessionRecord.payload,
    });
  });

  it('captures sync diagnostics after a failed replay and allows manual retry', async () => {
    jest
      .spyOn(SupabaseArcadeService.prototype, 'unlockGameTrusted')
      .mockRejectedValueOnce(new Error('rpc unavailable'))
      .mockResolvedValue({
        balance: 77,
        unlockedTiers: [0, 2],
        unlockedGames: ['runner', 'space'],
      });

    const { result, services, saveUnlockState } = renderSupabaseSyncHook();

    await flushEffects();
    await waitFor(() => {
      expect(result.current.supabaseService).not.toBeNull();
    });

    await act(async () => {
      result.current.queueSyncOperation({
        kind: 'trusted-game-unlock',
        payload: { gameId: 'space' },
      });
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(result.current.pendingSyncCount).toBe(1);
    });
    expect(result.current.syncDiagnostics).toMatchObject({
      pendingCount: 1,
      failedCount: 1,
      highestRetryCount: 1,
      lastError: expect.stringContaining('rpc unavailable'),
    });

    await act(async () => {
      await result.current.retryPendingSyncs();
    });

    await waitFor(() => {
      expect(result.current.pendingSyncCount).toBe(0);
    });
    expect(result.current.syncDiagnostics).toMatchObject({
      pendingCount: 0,
      failedCount: 0,
      highestRetryCount: 0,
      lastError: null,
    });
    expect(services.currencyService.setBalance).toHaveBeenLastCalledWith(77);
    expect(saveUnlockState).toHaveBeenLastCalledWith(
      [0, 2],
      ['runner', 'space'],
      { sync: false }
    );
  });

  it('hydrates a first-time signed-in account with clean defaults instead of local guest stats', async () => {
    const directChallengeWrite = jest.spyOn(
      SupabaseArcadeService.prototype,
      'upsertChallenges'
    );
    jest
      .spyOn(SupabaseArcadeService.prototype, 'fetchProfile')
      .mockResolvedValue(null as never);
    jest
      .spyOn(SupabaseArcadeService.prototype, 'fetchPlayerState')
      .mockResolvedValue(null as never);
    jest
      .spyOn(SupabaseArcadeService.prototype, 'fetchWallet')
      .mockResolvedValue(null as never);
    // The server has only just made this account: it owns nothing yet.
    jest
      .spyOn(SupabaseArcadeService.prototype, 'bootstrapTrusted')
      .mockResolvedValue({
        playerState: {
          user_id: 'user-1',
          level: 1,
          experience: 0,
          total_play_time: 0,
          games_played: 0,
          last_active_at: null,
          unlocked_tiers: [0],
          unlocked_games: [],
          stats: {},
          settings: {},
        },
        wallet: { user_id: 'user-1', balance: 0, lifetime_earned: 0 },
      } as never);

    const services = createServices({
      profile: {
        username: 'GuestCarryover',
        avatar: '🎯',
        level: 12,
        experience: 9_999,
        totalPlayTime: 4_200,
        gamesPlayed: 88,
        totalCoins: 777,
        joinedAt: new Date('2026-01-01T00:00:00.000Z'),
        lastActiveAt: new Date('2026-04-15T00:00:00.000Z'),
      },
      stats: {
        gamesPlayed: 88,
        coinsEarned: 777,
        achievementsUnlocked: 9,
        challengesCompleted: 6,
        totalDistance: 10_000,
        maxSpeed: 200,
        maxCombo: 50,
        totalJumps: 500,
        powerupsUsed: 99,
      },
    });
    services.challengeService.getChallenges.mockReturnValue([
      { id: 'daily-games', progress: 0, completed: false },
    ] as never);
    const saveUnlockState = jest.fn();

    const { result } = renderSupabaseSyncHook({
      achievementService: services.achievementService as never,
      challengeService: services.challengeService as never,
      currencyService: services.currencyService as never,
      userService: services.userService as never,
      saveUnlockState,
    });

    await flushEffects();
    await waitFor(() => {
      expect(result.current.supabaseService).not.toBeNull();
    });

    await waitFor(() => {
      expect(SupabaseArcadeService.prototype.bootstrapTrusted).toHaveBeenCalledWith({
        accessToken: 'token-123',
      });
    });
    expect(SupabaseArcadeService.prototype.fetchDailyChallenges).toHaveBeenCalledWith({
      accessToken: 'token-123',
    });
    // The server chooses the tasks; the browser sends none of its own.
    expect(SupabaseArcadeService.prototype.syncChallengesTrusted).not.toHaveBeenCalled();
    expect(directChallengeWrite).not.toHaveBeenCalled();
    expect(services.userService.setProfile).toHaveBeenCalledWith(
      expect.objectContaining({
        username: 'Player-user-1',
        level: 1,
        experience: 0,
        totalCoins: 0,
      })
    );
    expect(services.userService.setStats).toHaveBeenCalledWith(
      expect.objectContaining({
        gamesPlayed: 0,
        coinsEarned: 0,
        achievementsUnlocked: 0,
        challengesCompleted: 0,
      })
    );
    expect(saveUnlockState).toHaveBeenCalledWith([0], [], { sync: false, starter: null });
  });

  it('takes the name the database kept, not the one asked for at sign-up', async () => {
    jest.mocked(SupabaseArcadeService.prototype.fetchProfile).mockResolvedValue(null as never);
    const session = createSession();
    session.user.user_metadata = { preferred_username: 'refused' };
    const { result, services } = renderSupabaseSyncHook({ session });
    await waitFor(() => expect(services.userService.setProfile).toHaveBeenCalled());
    expect(services.userService.setProfile).toHaveBeenCalledWith(
      expect.objectContaining({ username: 'Player' })
    );
    expect(result.current.accountProblem).toBe(false);
  });

  describe('coins owed for old achievements', () => {
    const owed = (coins: number, achievements: number, upTo: number) => ({ coins, achievements, upTo });

    it('loads the paid balance, says so once, and remembers that it was seen', async () => {
      jest
        .mocked(SupabaseArcadeService.prototype.fetchBackPay)
        .mockResolvedValue({ balance: 475, backPay: owed(450, 6, 3) });
      const { result, services } = renderSupabaseSyncHook();
      await waitFor(() => expect(result.current.backPay).toEqual(owed(450, 6, 3)));
      // Read, not earned: nothing counts it as today's.
      expect(services.currencyService.setBalance).toHaveBeenCalledWith(475, { loaded: true });
      expect(services.currencyService.setBalance).toHaveBeenCalledTimes(1);

      act(() => result.current.dismissBackPay());
      expect(result.current.backPay).toBeNull();
      expect(SupabaseArcadeService.prototype.markBackPaySeen).toHaveBeenCalledWith(3, {
        accessToken: 'token-123',
      });
    });

    it('adds what a run was paid to a notice still open, and never the same twice', async () => {
      const { result } = renderSupabaseSyncHook();
      await waitFor(() => expect(result.current.isAccountHydrating).toBe(false));
      act(() => result.current.showBackPay(owed(50, 1, 4)));
      act(() => result.current.showBackPay(owed(50, 1, 4)));
      act(() => result.current.showBackPay(owed(400, 2, 5)));
      expect(result.current.backPay).toEqual(owed(450, 3, 5));
    });

    it('loads the account as before when it cannot be asked', async () => {
      jest
        .mocked(SupabaseArcadeService.prototype.fetchBackPay)
        .mockRejectedValue(new Error('down'));
      const { result, services } = renderSupabaseSyncHook();
      await waitFor(() => expect(result.current.isAccountHydrating).toBe(false));
      expect(result.current.accountProblem).toBe(false);
      expect(services.currencyService.setBalance).toHaveBeenCalledWith(25, { loaded: true });
      expect(result.current.backPay).toBeNull();
    });
  });

  describe('choosing the first game', () => {
    const setup = async () => {
      const unlocksRef = {
        current: { tiers: [0], games: [] as string[], starter: null as string | null },
      };
      const saveUnlockState = jest.fn(
        (tiers: number[], games: string[], options?: { starter?: string | null }) => {
          unlocksRef.current = { tiers, games, starter: options?.starter ?? null };
        }
      );
      const hook = renderSupabaseSyncHook({ unlocksRef, saveUnlockState });
      await flushEffects();
      await waitFor(() => expect(hook.result.current.supabaseService).not.toBeNull());
      await waitFor(() => expect(hook.result.current.isAccountHydrating).toBe(false));
      // What hydration found is not what this is about.
      unlocksRef.current = { tiers: [0], games: [], starter: null };
      return hook;
    };
    const choose = async (hook: Awaited<ReturnType<typeof setup>>, gameId: string) => {
      let starter: string | null = null;
      await act(async () => {
        starter = await hook.result.current.chooseFirstGame(gameId);
      });
      return starter;
    };

    it('takes what the server granted', async () => {
      jest.spyOn(SupabaseArcadeService.prototype, 'chooseFirstGameTrusted').mockResolvedValue({
        starter: 'snake',
        unlockedGames: ['snake'],
        unlockedTiers: [0],
        balance: 0,
      });
      const hook = await setup();
      await expect(choose(hook, 'snake')).resolves.toBe('snake');
      expect(hook.options.saveUnlockState).toHaveBeenLastCalledWith([0], ['snake'], {
        sync: false,
        starter: 'snake',
      });
    });

    const accountHolding = (games: string[], settings: Record<string, unknown>) =>
      jest.spyOn(SupabaseArcadeService.prototype, 'bootstrapTrusted').mockResolvedValue({
        playerState: { unlocked_tiers: [0], unlocked_games: games, settings },
        wallet: { balance: 0, lifetime_earned: 0 },
      } as never);
    const lostReply = () =>
      jest
        .spyOn(SupabaseArcadeService.prototype, 'chooseFirstGameTrusted')
        .mockRejectedValue(new Error('network'));

    it('asks the account when the reply is lost after the grant', async () => {
      lostReply();
      const hook = await setup();
      accountHolding(['memory'], { firstGame: 'memory' });
      await expect(choose(hook, 'memory')).resolves.toBe('memory');
    });

    it('chooses nothing when the server never got the request', async () => {
      lostReply();
      const hook = await setup();
      accountHolding([], {});
      await expect(choose(hook, 'memory')).resolves.toBeNull();
    });
  });

  it("shows the server's set for the day, chosen for the games the account owns", async () => {
    jest.spyOn(SupabaseArcadeService.prototype, 'fetchDailyChallenges').mockResolvedValue({
      day: '2026-04-15',
      challenges: [
        {
          user_id: 'user-1',
          challenge_id: 'daily-2026-04-15-runner_coin_collector',
          title: 'Coin Collector',
          description: 'Collect 50 coins in a single run',
          type: 'daily',
          game_id: 'runner',
          target: 50,
          progress: 20,
          reward: 300,
          completed_at: null,
          claimed_at: null,
          expires_at: '2026-04-16T00:00:00.000Z',
        },
      ],
    } as never);

    const { services } = renderSupabaseSyncHook();

    await waitFor(() =>
      expect(services.challengeService.setChallenges).toHaveBeenCalledWith([
        expect.objectContaining({ id: 'daily-2026-04-15-runner_coin_collector', progress: 20 }),
      ])
    );
    expect(services.challengeService.setPlayer).toHaveBeenCalledWith(
      'user-1',
      expect.arrayContaining(['runner'])
    );
    expect(SupabaseArcadeService.prototype.fetchChallenges).not.toHaveBeenCalled();
  });

  it('tracks offline state and keeps queued sync work local until connectivity returns', async () => {
    const originalOnLine = navigator.onLine;
    try {
      Object.defineProperty(window.navigator, 'onLine', {
        configurable: true,
        value: false,
      });

      const { result } = renderSupabaseSyncHook();

      await flushEffects();
      await waitFor(() => {
        expect(result.current.supabaseService).not.toBeNull();
      });
      expect(result.current.isBrowserOffline).toBe(true);

      act(() => {
        result.current.queueSyncOperation({
          kind: 'trusted-game-unlock',
          payload: { gameId: 'space' },
        });
      });

      await flushEffects();

      expect(result.current.pendingSyncCount).toBe(1);
      expect(SupabaseArcadeService.prototype.unlockGameTrusted).not.toHaveBeenCalled();

      Object.defineProperty(window.navigator, 'onLine', {
        configurable: true,
        value: true,
      });

      await act(async () => {
        window.dispatchEvent(new Event('online'));
        await Promise.resolve();
      });

      await waitFor(() => {
        expect(result.current.pendingSyncCount).toBe(0);
      });
      expect(result.current.isBrowserOffline).toBe(false);
    } finally {
      Object.defineProperty(window.navigator, 'onLine', {
        configurable: true,
        value: originalOnLine,
      });
    }
  });

  it('resets local state when the authenticated owner changes', async () => {
    localStorage.setItem('hacktivate-session-owner', 'guest');
    const session = createSession('signed-in-user');
    const resetLocalState = jest.fn();

    renderSupabaseSyncHook({
      session,
      resetLocalState,
    });

    await waitFor(() => {
      expect(resetLocalState).toHaveBeenCalledTimes(1);
    });
    expect(localStorage.getItem('hacktivate-session-owner')).toBe('signed-in-user');
  });

  it('resets local state when switching between authenticated owners', async () => {
    localStorage.setItem('hacktivate-session-owner', 'signed-in-user-a');
    const session = createSession('signed-in-user-b');
    const resetLocalState = jest.fn();

    renderSupabaseSyncHook({
      session,
      resetLocalState,
    });

    await waitFor(() => {
      expect(resetLocalState).toHaveBeenCalledTimes(1);
    });
    expect(localStorage.getItem('hacktivate-session-owner')).toBe('signed-in-user-b');
  });

  it('does not reflush pending sync work when saveUnlockState identity changes', async () => {
    const services = createServices();
    const flushSpy = jest
      .spyOn(SupabaseSyncOutbox.prototype, 'flush')
      .mockResolvedValue({ processed: 0, remaining: 0 });

    const baseOptions = {
      session: createSession(),
      achievementService: services.achievementService as never,
      challengeService: services.challengeService as never,
      currencyService: services.currencyService as never,
      userService: services.userService as never,
      unlocksRef: {
        current: {
          tiers: [0],
          games: ['runner'],
          starter: 'runner',
        },
      },
      resetLocalState: jest.fn(),
    };

    const { result, rerender } = renderHook<
      ReturnType<typeof useArcadeSupabaseSync>,
      { saveUnlockState: HookOptions['saveUnlockState'] }
    >(
      ({ saveUnlockState }) =>
        useArcadeSupabaseSync({
          ...baseOptions,
          saveUnlockState,
        }),
      {
        initialProps: {
          saveUnlockState: jest.fn(),
        },
      }
    );

    await flushEffects();
    await waitFor(() => {
      expect(result.current.supabaseService).not.toBeNull();
    });
    await waitFor(() => {
      expect(flushSpy).toHaveBeenCalledTimes(1);
    });

    rerender({ saveUnlockState: jest.fn() });
    await flushEffects();

    expect(flushSpy).toHaveBeenCalledTimes(1);
  });

  it('says so when the account cannot be loaded, pushes no placeholder, and recovers', async () => {
    const fetchWallet = jest.mocked(SupabaseArcadeService.prototype.fetchWallet);
    fetchWallet.mockRejectedValueOnce(new Error('timeout'));
    const { result, services } = renderSupabaseSyncHook();

    await waitFor(() => expect(result.current.accountProblem).toBe(true));
    expect(result.current.isAccountHydrating).toBe(false);
    act(() => result.current.schedulePlayerSync());
    await new Promise(resolve => setTimeout(resolve, 700));
    expect(SupabaseArcadeService.prototype.updateAvatar).not.toHaveBeenCalled();

    await act(() => result.current.retryPendingSyncs());
    await waitFor(() => expect(result.current.accountProblem).toBe(false));
    expect(services.currencyService.setBalance).toHaveBeenCalledWith(25, { loaded: true });
  });

  it('gives up on an account that never answers, and tries again later', async () => {
    jest.useFakeTimers();
    jest
      .mocked(SupabaseArcadeService.prototype.fetchWallet)
      .mockImplementationOnce(() => new Promise(() => {}));
    const { result } = renderSupabaseSyncHook();
    await waitFor(() => expect(result.current.supabaseService).not.toBeNull());
    expect(result.current.isAccountHydrating).toBe(true);

    await act(() => jest.advanceTimersByTimeAsync(15_000));
    expect(result.current.isAccountHydrating).toBe(false);
    expect(result.current.accountProblem).toBe(true);

    await act(() => jest.advanceTimersByTimeAsync(15_000));
    expect(result.current.accountProblem).toBe(false);
  });

  it('never reports an unreachable save as no save', async () => {
    jest.spyOn(GameSaveSync.prototype, 'reconcile').mockResolvedValue([]);
    const { result } = renderSupabaseSyncHook();
    await waitFor(() => expect(result.current.supabaseService).not.toBeNull());
    await waitFor(() => expect(result.current.isAccountHydrating).toBe(false));

    jest
      .mocked(SupabaseArcadeService.prototype.fetchGameSave)
      .mockRejectedValueOnce(new Error('Failed to fetch'));
    let answer: unknown;
    await act(async () => {
      answer = await result.current.prepareGameSave('dungeon-crawl');
    });
    expect(answer).toEqual({ state: 'unreachable' });

    await act(async () => {
      answer = await result.current.prepareGameSave('dungeon-crawl');
    });
    expect(answer).toEqual({ state: 'ready' });
    // A game without a save in the account has nothing to wait for.
    await act(async () => {
      answer = await result.current.prepareGameSave('runner');
    });
    expect(answer).toEqual({ state: 'ready' });
  });

  it('does not show a balance older than the run that was just paid', async () => {
    let answerWallet: (row: unknown) => void = () => {};
    jest.mocked(SupabaseArcadeService.prototype.fetchWallet).mockImplementationOnce(
      () => new Promise(resolve => (answerWallet = resolve as typeof answerWallet))
    );
    const { result, services } = renderSupabaseSyncHook();
    await waitFor(() => expect(result.current.supabaseService).not.toBeNull());
    await waitFor(() =>
      expect(SupabaseArcadeService.prototype.fetchWallet).toHaveBeenCalled()
    );

    act(() => result.current.reconcileTrustedBalance(125));
    await act(async () => answerWallet({ user_id: 'user-1', balance: 25 }));
    await waitFor(() => expect(result.current.isAccountHydrating).toBe(false));
    expect(services.currencyService.setBalance.mock.calls).toEqual([[125]]);
  });
});
