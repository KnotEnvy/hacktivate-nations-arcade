// The public boards stay behind their switch; a player's own bests do not.

import { createSupabaseServerClient } from '@/lib/supabase';
import { TextDecoder, TextEncoder } from 'util';
import { ReadableStream, TransformStream, WritableStream } from 'stream/web';
import { periodStartFor } from '../periods';

Object.assign(globalThis, {
  TextEncoder,
  TextDecoder,
  ReadableStream,
  TransformStream,
  WritableStream,
});

jest.mock('@/lib/supabase', () => ({ createSupabaseServerClient: jest.fn() }));
const mockedClient = jest.mocked(createSupabaseServerClient);

const tables: Record<string, unknown> = {
  player_state: { settings: { bestScoresByGame: { snake: 40, memory: 900, bogus: 5 } } },
  leaderboard_scores: [
    { game_id: 'snake', score: 380 },
    { game_id: 'runner', score: 1420 },
    { game_id: 'snake', score: 12 },
  ],
  leaderboards_view: [{ id: '1', game_id: 'snake', score: 999 }],
};
const asked: string[] = [];
const from = (table: string) => {
  asked.push(table);
  const query = {
    select: () => query,
    eq: () => query,
    order: () => query,
    limit: () => query,
    maybeSingle: () => query,
    then: (resolve: (value: unknown) => unknown) =>
      Promise.resolve(resolve({ data: tables[table], error: null })),
  };
  return query;
};

const get = async (search = '', token = 'token') => {
  if (typeof globalThis.Request === 'undefined') {
    const edge = await import('next/dist/compiled/@edge-runtime/primitives/fetch');
    Object.assign(globalThis, {
      Request: edge.Request,
      Response: edge.Response,
      Headers: edge.Headers,
    });
  }
  mockedClient.mockImplementation(
    options =>
      (options?.useServiceRole
        ? { from }
        : { auth: { getUser: async () => ({ data: { user: { id: 'u1' } }, error: null }) } }) as never
  );
  const { GET } = await import('../route');
  const response = await GET(
    new Request(`http://localhost/api/arcade/scores${search}`, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    })
  );
  return { status: response.status, body: await response.json() };
};

describe('GET /api/arcade/scores', () => {
  afterEach(() => {
    delete process.env.ARCADE_PUBLIC_LEADERBOARDS;
    asked.length = 0;
  });

  test('needs a signed-in player', async () => {
    expect((await get('', '')).status).toBe(401);
  });

  test('answers with the player’s own bests from both records', async () => {
    const { body } = await get();
    expect(body).toEqual({
      publicBoards: false,
      bests: { snake: 380, memory: 900, runner: 1420 },
    });
  });

  test('keeps the public boards shut by default, without reading them', async () => {
    const { status } = await get('?game=snake&period=weekly');
    expect(status).toBe(404);
    expect(asked).not.toContain('leaderboards_view');
  });

  test('serves them once the owner switches them on', async () => {
    process.env.ARCADE_PUBLIC_LEADERBOARDS = 'on';
    expect((await get()).body.publicBoards).toBe(true);
    const board = await get('?game=snake&period=weekly');
    expect(board.body.rows).toHaveLength(1);
    expect((await get('?game=snake&period=hourly')).status).toBe(400);
  });

  test('uses the period the database records', () => {
    const sunday = new Date('2026-03-01T23:00:00Z');
    expect(periodStartFor('daily', sunday)).toBe('2026-03-01');
    expect(periodStartFor('weekly', sunday)).toBe('2026-02-23');
    expect(periodStartFor('monthly', sunday)).toBe('2026-03-01');
    expect(periodStartFor('all_time', sunday)).toBe('1970-01-01');
  });
});
