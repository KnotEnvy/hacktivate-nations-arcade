// The real progression route over rows held in memory, with the two database
// functions a replay uses written out as the SQL behaves: a run is recorded once
// by its id, at most 30 a minute, and a repeated purchase is free.

import { TextDecoder, TextEncoder } from 'util';
import { ReadableStream, TransformStream, WritableStream } from 'stream/web';
import { createSupabaseServerClient } from '@/lib/supabase';
import { SupabaseArcadeService } from '@/services/SupabaseArcadeService';

Object.assign(globalThis, {
  TextEncoder,
  TextDecoder,
  ReadableStream,
  TransformStream,
  WritableStream,
});

type Row = Record<string, unknown>;
type Args = Record<string, unknown>;

interface Player extends Row {
  unlocked_games: string[];
  unlocked_tiers: number[];
  games_played: number;
  total_play_time: number;
  level: number;
  experience: number;
  settings: Row;
}
interface Wallet extends Row {
  balance: number;
  lifetime_earned: number;
}
type Award = { id: string; reward: number };

const missing = { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } };

export const createServer = () => {
  const data: Record<string, Row[]> = {
    profiles: [],
    player_state: [],
    wallets: [],
    challenge_assignments: [],
    achievements: [],
    receipts: [],
  };
  const state = {
    /** Fail the next requests: `lost` answers after the server has done it. */
    faults: [] as Array<'down' | 'lost'>,
    now: () => Date.now(),
    requests: [] as Array<{ user: string; body: Row }>,
  };
  const playerOf = (id: unknown) => data.player_state.find(row => row.user_id === id) as Player;
  const walletOf = (id: unknown) => data.wallets.find(row => row.user_id === id) as Wallet;

  const from = (table: string) => {
    const filters: Array<(row: Row) => boolean> = [];
    let change: Row | null = null;
    let insert: Row[] | null = null;
    let single = false;
    const same = (left: unknown, right: unknown) =>
      Array.isArray(left) && right === '{}' ? left.length === 0 : left === right;
    const run = () => {
      const rows = (data[table] ??= []);
      if (insert) {
        const key = table === 'profiles' ? 'id' : 'user_id';
        for (const value of insert) {
          const held =
            table === 'challenge_assignments'
              ? rows.some(r => r.user_id === value.user_id && r.challenge_id === value.challenge_id)
              : rows.some(r => r[key] === value[key]);
          if (!held) rows.push({ ...value });
        }
        return { data: null, error: null };
      }
      const found = rows.filter(row => filters.every(test => test(row)));
      if (change) found.forEach(row => Object.assign(row, change));
      const copies = found.map(row => ({ ...row }));
      return { data: single ? (copies[0] ?? null) : copies, error: null };
    };
    const eq = (column: string, value: unknown) => {
      filters.push(row => same(row[column], value));
      return query;
    };
    const query = {
      select: () => query,
      eq,
      filter: (column: string, _operator: string, value: unknown) => eq(column, value),
      gte: () => query,
      in: () => query,
      is: () => query,
      update: (value: Row) => {
        change = value;
        return query;
      },
      upsert: (value: Row | Row[]) => {
        insert = Array.isArray(value) ? value : [value];
        return query;
      },
      maybeSingle: () => {
        single = true;
        return query;
      },
      then: (resolve: (value: unknown) => unknown, reject?: (error: unknown) => unknown) =>
        new Promise(done => setTimeout(done, 0)).then(run).then(resolve, reject),
    };
    return query;
  };

  const commit = (args: Args) => {
    const user = args._user_id as string;
    const player = playerOf(user);
    const wallet = walletOf(user);
    const mine = data.receipts.filter(row => row.user_id === user);
    if (mine.some(row => row.mutation_id === args._mutation_id)) {
      return { status: 'duplicate', balance: wallet.balance, level: player.level, experience: player.experience };
    }
    if (player.games_played !== args._expected_games_played) return { status: 'conflict' };
    if (mine.filter(row => (row.at as number) > state.now() - 60_000).length >= 30) {
      return { status: 'rate_limited' };
    }
    data.receipts.push({ user_id: user, mutation_id: args._mutation_id, at: state.now() });
    const granted = (args._achievements as Award[]).filter(
      one => !data.achievements.some(a => a.user_id === user && a.achievement_id === one.id)
    );
    granted.forEach(one => data.achievements.push({ user_id: user, achievement_id: one.id }));
    const paid =
      (args._reward as number) +
      (args._bonus_coins as number) +
      granted.reduce((sum, one) => sum + one.reward, 0);
    wallet.balance += paid;
    wallet.lifetime_earned += paid;
    Object.assign(player, {
      level: Math.max(player.level, args._level as number),
      experience: Math.max(player.experience, args._experience as number),
      games_played: player.games_played + 1,
      total_play_time: player.total_play_time + (args._play_seconds as number),
      stats: args._stats,
      settings: { ...player.settings, ...(args._settings as Row) },
    });
    return {
      status: 'committed',
      balance: wallet.balance,
      level: player.level,
      experience: player.experience,
      achievementIds: granted.map(one => one.id),
    };
  };

  const rpc = async (name: string, args: Args) => {
    if (name === 'commit_arcade_session' || name === 'commit_arcade_session_checked') {
      return { data: commit(args), error: null };
    }
    if (name === 'apply_trusted_unlock_purchase') {
      const player = playerOf(args._user_id);
      const wallet = walletOf(args._user_id);
      const added = (args._unlocked_games as string[]).filter(
        id => !player.unlocked_games.includes(id)
      );
      if (added.length > 0) {
        if (wallet.balance < (args._cost as number)) {
          return { data: null, error: { message: 'Insufficient balance.' } };
        }
        wallet.balance -= args._cost as number;
        player.unlocked_games = args._unlocked_games as string[];
        player.unlocked_tiers = args._unlocked_tiers as number[];
      }
      return {
        data: [
          {
            balance: wallet.balance,
            unlocked_games: player.unlocked_games,
            unlocked_tiers: player.unlocked_tiers,
          },
        ],
        error: null,
      };
    }
    if (name === 'grant_arcade_achievements') {
      const wallet = walletOf(args._user_id);
      const granted = (args._achievements as Award[]).filter(
        one => !data.achievements.some(a => a.user_id === args._user_id && a.achievement_id === one.id)
      );
      granted.forEach(one => {
        data.achievements.push({ user_id: args._user_id, achievement_id: one.id });
        wallet.balance += one.reward;
        wallet.lifetime_earned += one.reward;
      });
      return { data: { achievementIds: granted.map(one => one.id), balance: wallet.balance }, error: null };
    }
    return missing;
  };

  const serviceClient = { from, rpc };
  /** The access token is the user's id. */
  const authClient = (token: string) => ({
    auth: { getUser: async () => ({ data: { user: { id: token, user_metadata: {} } }, error: null }) },
  });
  jest
    .mocked(createSupabaseServerClient)
    .mockImplementation(
      options =>
        (options?.useServiceRole ? serviceClient : authClient(options!.accessToken!)) as never
    );

  const fetchRoute = async (_url: string, init: RequestInit) => {
    const fault = state.faults.shift();
    if (fault === 'down') throw new TypeError('Failed to fetch');
    if (typeof globalThis.Request === 'undefined') {
      const edge = await import('next/dist/compiled/@edge-runtime/primitives/fetch');
      Object.assign(globalThis, {
        Request: edge.Request,
        Response: edge.Response,
        Headers: edge.Headers,
      });
    }
    const { POST } = await import('@/app/api/arcade/progression/route');
    const user = String((init.headers as Record<string, string>).Authorization).split(' ')[1];
    state.requests.push({ user, body: JSON.parse(String(init.body)) });
    const response = await POST(new Request('http://localhost/api/arcade/progression', init));
    if (fault === 'lost') throw new TypeError('Failed to fetch');
    return response;
  };
  globalThis.fetch = fetchRoute as unknown as typeof fetch;

  const service = new SupabaseArcadeService({} as never);
  return {
    data,
    state,
    service,
    player: playerOf,
    wallet: walletOf,
    receipts: (user: string) => data.receipts.filter(row => row.user_id === user).length,
  };
};
