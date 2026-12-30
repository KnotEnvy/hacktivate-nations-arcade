// A new player's one free game: granted once, whatever the order of requests.

import { createSupabaseServerClient } from '@/lib/supabase';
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
const mockedClient = jest.mocked(createSupabaseServerClient);
const user = { id: '22222222-2222-2222-2222-222222222222', user_metadata: {} };

type Row = Record<string, unknown>;

/**
 * Tables as rows that filters really apply to, so a conditional update lands
 * only while its condition holds, as it does in Postgres.
 */
const database = (tables: Record<string, Row[]> = {}) => {
  const data: Record<string, Row[]> = {
    profiles: [],
    player_state: [],
    wallets: [],
    challenge_assignments: [],
    achievements: [],
    ...tables,
  };
  const from = (table: string) => {
    const filters: Array<(row: Row) => boolean> = [];
    let change: Row | null = null;
    let insert: Row | null = null;
    let single = false;
    const same = (left: unknown, right: unknown) =>
      Array.isArray(left) && right === '{}' ? left.length === 0 : left === right;
    const run = () => {
      if (insert) {
        const key = table === 'profiles' ? 'id' : 'user_id';
        if (!data[table].some(row => row[key] === insert![key])) data[table].push({ ...insert });
        return { data: null, error: null };
      }
      const rows = data[table].filter(row => filters.every(test => test(row)));
      if (change) rows.forEach(row => Object.assign(row, change));
      const copies = rows.map(row => ({ ...row }));
      return { data: single ? (copies[0] ?? null) : copies, error: null };
    };
    const query = {
      select: () => query,
      eq: (column: string, value: unknown) => {
        filters.push(row => same(row[column], value));
        return query;
      },
      filter: (column: string, _operator: string, value: unknown) => query.eq(column, value),
      gte: () => query,
      in: () => query,
      is: () => query,
      update: (value: Row) => {
        change = value;
        return query;
      },
      upsert: (value: Row) => {
        insert = value;
        return query;
      },
      maybeSingle: () => {
        single = true;
        return query;
      },
      // A tick later, so that two requests interleave their reads and writes.
      then: (resolve: (value: unknown) => unknown, reject?: (error: unknown) => unknown) =>
        new Promise(done => setTimeout(done, 0)).then(run).then(resolve, reject),
    };
    return query;
  };
  const rpc = jest.fn(async () => ({ data: null, error: null }));
  return { from, rpc, data };
};

const send = async (db: ReturnType<typeof database>, body: unknown) => {
  if (typeof globalThis.Request === 'undefined') {
    const edge = await import('next/dist/compiled/@edge-runtime/primitives/fetch');
    Object.assign(globalThis, {
      Request: edge.Request,
      Response: edge.Response,
      Headers: edge.Headers,
    });
  }
  const auth = { auth: { getUser: async () => ({ data: { user }, error: null }) } };
  mockedClient.mockImplementation(options => (options?.useServiceRole ? db : auth) as never);
  const { POST } = await import('@/app/api/arcade/progression/route');
  const response = await POST(
    new Request('http://localhost/api/arcade/progression', {
      method: 'POST',
      headers: { Authorization: 'Bearer token', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  );
  return { status: response.status, body: await response.json() };
};

const choose = (db: ReturnType<typeof database>, gameId: string) =>
  send(db, { action: 'choose-first-game', gameId });

const existing = (player: Row = {}, wallet: Row = {}) =>
  database({
    profiles: [{ id: user.id }],
    player_state: [
      {
        user_id: user.id,
        level: 1,
        experience: 0,
        total_play_time: 0,
        games_played: 0,
        unlocked_tiers: [0],
        unlocked_games: ['runner'],
        settings: {},
        ...player,
      },
    ],
    wallets: [{ user_id: user.id, balance: 0, lifetime_earned: 0, ...wallet }],
  });

describe('the first game', () => {
  beforeEach(() => jest.spyOn(console, 'error').mockImplementation(() => {}));

  test('a new account is made owning nothing', async () => {
    const db = database();
    const { body } = await send(db, { action: 'bootstrap' });
    expect(body.playerState.unlocked_games).toEqual([]);
  });

  test('is granted, and recorded as the free one', async () => {
    const db = database();
    const { status, body } = await choose(db, 'snake');
    expect(status).toBe(200);
    expect(body).toMatchObject({ starter: 'snake', unlockedGames: ['snake'], balance: 0 });
    expect(db.data.player_state[0]).toMatchObject({
      unlocked_games: ['snake'],
      settings: { firstGame: 'snake' },
    });
  });

  test('asking again after a lost reply just succeeds', async () => {
    const db = database();
    await choose(db, 'memory');
    const again = await choose(db, 'memory');
    expect(again.status).toBe(200);
    expect(db.data.player_state[0].unlocked_games).toEqual(['memory']);
  });

  test('cannot be taken a second time', async () => {
    const db = database();
    await choose(db, 'memory');
    const second = await choose(db, 'snake');
    expect(second.status).toBe(409);
    expect(second.body).toMatchObject({ code: 'already_chosen', starter: 'memory' });
    expect(db.data.player_state[0].unlocked_games).toEqual(['memory']);
  });

  test('two requests at once get one game between them', async () => {
    const db = existing({ unlocked_games: [] });
    const answers = await Promise.all([choose(db, 'snake'), choose(db, 'breakout')]);
    expect(answers.map(a => a.status).sort()).toEqual([200, 409]);
    const won = answers.find(a => a.status === 200)!.body.starter;
    expect(db.data.player_state[0].unlocked_games).toEqual([won]);
    expect(answers.find(a => a.status === 409)!.body.starter).toBe(won);
  });

  test.each(['space', 'color-drop', 'not-a-game'])('refuses %s: not a free game', async gameId => {
    const db = database();
    expect((await choose(db, gameId)).status).toBe(400);
    expect(db.data.player_state[0].unlocked_games).toEqual([]);
  });

  test.each([
    ['lists Runner', { unlocked_games: ['runner'] }, {}],
    ['lists nothing but has played', { unlocked_games: [], games_played: 4 }, {}],
    ['has coins', { unlocked_games: [] }, { balance: 300, lifetime_earned: 300 }],
  ])('is not offered to an account that %s', async (_what, player, wallet) => {
    const db = existing(player, wallet);
    const before = JSON.stringify(db.data);
    const { status, body } = await choose(db, 'snake');
    expect(status).toBe(409);
    expect(body.starter).toBe('runner');
    expect(JSON.stringify(db.data)).toBe(before);
  });

  test('a run of a game not chosen is refused and kept', async () => {
    const db = database();
    const { status, body } = await send(db, {
      action: 'record-session',
      gameId: 'runner',
      score: 100,
      pickups: 0,
      timePlayedMs: 30_000,
      metrics: {},
      clientMutationId: 'm1',
    });
    expect(status).toBe(409);
    expect(body.code).toBe('not_unlocked');
  });

  test('no daily task names a game before one is owned', async () => {
    const db = database();
    const { body } = await send(db, { action: 'daily-challenges' });
    expect(body.challenges).toEqual([]);
    expect(db.rpc).not.toHaveBeenCalled();
  });
});
