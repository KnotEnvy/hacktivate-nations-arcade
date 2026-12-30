import { createSupabaseServerClient } from '@/lib/supabase';
import { createDailyChallengeId, getDailyChallengeExpiresAt } from '@/lib/challenges';
import { TextDecoder, TextEncoder } from 'util';
import { ReadableStream, TransformStream, WritableStream } from 'stream/web';

Object.assign(globalThis, {
  TextEncoder,
  TextDecoder,
  ReadableStream,
  TransformStream,
  WritableStream,
});

jest.mock('@/lib/supabase', () => ({
  createSupabaseServerClient: jest.fn(),
}));

const mockedCreateSupabaseServerClient = jest.mocked(createSupabaseServerClient);

const user = {
  id: '11111111-1111-1111-1111-111111111111',
  email: 'player@example.com',
  user_metadata: {},
};

const today = new Date().toISOString().slice(0, 10);
const dayFromNow = (days: number) =>
  new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

const challengeRow = (templateId: string, overrides: Record<string, unknown> = {}) => {
  const id = createDailyChallengeId(today, templateId);
  return {
    challenge_id: id,
    type: 'daily',
    progress: 0,
    target: 5000,
    completed_at: null,
    expires_at: getDailyChallengeExpiresAt(id),
    ...overrides,
  };
};

type DbError = { message: string; code?: string };
type RpcResult = { data?: unknown; error?: DbError | null };

interface FakeOptions {
  playerState?: Record<string, unknown>;
  wallet?: Record<string, unknown>;
  challengeRows?: unknown[];
  achievementRows?: unknown[];
  /** Answers per function, used in order; the last one repeats. */
  rpc?: Record<string, RpcResult[]>;
  readError?: { table: string; error: DbError };
}

const MIGRATION_007 = ['assign_daily_challenges', 'commit_arcade_session_checked'];

/** The calls that record a run, in order. */
const commits = (database: ReturnType<typeof createFakeDatabase>) =>
  database.rpc.mock.calls.filter(([name]) => name.startsWith('commit_'));

const createFakeDatabase = (options: FakeOptions = {}) => {
  const rows: Record<string, unknown> = {
    profiles: { id: user.id, username: 'Player', avatar: null },
    player_state: {
      user_id: user.id,
      level: 1,
      experience: 0,
      total_play_time: 0,
      games_played: 0,
      unlocked_tiers: [0],
      unlocked_games: ['runner'],
      stats: {},
      settings: {},
      ...options.playerState,
    },
    wallets: { user_id: user.id, balance: 10, lifetime_earned: 10, ...options.wallet },
    challenge_assignments: options.challengeRows ?? [],
    achievements: options.achievementRows ?? [],
  };
  const writes: Array<{ table: string; rows: unknown }> = [];

  const from = jest.fn((table: string) => {
    let single = false;
    const query = {
      select: () => query,
      eq: () => query,
      gte: () => query,
      in: () => query,
      is: () => query,
      update: (value: unknown) => {
        writes.push({ table, rows: value });
        return query;
      },
      maybeSingle: () => {
        single = true;
        return query;
      },
      upsert: (value: unknown) => {
        writes.push({ table, rows: value });
        return query;
      },
      then: (resolve: (value: unknown) => unknown) => {
        const failed = options.readError?.table === table;
        const data = rows[table];
        return Promise.resolve(
          resolve({
            data: failed ? null : single && Array.isArray(data) ? (data[0] ?? null) : data,
            error: failed ? options.readError?.error : null,
          })
        );
      },
    };
    return query;
  });

  const calls: Record<string, number> = {};
  const rpc = jest.fn<Promise<RpcResult>, [string, Record<string, unknown>]>(async name => {
    // Unless a test says otherwise, migration 007 is not applied.
    if (!options.rpc?.[name] && MIGRATION_007.includes(name)) {
      return { data: null, error: { message: 'Could not find the function', code: 'PGRST202' } };
    }
    const answers = options.rpc?.[name] ?? [];
    const index = Math.min(calls[name] ?? 0, answers.length - 1);
    calls[name] = (calls[name] ?? 0) + 1;
    return { data: null, error: null, ...answers[index] };
  });

  return { from, rpc, writes };
};

const committed = (overrides: Record<string, unknown> = {}) => ({
  data: {
    status: 'committed',
    balance: 125,
    level: 2,
    experience: 2100,
    achievementIds: ['first_jump'],
    challengeRewards: [],
    bonusCoins: 0,
    ...overrides,
  },
});

const ensureEdgeRuntimeFetchGlobals = async () => {
  if (typeof globalThis.Request !== 'undefined') return;
  const edge = await import('next/dist/compiled/@edge-runtime/primitives/fetch');
  Object.assign(globalThis, {
    Request: edge.Request,
    Response: edge.Response,
    Headers: edge.Headers,
  });
};

const send = async (
  body: unknown,
  database = createFakeDatabase(),
  headers: Record<string, string> = { Authorization: 'Bearer token-123' }
) => {
  await ensureEdgeRuntimeFetchGlobals();
  const authClient = {
    auth: { getUser: jest.fn().mockResolvedValue({ data: { user }, error: null }) },
  };
  mockedCreateSupabaseServerClient.mockImplementation(
    options => (options?.useServiceRole ? database : authClient) as never
  );
  const { POST } = await import('@/app/api/arcade/progression/route');
  const response = await POST(
    new Request('http://localhost/api/arcade/progression', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
  );
  return { status: response.status, body: await response.json(), database };
};

const run = (overrides: Record<string, unknown> = {}) => ({
  action: 'record-session',
  gameId: 'runner',
  score: 6000,
  pickups: 5,
  timePlayedMs: 90000,
  metrics: { jumps: 3 },
  clientMutationId: 'mut-1',
  ...overrides,
});

describe('POST /api/arcade/progression', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  describe('requests', () => {
    test('refuse malformed earnings before writing anything', async () => {
      const { status, database } = await send(run({ earnings: [['a', 50, 10, 0, 0]] }));
      expect(status).toBe(400);
      expect(commits(database)).toEqual([]);
    });

    test('need a bearer token', async () => {
      const result = await send(run(), createFakeDatabase(), {});
      expect(result.status).toBe(401);
      expect(result.database.from).not.toHaveBeenCalled();
    });

    test.each([
      ['invalid JSON', '{"action":'],
      ['an array', []],
      ['null', 'null'],
      ['an unknown action', { action: 'give-me-coins' }],
      ['a numeric game id', run({ gameId: 7 })],
      ['a string score', run({ score: '6000' })],
      ['an unregistered game', run({ gameId: 'nope' })],
      ['a missing mutation id', run({ clientMutationId: undefined })],
      ['a huge mutation id', run({ clientMutationId: 'x'.repeat(200) })],
      ['array metrics', run({ metrics: [1, 2] })],
      ['a string metric', run({ metrics: { jumps: '3' } })],
      ['a prototype metric key', '{"action":"record-session","gameId":"runner","score":1,"pickups":0,"clientMutationId":"m","metrics":{"__proto__":1}}'],
      ['a constructor metric key', run({ metrics: { constructor: 1 } })],
      ['too many metrics', run({ metrics: Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`m${i}`, 1])) })],
      ['non-list achievements', { action: 'claim-achievements', achievementIds: 'all' }],
      ['non-list challenges', { action: 'sync-challenges', challenges: {} }],
      ['a null challenge', { action: 'sync-challenges', challenges: [null] }],
      ['a fractional tier', { action: 'unlock-tier', tier: 1.5 }],
      ['an object game id', { action: 'unlock-game', gameId: {} }],
      ['a negative price', { action: 'unlock-game', gameId: 'memory', expectedCost: -1 }],
    ])('are refused before any write: %s', async (_name, body) => {
      const result = await send(body);
      expect(result.status).toBe(400);
      expect(result.database.from).not.toHaveBeenCalled();
      expect(result.database.rpc).not.toHaveBeenCalled();
    });

    test('are refused when too large, counted in bytes', async () => {
      // 12,000 characters, 36,000 bytes.
      const result = await send(run({ note: '€'.repeat(12000) }));
      expect(result.status).toBe(413);
      expect(result.database.from).not.toHaveBeenCalled();
    });

    test('cannot claim achievements directly', async () => {
      const result = await send({ action: 'claim-achievements', achievementIds: ['first_jump'] });
      expect(result.status).toBe(409);
      expect(result.database.rpc).not.toHaveBeenCalled();
    });
  });

  describe('database failures', () => {
    test('are not described to the browser', async () => {
      const database = createFakeDatabase({
        rpc: { commit_arcade_session: [{ error: { message: 'relation secret_table does not exist', code: '42P01' } }] },
      });
      const result = await send(run(), database);
      expect(result.status).toBe(500);
      expect(JSON.stringify(result.body)).not.toContain('secret_table');
    });

    test('never overwrite a row that could not be read', async () => {
      const database = createFakeDatabase({
        readError: { table: 'wallets', error: { message: 'timeout' } },
      });
      const result = await send({ action: 'bootstrap' }, database);
      expect(result.status).toBe(500);
      expect(database.writes.filter(write => write.table === 'wallets')).toEqual([]);
    });
  });

  describe('record-session', () => {
    test('computes XP, achievement rewards and challenge payouts on the server', async () => {
      const row = challengeRow('cross_high_scorer');
      const database = createFakeDatabase({
        challengeRows: [row],
        rpc: {
          commit_arcade_session: [
            committed({ challengeRewards: [{ challengeId: row.challenge_id, reward: 200 }] }),
          ],
        },
      });
      const result = await send(run({ level: 35, experience: 999999 }), database);

      expect(result.status).toBe(200);
      const [name, args] = commits(database)[0];
      expect(name).toBe('commit_arcade_session');
      // 6000 / 100 + 5 pickups * 10 coins; XP = coins + 240 a minute, at most twice the coins.
      const coins = Number(args._reward);
      expect(args).toMatchObject({
        _user_id: user.id,
        _mutation_id: 'mut-1',
        _expected_games_played: 0,
        _play_seconds: 90,
        _level: 1,
        _experience: coins + Math.min(360, 2 * coins),
        _achievements: expect.arrayContaining([{ id: 'first_jump', reward: 50 }]),
        _challenges: [{ challengeId: row.challenge_id, progress: 5000, payout: 200 }],
      });
      expect(args._settings).toMatchObject({ playDays: { lastPlayDay: today, streak: 1 } });
      expect(result.body).toMatchObject({
        balance: 125,
        level: 2,
        experience: 2100,
        rewardAwarded: args._reward,
        challenges: [{ challengeId: row.challenge_id, progress: 5000, completed: true }],
        challengeRewards: [{ challengeId: row.challenge_id, title: 'High Scorer', reward: 200 }],
      });
    });

    test('only moves a game challenge on that game, but keeps paying a finished one', async () => {
      const database = createFakeDatabase({
        challengeRows: [challengeRow('speedracer_distance_haul')],
        rpc: { commit_arcade_session: [committed()] },
      });
      await send(run({ metrics: { distance: 9000 } }), database);
      expect(commits(database)[0][1]._challenges).toEqual([
        expect.objectContaining({ progress: 0 }),
      ]);
    });

    test('unlocks the seven-day streak achievement', async () => {
      const database = createFakeDatabase({
        playerState: { settings: { playDays: { lastPlayDay: dayFromNow(-1), streak: 6 } } },
        rpc: { commit_arcade_session: [committed()] },
      });
      await send(run(), database);
      const ids = (commits(database)[0][1]._achievements as Array<{ id: string }>).map(a => a.id);
      expect(ids).toContain('daily_player');
    });

    test('reports a replay as already recorded', async () => {
      const database = createFakeDatabase({
        rpc: { commit_arcade_session: [{ data: { status: 'duplicate', balance: 10, level: 3, experience: 4000 } }] },
      });
      const result = await send(run(), database);
      expect(result.body).toMatchObject({
        duplicate: true,
        rewardAwarded: 0,
        balance: 10,
        level: 3,
        achievementIds: [],
        challenges: [],
        challengeRewards: [],
      });
    });

    test('recomputes after a conflicting run and gives up eventually', async () => {
      const retried = createFakeDatabase({
        rpc: { commit_arcade_session: [{ data: { status: 'conflict' } }, committed()] },
      });
      expect((await send(run(), retried)).status).toBe(200);
      expect(commits(retried)).toHaveLength(2);

      const stuck = createFakeDatabase({
        rpc: { commit_arcade_session: [{ data: { status: 'conflict' } }] },
      });
      expect((await send(run(), stuck)).status).toBe(503);
    });

    test('asks a flood of runs to wait', async () => {
      const database = createFakeDatabase({
        rpc: { commit_arcade_session: [{ data: { status: 'rate_limited' } }] },
      });
      expect((await send(run(), database)).status).toBe(429);
    });

    test.each([
      [900, 'live'],
      [15 * 60 * 1000, 'late'],
    ])('labels a score held for %i ms as %s', async (queuedMs, arrival) => {
      const database = createFakeDatabase({ rpc: { commit_arcade_session_checked: [committed()] } });
      expect((await send(run({ queuedMs }), database)).status).toBe(200);
      expect(commits(database)).toEqual([
        ['commit_arcade_session_checked', expect.objectContaining({ _arrival: arrival })],
      ]);
    });

    test('saves a run the same way before migration 007 is applied', async () => {
      const database = createFakeDatabase({ rpc: { commit_arcade_session: [committed()] } });
      expect((await send(run({ queuedMs: 0 }), database)).status).toBe(200);
      expect(commits(database).map(([name]) => name)).toEqual([
        'commit_arcade_session_checked',
        'commit_arcade_session',
      ]);
      expect(commits(database)[1][1]).not.toHaveProperty('_arrival');
      expect(console.error).toHaveBeenCalledWith(expect.stringMatching(/ACTION NEEDED.*007/));
    });

    test('still saves runs before migration 005 is applied', async () => {
      const database = createFakeDatabase({
        playerState: { settings: { processedSessionMutationIds: ['earlier'], theme: 'dark' } },
        rpc: {
          commit_arcade_session: [{ error: { message: 'Could not find the function', code: 'PGRST202' } }],
          commit_trusted_game_session: [
            { data: [{ balance: 125, reward_awarded: 115, duplicate: false, achievement_ids: ['first_jump'] }] },
          ],
        },
      });
      const result = await send(run(), database);

      expect(result.status).toBe(200);
      expect(result.body).toEqual({
        balance: 125,
        rewardAwarded: 115,
        duplicate: false,
        achievementIds: ['first_jump'],
        rewardsHeld: true,
        diagnostics: { challengeUpdatesApplied: 0, mutationId: 'mut-1' },
      });
      // Nothing it could not pay is dropped, and the owner is told.
      const trusted = commits(database)[1][1];
      const { heldRewards } = trusted._next_settings as {
        heldRewards: { coins: number; experience: number };
      };
      const coins = Number(trusted._reward_awarded);
      expect(heldRewards.coins).toBeGreaterThanOrEqual(50);
      expect(heldRewards.experience).toBe(coins + Math.min(360, 2 * coins));
      expect(console.error).toHaveBeenCalledWith(expect.stringContaining('ACTION NEEDED'));
      expect(trusted).toMatchObject({
        _client_mutation_id: 'mut-1',
        _next_games_played: 1,
        // The old function appends the new id itself; earlier ids must survive.
        _next_settings: expect.objectContaining({
          processedSessionMutationIds: ['earlier'],
          theme: 'dark',
        }),
      });
    });
  });

  test('the first run after migration 005 pays what was held, once', async () => {
    const yesterday = createDailyChallengeId(dayFromNow(-1), 'cross_high_scorer');
    const now = createDailyChallengeId(today, 'cross_high_scorer');
    const heldRewards = {
      coins: 80,
      experience: 1000,
      challenges: [
        { challengeId: yesterday, reward: 200 },
        // 005 pays today's by itself.
        { challengeId: now, reward: 200 },
      ],
    };
    const database = createFakeDatabase({
      playerState: { settings: { heldRewards } },
      rpc: { commit_arcade_session: [committed()] },
    });
    await send(run(), database);
    const args = commits(database)[0][1];
    expect(args._bonus_coins).toBe(280);
    const coins = Number(args._reward);
    expect(args._experience).toBe(1000 + coins + Math.min(360, 2 * coins));
    expect(args._settings).toMatchObject({ heldRewards: null });
  });

  describe('challenges', () => {
    const synced = (templateId: string, day = today) => ({
      challengeId: createDailyChallengeId(day, templateId),
      progress: 999,
      completed: true,
    });

    test.each([
      ['today', today],
      ['a future day', dayFromNow(5)],
    ])('sent by an older page for %s are accepted and not stored', async (_name, day) => {
      const result = await send({ action: 'sync-challenges', challenges: [synced('cross_high_scorer', day)] });
      expect(result.status).toBe(200);
      expect(result.body).toEqual({ synced: 0 });
      expect(result.database.writes.filter(write => write.table === 'challenge_assignments')).toEqual([]);
      expect(result.database.rpc).not.toHaveBeenCalled();
    });

    test('with an impossible date are still refused', async () => {
      const result = await send({ action: 'sync-challenges', challenges: [synced('cross_high_scorer', '2026-99-01')] });
      expect(result.status).toBe(400);
      expect(result.database.writes).toEqual([]);
    });

    const claim = {
      action: 'claim-challenge',
      challengeId: createDailyChallengeId(today, 'cross_high_scorer'),
      progress: 5000,
    };

    test('cannot be claimed early', async () => {
      const database = createFakeDatabase({ challengeRows: [challengeRow('cross_high_scorer')] });
      expect((await send(claim, database)).status).toBe(409);
      expect(database.rpc).not.toHaveBeenCalled();
    });

    test('are claimed through the database function', async () => {
      const database = createFakeDatabase({
        challengeRows: [challengeRow('cross_high_scorer', { progress: 5000 })],
        rpc: {
          claim_trusted_challenge: [{ data: [{ balance: 210, reward_awarded: 200, already_claimed: false }] }],
        },
      });
      expect((await send(claim, database)).body).toEqual({
        balance: 210,
        rewardAwarded: 200,
        alreadyClaimed: false,
      });
    });
  });

  describe('unlocks', () => {
    const unlock = { action: 'unlock-game', gameId: 'memory' };
    const purchased = {
      data: [{ balance: 500, unlocked_tiers: [0], unlocked_games: ['runner', 'snake', 'memory'] }],
    };

    test('pay the achievement they reach', async () => {
      const database = createFakeDatabase({
        wallet: { balance: 5000 },
        rpc: {
          apply_trusted_unlock_purchase: [purchased],
          grant_arcade_achievements: [{ data: { achievementIds: ['spender'], balance: 650 } }],
        },
      });
      const result = await send(unlock, database);
      expect(result.body).toMatchObject({ balance: 650, achievementIds: ['spender'] });
    });

    test.each([
      ['game', { ...unlock, expectedCost: 1 }, 200],
      ['tier', { action: 'unlock-tier', tier: 1, expectedCost: 1 }, 2000],
    ])('refuse a %s at a price the player did not see', async (_kind, body, cost) => {
      const database = createFakeDatabase({
        wallet: { balance: 50000 },
        playerState: { unlocked_games: ['runner', 'snake'] },
        rpc: {
          apply_trusted_unlock_purchase: [purchased],
          grant_arcade_achievements: [{ data: { achievementIds: [], balance: 500 } }],
        },
      });
      const result = await send(body, database);
      expect(result.status).toBe(409);
      expect(result.body).toMatchObject({ code: 'price_changed', cost });
      expect(database.rpc).not.toHaveBeenCalled();

      expect((await send({ ...body, expectedCost: cost }, database)).status).toBe(200);
      expect(database.rpc.mock.calls[0][1]._cost).toBe(cost);
    });

    test.each([
      ['Insufficient balance.', 'P0001', 409],
      ['column reference "unlocked_tiers" is ambiguous', '42702', 409],
      ['Unlock state changed concurrently.', 'P0001', 503],
      ['connection reset', '08006', 500],
    ])('answer "%s" with a status the outbox understands', async (message, code, status) => {
      const database = createFakeDatabase({
        wallet: { balance: 5000 },
        rpc: { apply_trusted_unlock_purchase: [{ error: { message, code } }] },
      });
      const result = await send(unlock, database);
      expect(result.status).toBe(status);
      expect(JSON.stringify(result.body)).not.toContain('ambiguous');
    });
  });
});
