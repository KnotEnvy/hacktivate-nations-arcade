/**
 * A run can arrive long after it was played, from a receipt the browser kept.
 * It counts toward the day it was played on, or the player is told it did not.
 */
import { createSupabaseServerClient } from '@/lib/supabase';
import {
  createDailyChallengeId,
  getChallengeTemplate,
  getDailyChallengeExpiresAt,
  getDayKey,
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
const DAY_MS = 24 * 60 * 60 * 1000;
const midnight = () => Math.floor(Date.now() / DAY_MS) * DAY_MS;
const today = () => getDayKey();
const yesterday = () => getDayKey(new Date(Date.now() - DAY_MS));

/** How long the browser held a run finished at 11 pm yesterday. */
const sinceLastNight = () => Date.now() - midnight() + 60 * 60 * 1000;
/** And one finished earlier today. */
const sinceThisMorning = () => Math.floor((Date.now() - midnight()) / 2);

const assignment = (day: string, templateId: string, overrides: Row = {}): Row => {
  const id = createDailyChallengeId(day, templateId);
  const template = getChallengeTemplate(id)!;
  return {
    user_id: USER,
    challenge_id: id,
    type: 'daily',
    game_id: template.gameId ?? null,
    target: template.target,
    progress: 0,
    completed_at: null,
    expires_at: getDailyChallengeExpiresAt(id),
    ...overrides,
  };
};

const day = (date: string, done = false) =>
  ['cross_high_scorer', 'cross_daily_grind', 'runner_marathon'].map(templateId =>
    assignment(
      date,
      templateId,
      done
        ? { progress: getChallengeTemplate(createDailyChallengeId(date, templateId))!.target, completed_at: 'x' }
        : {}
    )
  );

const createDatabase = (challenges: Row[], unlocked = ['runner']) => {
  const player: Row = {
    user_id: USER,
    level: 1,
    experience: 0,
    total_play_time: 0,
    games_played: 0,
    unlocked_tiers: [0],
    unlocked_games: unlocked,
    stats: {},
    settings: {},
  };
  const tables: Record<string, Row[]> = {
    profiles: [{ id: USER, username: 'Player', avatar: null }],
    player_state: [player],
    wallets: [{ user_id: USER, balance: 0, lifetime_earned: 0 }],
    challenge_assignments: challenges,
    achievements: [],
  };
  const from = (table: string) => {
    let since = 0;
    let single = false;
    const query = {
      select: () => query,
      eq: () => query,
      gte: (key: string, value: string) => {
        since = Date.parse(value);
        return query;
      },
      upsert: () => query,
      update: () => query,
      in: () => query,
      is: () => query,
      maybeSingle: () => {
        single = true;
        return query;
      },
      then: (resolve: (value: unknown) => unknown) => {
        const rows = tables[table].filter(
          row => !since || Date.parse(String(row.expires_at)) >= since
        );
        return Promise.resolve(resolve({ data: single ? rows[0] : rows, error: null }));
      },
    };
    return query;
  };
  const rpc = jest.fn(async (name: string, args: Row) => {
    void args;
    return name === 'commit_arcade_session'
      ? { data: { status: 'committed', balance: 1, level: 1, experience: 0 }, error: null }
      : { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } };
  });
  return { from, rpc, tables, player };
};

type Database = ReturnType<typeof createDatabase>;

const send = async (database: Database, overrides: Row = {}) => {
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
      body: JSON.stringify({
        action: 'record-session',
        gameId: 'runner',
        score: 6000,
        pickups: 20,
        timePlayedMs: 60_000,
        metrics: { distance: 800 },
        clientMutationId: 'mut-1',
        ...overrides,
      }),
    })
  );
  return { status: response.status, body: await response.json() };
};

const committed = (database: Database) =>
  database.rpc.mock.calls.find(([name]) => name === 'commit_arcade_session')![1];
const progress = (database: Database) =>
  (committed(database)._challenges as Array<{ progress: number }>).map(c => c.progress);

beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => {}));

describe('a run that arrives late', () => {
  test('from an earlier day is paid, moves none of today’s tasks, and says so', async () => {
    const database = createDatabase([...day(yesterday()), ...day(today())]);
    const result = await send(database, { queuedMs: sinceLastNight() });

    expect(result.status).toBe(200);
    expect(result.body.challengesClosed).toBe(true);
    expect(committed(database)._reward).toBeGreaterThan(0);
    expect(progress(database)).toEqual([0, 0, 0]);
  });

  test('from earlier today counts as usual', async () => {
    const database = createDatabase(day(today()));
    const result = await send(database, { queuedMs: sinceThisMorning() });

    expect(result.status).toBe(200);
    expect(result.body.challengesClosed).toBeUndefined();
    expect(progress(database)).toEqual([5000, 1, 800]);
  });

  test('from an earlier day keeps the coin bonus that day had earned', async () => {
    const plain = createDatabase([...day(yesterday()), ...day(today())]);
    await send(plain, { queuedMs: sinceLastNight() });
    // A task swapped out that day, after the run, does not hold the bonus back.
    const swapped = assignment(yesterday(), 'speedracer_distance_haul', {
      expires_at: new Date(midnight() - 30 * 60 * 1000).toISOString(),
    });
    const bonus = createDatabase([...day(yesterday(), true), swapped, ...day(today())]);
    await send(bonus, { queuedMs: sinceLastNight() });
    // Today's bonus is not yesterday's run's.
    const todays = createDatabase([...day(yesterday()), ...day(today(), true)]);
    await send(todays, { queuedMs: sinceLastNight() });

    const reward = Number(committed(plain)._reward);
    expect(committed(bonus)._reward).toBe(Math.floor(reward * 1.5));
    expect(committed(todays)._reward).toBe(reward);
  });

  test('for a game whose unlock arrives after it is named, then accepted', async () => {
    const database = createDatabase(day(today()));
    const run = { gameId: 'speed-racer', metrics: {}, queuedMs: sinceThisMorning() };

    const early = await send(database, run);
    expect(early.status).toBe(409);
    expect(early.body.code).toBe('not_unlocked');

    database.player.unlocked_games = ['runner', 'speed-racer'];
    expect((await send(database, run)).status).toBe(200);
  });
});
