import { SupabaseSyncOutbox } from '@/services/SupabaseSyncOutbox';
import { TrustedProgressionRequestError } from '@/services/SupabaseArcadeService';
import type { SupabaseArcadeService } from '@/services/SupabaseArcadeService';

const makeServiceMock = () =>
  ({
    upsertProfile: jest.fn().mockResolvedValue({}),
    upsertPlayerState: jest.fn().mockResolvedValue({}),
    syncChallengesTrusted: jest.fn().mockResolvedValue({ synced: 1 }),
    recordTrustedGameSession: jest
      .fn()
      .mockResolvedValue({ balance: 120, rewardAwarded: 20 }),
    claimAchievements: jest
      .fn()
      .mockResolvedValue({ balance: 160, rewardAwarded: 40, achievementIds: [] }),
    claimChallenge: jest
      .fn()
      .mockResolvedValue({ balance: 180, rewardAwarded: 20, alreadyClaimed: false }),
    unlockTierTrusted: jest
      .fn()
      .mockResolvedValue({ balance: 90, unlockedTiers: [0, 1], unlockedGames: ['runner'] }),
    unlockGameTrusted: jest.fn().mockResolvedValue({
      balance: 70,
      unlockedTiers: [0, 1],
      unlockedGames: ['runner', 'snake'],
    }),
  }) as unknown as jest.Mocked<SupabaseArcadeService>;

const makeRichTrustedSessionRecord = (
  overrides: Partial<{
    gameId: string;
    score: number;
    pickups: number;
    timePlayedMs: number;
    metrics: Record<string, number>;
    clientMutationId: string;
  }> = {}
) =>
  ({
    kind: 'trusted-session-record',
    payload: {
      gameId: 'runner',
      score: 100,
      pickups: 4,
      timePlayedMs: 12_345,
      metrics: {
        distance: 500,
        combo: 8,
        powerup_types: 2,
      },
      clientMutationId: 'session-1',
      ...overrides,
    },
  }) as Parameters<SupabaseSyncOutbox['enqueue']>[0];

describe('SupabaseSyncOutbox', () => {
  beforeEach(() => {
    localStorage.clear();
    jest.restoreAllMocks();
  });

  test('merges replaceable operations and preserves queued rich session records', () => {
    const outbox = new SupabaseSyncOutbox('user-1');

    outbox.enqueue({
      kind: 'profile-sync',
      payload: { id: 'user-1', username: 'First' },
    });
    outbox.enqueue({
      kind: 'profile-sync',
      payload: { id: 'user-1', username: 'Second' },
    });
    outbox.enqueue({
      kind: 'trusted-achievement-claim',
      payload: { achievementIds: ['first_jump'] },
    });
    outbox.enqueue({
      kind: 'trusted-achievement-claim',
      payload: { achievementIds: ['coin_collector', 'first_jump'] },
    });
    outbox.enqueue({
      ...makeRichTrustedSessionRecord(),
    });
    outbox.enqueue({
      ...makeRichTrustedSessionRecord({
        score: 200,
        pickups: 6,
        timePlayedMs: 15_000,
        metrics: {
          distance: 900,
          combo: 12,
          powerup_types: 4,
        },
        clientMutationId: 'session-2',
      }),
    });

    const items = outbox.getItems();

    expect(items).toHaveLength(4);
    expect(items.find(item => item.kind === 'profile-sync')?.payload).toEqual({
      id: 'user-1',
      username: 'Second',
    });
    expect(
      items.find(item => item.kind === 'trusted-achievement-claim')?.payload
    ).toEqual({
      achievementIds: ['first_jump', 'coin_collector'],
    });
    expect(
      items.filter(item => item.kind === 'trusted-session-record')
    ).toHaveLength(2);
    expect(
      items.filter(item => item.kind === 'trusted-session-record').map(item => item.payload)
    ).toEqual([
      {
        gameId: 'runner',
        score: 100,
        pickups: 4,
        timePlayedMs: 12_345,
        metrics: {
          distance: 500,
          combo: 8,
          powerup_types: 2,
        },
        clientMutationId: 'session-1',
      },
      {
        gameId: 'runner',
        score: 200,
        pickups: 6,
        timePlayedMs: 15_000,
        metrics: {
          distance: 900,
          combo: 12,
          powerup_types: 4,
        },
        clientMutationId: 'session-2',
      },
    ]);
  });

  test('replaces richer trusted session retries using the mutation id', () => {
    const outbox = new SupabaseSyncOutbox('user-1');

    const first = makeRichTrustedSessionRecord({
      score: 100,
      pickups: 4,
      timePlayedMs: 10_000,
      metrics: {
        distance: 250,
        combo: 5,
        powerup_types: 1,
      },
      clientMutationId: 'session-dup',
    });
    const retry = makeRichTrustedSessionRecord({
      score: 180,
      pickups: 9,
      timePlayedMs: 11_500,
      metrics: {
        distance: 600,
        combo: 10,
        powerup_types: 3,
      },
      clientMutationId: 'session-dup',
    });

    outbox.enqueue(first);
    outbox.enqueue(retry);

    const [stored] = outbox.getItems();

    expect(outbox.getItems()).toHaveLength(1);
    expect(stored.payload).toEqual(retry.payload);
  });

  test('flush replays queued operations and reconciles balances/unlocks', async () => {
    const outbox = new SupabaseSyncOutbox('user-1');
    const service = makeServiceMock();
    const balances: number[] = [];
    const unlocks: Array<{ tiers: number[]; games: string[] }> = [];

    const richSessionRecord = makeRichTrustedSessionRecord();
    outbox.enqueue(richSessionRecord);
    outbox.enqueue({
      kind: 'trusted-game-unlock',
      payload: { gameId: 'snake' },
    });

    const result = await outbox.flush(service, 'token', {
      onBalanceReconciled: balance => balances.push(balance),
      onUnlockStateReconciled: (tiers, games) => unlocks.push({ tiers, games }),
    });

    expect(result).toEqual({ processed: 2, remaining: 0 });
    expect(service.recordTrustedGameSession).toHaveBeenCalledWith(
      richSessionRecord.payload,
      { accessToken: 'token' }
    );
    expect(service.unlockGameTrusted).toHaveBeenCalledWith('snake', {
      accessToken: 'token',
    });
    expect(balances).toEqual([120, 70]);
    expect(unlocks).toEqual([
      {
        tiers: [0, 1],
        games: ['runner', 'snake'],
      },
    ]);
    expect(outbox.getPendingCount()).toBe(0);
  });

  test('flush discards permanently rejected operations and keeps draining the queue', async () => {
    const outbox = new SupabaseSyncOutbox('user-1');
    const service = makeServiceMock();
    service.recordTrustedGameSession.mockRejectedValueOnce(
      new TrustedProgressionRequestError(
        'timePlayedMs exceeds the supported limit.',
        400
      )
    );

    outbox.enqueue(makeRichTrustedSessionRecord());
    outbox.enqueue({
      kind: 'trusted-achievement-claim',
      payload: { achievementIds: ['first_jump'] },
    });

    const result = await outbox.flush(service, 'token');

    expect(result).toEqual({ processed: 1, remaining: 0 });
    expect(service.claimAchievements).toHaveBeenCalled();
    expect(outbox.getPendingCount()).toBe(0);
    expect(outbox.getDiagnostics().failedCount).toBe(0);
  });

  test('flush stops at the first failure and leaves the failed item queued', async () => {
    const outbox = new SupabaseSyncOutbox('user-1');
    const service = makeServiceMock();
    service.recordTrustedGameSession.mockRejectedValueOnce(
      new Error('network down')
    );

    outbox.enqueue({
      kind: 'trusted-session-record',
      payload: makeRichTrustedSessionRecord().payload as Extract<
        Parameters<SupabaseSyncOutbox['enqueue']>[0],
        { kind: 'trusted-session-record' }
      >['payload'],
    });
    outbox.enqueue({
      kind: 'trusted-achievement-claim',
      payload: { achievementIds: ['first_jump'] },
    });

    const result = await outbox.flush(service, 'token');
    const [remaining] = outbox.getItems();

    expect(result).toEqual({ processed: 0, remaining: 2 });
    expect(remaining.kind).toBe('trusted-session-record');
    expect(remaining.retryCount).toBe(1);
    expect(remaining.lastError).toContain('network down');
    expect(service.claimAchievements).not.toHaveBeenCalled();
  });

  test('reports diagnostics for queued failures', async () => {
    const outbox = new SupabaseSyncOutbox('user-1');
    const service = makeServiceMock();
    service.recordTrustedGameSession.mockRejectedValueOnce(
      new Error('timeout while replaying session')
    );

    outbox.enqueue({
      kind: 'trusted-session-record',
      payload: makeRichTrustedSessionRecord().payload as Extract<
        Parameters<SupabaseSyncOutbox['enqueue']>[0],
        { kind: 'trusted-session-record' }
      >['payload'],
    });
    outbox.enqueue({
      kind: 'trusted-achievement-claim',
      payload: { achievementIds: ['first_jump'] },
    });

    await outbox.flush(service, 'token');

    expect(outbox.getDiagnostics()).toMatchObject({
      pendingCount: 2,
      failedCount: 1,
      highestRetryCount: 1,
      lastError: expect.stringContaining('timeout while replaying session'),
    });
    expect(outbox.getDiagnostics().lastErrorAt).toEqual(expect.any(String));
  });

  test('never exposes or replays operations queued by another account', async () => {
    const firstAccount = new SupabaseSyncOutbox('user-1');
    firstAccount.enqueue(makeRichTrustedSessionRecord());

    const secondAccount = new SupabaseSyncOutbox('user-2');
    const service = makeServiceMock();

    expect(secondAccount.getItems()).toEqual([]);
    await expect(secondAccount.flush(service, 'token-2')).resolves.toEqual({
      processed: 0,
      remaining: 0,
    });
    expect(service.recordTrustedGameSession).not.toHaveBeenCalled();

    secondAccount.setOwner('user-1');
    expect(secondAccount.getPendingCount()).toBe(1);
  });

  test('reports what replayed operations earned or lost', async () => {
    const outbox = new SupabaseSyncOutbox('user-1');
    const service = makeServiceMock();
    service.recordTrustedGameSession
      .mockResolvedValueOnce({ balance: 120, level: 2, experience: 2500 })
      .mockRejectedValueOnce(new TrustedProgressionRequestError('Too large.', 413));
    service.unlockTierTrusted.mockResolvedValueOnce({
      balance: 90,
      unlockedTiers: [0, 1],
      unlockedGames: ['runner'],
      achievementIds: ['spender'],
    });
    const callbacks = {
      onSessionRecorded: jest.fn(),
      onSessionRejected: jest.fn(),
      onAchievementsGranted: jest.fn(),
    };

    outbox.enqueue(makeRichTrustedSessionRecord());
    outbox.enqueue(makeRichTrustedSessionRecord({ clientMutationId: 'session-2' }));
    outbox.enqueue({ kind: 'trusted-tier-unlock', payload: { tier: 1 } });
    await outbox.flush(service, 'token', callbacks);

    expect(callbacks.onSessionRecorded).toHaveBeenCalledWith(
      expect.objectContaining({ level: 2 })
    );
    expect(callbacks.onSessionRejected).toHaveBeenCalledWith('Too large.');
    expect(callbacks.onAchievementsGranted).toHaveBeenCalledWith(['spender']);
    expect(outbox.getPendingCount()).toBe(0);
  });

  test('drops legacy player-state writes that would block the queue', () => {
    localStorage.setItem(
      'hacktivate-supabase-sync-outbox-v1',
      JSON.stringify([{ ownerId: 'user-1', id: 'old', kind: 'player-state-sync', payload: {} }])
    );
    expect(new SupabaseSyncOutbox('user-1').getPendingCount()).toBe(0);
  });
});
