/**
 * Daily challenges a player can finish, and sessions that make sense, proven
 * through the route with a database that remembers what was written.
 */
import { createSupabaseServerClient } from '@/lib/supabase';
import {
  createDailyChallengeId,
  getChallengeTemplate,
  getDailyChallengeExpiresAt,
} from '@/lib/challenges';
import { TextDecoder, TextEncoder } from 'util';
import { ReadableStream, TransformStream, WritableStream } from 'stream/web';

Object.assign(globalThis, {
  TextEncoder,
  TextDecoder,
  ReadableStream,
  TransformStream,
  WritableStream,
});

jest.mock('@/lib/supabase', () => ({ createSupabaseServerClient: jest.fn() }));

type Row = Record<string, unknown>;

const USER = '11111111-1111-1111-1111-111111111111';
const today = () => new Date().toISOString().slice(0, 10);
const MISSING = { code: 'PGRST202', message: 'Could not find the function' };

/** Enough of PostgREST to hold rows across requests. */
const createDatabase = (player: Row = {}, challenges: Row[] = []) => {
  const tables: Record<string, Row[]> = {
    profiles: [{ id: USER, username: 'Player', avatar: null }],
    player_state: [
      {
        user_id: USER,
        level: 1,
        experience: 0,
        total_play_time: 0,
        games_played: 0,
        unlocked_tiers: [0],
        unlocked_games: ['runner'],
        stats: {},
        settings: {},
        ...player,
      },
    ],
    wallets: [{ user_id: USER, balance: 0, lifetime_earned: 0 }],
    challenge_assignments: challenges,
    achievements: [],
  };

  const from = jest.fn((table: string) => {
    const filters: Array<(row: Row) => boolean> = [];
    let single = false;
    let patch: Row | null = null;
    let added: Row[] | null = null;
    const query = {
      select: () => query,
      eq: (key: string, value: unknown) => {
        filters.push(row => row[key] === undefined || row[key] === value);
        return query;
      },
      gte: (key: string, value: string) => {
        filters.push(row => Date.parse(String(row[key])) >= Date.parse(value));
        return query;
      },
      in: (key: string, values: unknown[]) => {
        filters.push(row => values.includes(row[key]));
        return query;
      },
      is: (key: string, value: unknown) => {
        filters.push(row => (row[key] ?? null) === value);
        return query;
      },
      maybeSingle: () => {
        single = true;
        return query;
      },
      upsert: (value: Row | Row[]) => {
        added = Array.isArray(value) ? value : [value];
        return query;
      },
      update: (value: Row) => {
        patch = value;
        return query;
      },
      then: (resolve: (value: unknown) => unknown) => {
        const rows = tables[table];
        if (added) {
          for (const row of added) {
            if (!rows.some(r => r.user_id === row.user_id && r.challenge_id === row.challenge_id)) {
              rows.push({ ...row });
            }
          }
          return Promise.resolve(resolve({ data: null, error: null }));
        }
        const matched = rows.filter(row => filters.every(test => test(row)));
        if (patch) matched.forEach(row => Object.assign(row, patch));
        const data = single ? (matched[0] ?? null) : matched.map(row => ({ ...row }));
        return Promise.resolve(resolve({ data, error: null }));
      },
    };
    return query;
  });

  const rpc = jest.fn(async (name: string, args: Row): Promise<{ data: unknown; error: unknown }> => {
    if (name === 'commit_arcade_session') {
      return {
        data: { status: 'committed', balance: 1, level: 1, experience: 0, achievementIds: [] },
        error: null,
      };
    }
    void args;
    return { data: null, error: MISSING };
  });

  return { from, rpc, tables };
};

type Database = ReturnType<typeof createDatabase>;

const send = async (body: Row, database: Database) => {
  if (typeof globalThis.Request === 'undefined') {
    const edge = await import('next/dist/compiled/@edge-runtime/primitives/fetch');
    Object.assign(globalThis, {
      Request: edge.Request,
      Response: edge.Response,
      Headers: edge.Headers,
    });
  }
  const authClient = {
    auth: {
      getUser: jest.fn().mockResolvedValue({ data: { user: { id: USER } }, error: null }),
    },
  };
  jest
    .mocked(createSupabaseServerClient)
    .mockImplementation(options => (options?.useServiceRole ? database : authClient) as never);
  const { POST } = await import('@/app/api/arcade/progression/route');
  const response = await POST(
    new Request('http://localhost/api/arcade/progression', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer token' },
      body: JSON.stringify(body),
    })
  );
  return { status: response.status, body: await response.json() };
};

const run = (overrides: Row = {}): Row => ({
  action: 'record-session',
  gameId: 'runner',
  score: 900,
  pickups: 20,
  timePlayedMs: 60_000,
  metrics: { distance: 800 },
  clientMutationId: 'mut-1',
  ...overrides,
});

const assignment = (templateId: string, overrides: Row = {}): Row => {
  const id = createDailyChallengeId(today(), templateId);
  const template = getChallengeTemplate(id)!;
  return {
    user_id: USER,
    challenge_id: id,
    title: template.title,
    description: template.description,
    type: 'daily',
    game_id: template.gameId ?? null,
    target: template.target,
    progress: 0,
    reward: template.reward,
    completed_at: null,
    expires_at: getDailyChallengeExpiresAt(id),
    ...overrides,
  };
};

const gamesOf = (rows: Row[]) => rows.map(row => getChallengeTemplate(String(row.challenge_id))?.gameId);
const idsOf = (rows: Row[]) => rows.map(row => String(row.challenge_id)).sort();

beforeEach(() => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
});

describe('the daily set', () => {
  const ask = (database: Database) => send({ action: 'daily-challenges' }, database);

  test('is three different tasks a Runner-only account can do', async () => {
    const database = createDatabase();
    const result = await ask(database);

    expect(result.status).toBe(200);
    expect(result.body.challenges).toHaveLength(3);
    expect(new Set(idsOf(result.body.challenges)).size).toBe(3);
    for (const game of gamesOf(result.body.challenges)) {
      expect([undefined, 'runner']).toContain(game);
    }
  });

  test('is the same for two first logins at once, and stays all day', async () => {
    const database = createDatabase({ unlocked_games: ['runner', 'snake', 'memory', 'bubble'] });
    const [first, second] = await Promise.all([ask(database), ask(database)]);
    expect(idsOf(first.body.challenges)).toEqual(idsOf(second.body.challenges));
    expect(database.tables.challenge_assignments).toHaveLength(3);

    database.tables.player_state[0].unlocked_games = ['runner', 'snake', 'memory', 'bubble', 'space'];
    const later = await ask(database);
    expect(idsOf(later.body.challenges)).toEqual(idsOf(first.body.challenges));
  });

  test('keeps progress earned today and swaps out only untouched tasks for games not owned', async () => {
    const database = createDatabase({}, [
      assignment('cross_daily_grind', { progress: 2 }),
      assignment('speedracer_distance_haul'),
      assignment('runner_marathon', { progress: 700 }),
    ]);
    const result = await ask(database);

    const byId = new Map<string, Row>(
      result.body.challenges.map((row: Row) => [String(row.challenge_id), row])
    );
    expect(result.body.challenges).toHaveLength(3);
    expect(byId.get(createDailyChallengeId(today(), 'cross_daily_grind'))?.progress).toBe(2);
    expect(byId.get(createDailyChallengeId(today(), 'runner_marathon'))?.progress).toBe(700);
    expect(byId.has(createDailyChallengeId(today(), 'speedracer_distance_haul'))).toBe(false);
    // Nothing is deleted.
    expect(database.tables.challenge_assignments).toHaveLength(4);
  });

  test('never returns a swapped-out task, even to a clock that is behind', async () => {
    const soon = new Date(Date.parse(String(assignment('runner_marathon').expires_at)) - 1);
    const database = createDatabase({}, [
      assignment('speedracer_distance_haul', { expires_at: soon.toISOString() }),
    ]);
    const result = await ask(database);

    expect(result.body.challenges).toHaveLength(3);
    expect(gamesOf(result.body.challenges)).not.toContain('speed-racer');
  });

  test('never stores tasks a browser chose', async () => {
    const database = createDatabase();
    const result = await send(
      {
        action: 'sync-challenges',
        challenges: [
          { challengeId: createDailyChallengeId(today(), 'cross_coin_hunter'), progress: 0 },
        ],
      },
      database
    );

    expect(result.status).toBe(200);
    expect(result.body).toEqual({ synced: 0 });
    expect(database.tables.challenge_assignments).toEqual([]);
  });

  test('is assigned before a run is counted when the day has none yet', async () => {
    const database = createDatabase();
    await send(run(), database);
    expect(database.tables.challenge_assignments).toHaveLength(3);
  });
});

describe('a session that makes sense', () => {
  const committed = (database: Database) =>
    database.rpc.mock.calls.filter(([name]) => name.startsWith('commit'));

  test('is refused plainly for a game the account does not own', async () => {
    const database = createDatabase();
    const result = await send(run({ gameId: 'speed-racer', metrics: {} }), database);

    expect(result.status).toBe(409);
    expect(result.body.error).toMatch(/Coastline Turbo.*unlocked/i);
    expect(committed(database)).toEqual([]);
  });

  test('is refused when there are more pickups than the time allows', async () => {
    const database = createDatabase();
    const result = await send(run({ pickups: 5000, timePlayedMs: 10_000 }), database);

    expect(result.status).toBe(400);
    expect(result.body.error).toMatch(/pickups/);
    expect(database.from).not.toHaveBeenCalled();
  });

  test('is refused when its own numbers disagree', async () => {
    const database = createDatabase();
    const result = await send(run({ metrics: { max_combo: 400 } }), database);

    expect(result.status).toBe(400);
    expect(result.body.error).toMatch(/max_combo/);
  });

  test('does not count metrics its game never reports', async () => {
    const database = createDatabase({ unlocked_games: ['runner', 'snake'] });
    const result = await send(
      run({ gameId: 'snake', metrics: { distance: 999_999, max_length: 9 } }),
      database
    );

    expect(result.status).toBe(200);
    expect(committed(database)[0][1]._stats).toMatchObject({ totalDistance: 0 });
  });
});
