// Achievements recorded before the server paid for them. The database pays (see
// supabase/tests); this is what the route asks of it and tells the browser.

import { ACHIEVEMENTS } from '@/data/Achievements';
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

type Row = Record<string, unknown>;
type Answer = { data: unknown; error: { code: string; message: string } | null };

const USER = '11111111-1111-1111-1111-111111111111';
const OWED = { achievement_id: 'first_jump', progress: null, unlocked_at: '2026-08-01', reward_awarded: null };
const OLD_PAID = { ...OWED, achievement_id: 'combo_master', progress: 15 };
const IMPORTED = { ...OWED, achievement_id: 'rich_player', unlocked_at: null };
const NEW_PAID = { ...OWED, achievement_id: 'first_game', reward_awarded: 50 };

/** What is stored, which of the files are applied, and what was asked of it. */
const createDatabase = ({
  achievements = [] as Row[],
  receipts = [] as Row[],
  metadata = {} as Row,
  has005 = true,
  has010 = true,
  payFails = false,
} = {}) => {
  const tables: Record<string, Row[]> = {
    profiles: [],
    player_state: [
      {
        user_id: USER, level: 1, experience: 0, total_play_time: 0, games_played: 3,
        unlocked_tiers: [0], unlocked_games: ['runner'], stats: {}, settings: { firstGame: 'runner' },
      },
    ],
    wallets: [{ user_id: USER, balance: 100, lifetime_earned: 100 }],
    challenge_assignments: [],
    achievements,
    achievement_back_pay: receipts,
  };
  const calls: Array<{ name: string; args: Row }> = [];
  const missing = (code: string): Answer => ({ data: null, error: { code, message: 'missing' } });

  const from = (table: string) => {
    const tests: Array<(row: Row) => boolean> = [];
    let change: Row | null = null;
    let single = false;
    const where = (test: (row: Row) => boolean) => {
      tests.push(test);
      return query;
    };
    const query = {
      select: () => query,
      in: () => query,
      gte: () => query,
      eq: (column: string, value: unknown) => where(row => !(column in row) || row[column] === value),
      is: (column: string, value: unknown) => where(row => (row[column] ?? null) === value),
      lte: (column: string, value: number) => where(row => Number(row[column]) <= value),
      maybeSingle: () => {
        single = true;
        return query;
      },
      update: (value: Row) => {
        change = value;
        return query;
      },
      upsert: (value: Row | Row[]) => {
        tables[table].push(...[value].flat());
        return query;
      },
      then: (resolve: (answer: Answer) => unknown) => {
        if (table === 'achievement_back_pay' && !has010) return resolve(missing('PGRST205'));
        if (table === 'achievements' && !has005 && tests.length > 1) return resolve(missing('42703'));
        const found = tables[table].filter(row => tests.every(test => test(row)));
        if (change) found.forEach(row => Object.assign(row, change));
        return resolve({ data: single ? (found[0] ?? null) : found, error: null });
      },
    };
    return query;
  };

  const rpc = async (name: string, args: Row): Promise<Answer> => {
    calls.push({ name, args });
    if (name === 'pay_owed_achievements') {
      if (!has010) return missing('PGRST202');
      if (payFails) return { data: null, error: { code: '40001', message: 'busy' } };
      const rows = achievements.filter(
        row => row.reward_awarded === null && row.progress === null && row.unlocked_at !== null
      );
      if (rows.length === 0) return { data: { coins: 0, achievements: 0, balance: 100, id: null }, error: null };
      rows.forEach(row => (row.reward_awarded = 50));
      const coins = 50 * rows.length;
      const id = receipts.length + 1;
      tables.wallets[0].balance = Number(tables.wallets[0].balance) + coins;
      receipts.push({ id, user_id: USER, coins, achievements: rows.length, seen_at: null });
      return { data: { coins, achievements: rows.length, balance: tables.wallets[0].balance, id }, error: null };
    }
    if (name === 'commit_arcade_session' && has005) {
      const balance = Number(tables.wallets[0].balance) + Number(args._reward);
      tables.wallets[0].balance = balance;
      return { data: { status: 'committed', balance, level: 1, experience: 9 }, error: null };
    }
    if (name === 'commit_trusted_game_session') {
      return { data: [{ balance: 100, reward_awarded: 1, duplicate: false, achievement_ids: args._achievement_ids }], error: null };
    }
    return missing('PGRST202');
  };

  const user = { id: USER, user_metadata: metadata };
  return {
    tables,
    receipts,
    calls,
    client: { from, rpc, auth: { getUser: async () => ({ data: { user }, error: null }) } },
  };
};

type Database = ReturnType<typeof createDatabase>;

const send = async (database: Database, body: Row) => {
  if (typeof globalThis.Request === 'undefined') {
    const edge = await import('next/dist/compiled/@edge-runtime/primitives/fetch');
    Object.assign(globalThis, { Request: edge.Request, Response: edge.Response, Headers: edge.Headers });
  }
  jest.mocked(createSupabaseServerClient).mockReturnValue(database.client as never);
  const { POST } = await import('../route');
  const response = await POST(
    new Request('http://localhost/api', {
      method: 'POST',
      headers: { authorization: 'Bearer t' },
      body: JSON.stringify(body),
    })
  );
  return { status: response.status, body: (await response.json()) as Row };
};

const signIn = (database: Database) => send(database, { action: 'back-pay' });
const run = (database: Database) =>
  send(database, {
    action: 'record-session', gameId: 'runner', score: 100, pickups: 1, timePlayedMs: 60_000,
    metrics: { jumps: 1 }, clientMutationId: 'run-1',
  });
const payments = ({ calls }: Database) => calls.filter(call => call.name === 'pay_owed_achievements');

describe('achievements that were never paid', () => {
  let logged: jest.SpyInstance;
  beforeEach(() => {
    logged = jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => jest.restoreAllMocks());

  it('pays them at sign-in, at the prices of every achievement there is', async () => {
    const database = createDatabase({ achievements: [OWED, OLD_PAID, IMPORTED, NEW_PAID].map(row => ({ ...row })) });
    expect(await signIn(database)).toEqual({
      status: 200,
      body: { balance: 150, backPay: { coins: 50, achievements: 1, upTo: 1 } },
    });
    const [{ args }] = payments(database);
    expect(args._rewards).toEqual(ACHIEVEMENTS.map(({ id, reward }) => ({ id, reward })));
    expect((args._rewards as Row[]).length).toBeGreaterThan(100);
  });

  it('asks for no payment when nothing is owed', async () => {
    const database = createDatabase({ achievements: [OLD_PAID, IMPORTED, NEW_PAID].map(row => ({ ...row })) });
    expect((await signIn(database)).body).toEqual({ balance: 100, backPay: null });
    expect(payments(database)).toHaveLength(0);
  });

  it('tells the player again after a lost reply, without paying again, until they have seen it', async () => {
    const database = createDatabase({ achievements: [{ ...OWED }] });
    await signIn(database);
    const again = await signIn(database);
    expect(again.body).toEqual({ balance: 150, backPay: { coins: 50, achievements: 1, upTo: 1 } });
    expect(payments(database)).toHaveLength(1);

    expect((await send(database, { action: 'back-pay-seen', upTo: 1 })).status).toBe(200);
    expect((await signIn(database)).body).toEqual({ balance: 150, backPay: null });
  });

  it('marks only what the player was shown', async () => {
    const database = createDatabase({
      receipts: [
        { id: 1, user_id: USER, coins: 50, achievements: 1, seen_at: null },
        { id: 2, user_id: USER, coins: 400, achievements: 2, seen_at: null },
      ],
    });
    expect((await signIn(database)).body.backPay).toEqual({ coins: 450, achievements: 3, upTo: 2 });
    await send(database, { action: 'back-pay-seen', upTo: 1 });
    expect((await signIn(database)).body.backPay).toEqual({ coins: 400, achievements: 2, upTo: 2 });
    for (const upTo of [undefined, '1', 1.5, -1]) {
      expect((await send(database, { action: 'back-pay-seen', upTo })).status).toBe(400);
    }
  });

  it('pays with a run as well, apart from what the run earned', async () => {
    const database = createDatabase({ achievements: [{ ...OWED }] });
    const { body } = await run(database);
    expect(body.backPay).toEqual({ coins: 50, achievements: 1, upTo: 1 });
    expect(body.balance).toBe(150 + Number(body.rewardAwarded));
    const { args } = database.calls.find(call => call.name === 'commit_arcade_session')!;
    expect([args._bonus_coins, args._experience]).toEqual([0, expect.any(Number)]);
    expect((args._achievements as Row[]).map(item => item.id)).not.toContain('first_jump');
  });

  it('never fails a run or a sign-in over it', async () => {
    const database = createDatabase({ achievements: [{ ...OWED }], payFails: true });
    expect((await run(database)).status).toBe(200);
    expect((await signIn(database)).body).toEqual({ balance: expect.any(Number), backPay: null });
  });

  it('works without 010, and the log names the file', async () => {
    const database = createDatabase({ achievements: [{ ...OWED }], has010: false });
    expect((await signIn(database)).body).toEqual({ balance: 100, backPay: null });
    expect(logged.mock.calls.flat().join()).toContain('migration 010');
    const played = await run(database);
    expect(played.status).toBe(200);
    expect(played.body.backPay).toBeUndefined();
    expect((await send(database, { action: 'back-pay-seen', upTo: 1 })).status).toBe(200);
  });

  it('without 005, notes which achievements are held, so that they are not paid twice', async () => {
    const database = createDatabase({ has005: false, has010: false });
    expect((await run(database)).body.rewardsHeld).toBe(true);
    const settings = () =>
      database.calls.filter(call => call.name === 'commit_trusted_game_session').at(-1)!.args._next_settings as Row;
    expect(settings().heldAchievementIds).toEqual(expect.arrayContaining(['first_jump']));

    // Later ones are added to the list.
    database.tables.player_state[0].settings = { heldRewards: { coins: 9 }, heldAchievementIds: ['combo_master'] };
    await run(database);
    expect(settings().heldAchievementIds).toEqual(expect.arrayContaining(['combo_master', 'first_jump']));

    // A hold that never said what was in it stays that way: 010 leaves it alone.
    database.tables.player_state[0].settings = { heldRewards: { coins: 9 } };
    await run(database);
    expect(settings()).not.toHaveProperty('heldAchievementIds');
  });
});

describe('the name a new account starts with', () => {
  const nameFor = async (metadata: Row) => {
    const database = createDatabase({ metadata });
    expect((await signIn(database)).status).toBe(200);
    return database.tables.profiles[0].username;
  };

  it('is always something the database can store', async () => {
    expect(await nameFor({})).toBe('Player-111111');
    expect(await nameFor({ preferred_username: ' Ada ' })).toBe('Ada');
    expect(await nameFor({ preferred_username: '   ' })).toBe('Player-111111');
    expect(await nameFor({ username: { odd: true } })).toBe('Player-111111');
    // Cut between characters, never through one.
    expect(await nameFor({ preferred_username: `a${'🦊'.repeat(40)}` })).toBe(`a${'🦊'.repeat(31)}`);
  });
});
