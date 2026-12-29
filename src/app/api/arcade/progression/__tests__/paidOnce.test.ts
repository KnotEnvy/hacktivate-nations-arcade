// The same earnings pay once, however many copies of a save hold them. The real
// games, the real save sync and the real route; only the database is a stand-in.

import { TextDecoder, TextEncoder } from 'util';
import { ReadableStream, TransformStream, WritableStream } from 'stream/web';
import { BlockDefenseGame } from '@/games/block-defense/BlockDefenseGame';
import type { Campaign } from '@/games/block-defense/sim/campaign';
import { initGame } from '@/games/shared/gameTestHarness';
import { setSaveOwner } from '@/games/shared/save/GameSave';
import { SimFarmGame } from '@/games/sim-farm/SimFarmGame';
import type { Session } from '@/games/sim-farm/ui/session';
import { createSupabaseServerClient } from '@/lib/supabase';
import type { Json } from '@/lib/supabase.types';
import type { GameScore } from '@/lib/types';
import { GameSaveSync } from '@/services/GameSaveSync';
import type { CloudSave, SupabaseArcadeService } from '@/services/SupabaseArcadeService';

Object.assign(globalThis, {
  TextEncoder,
  TextDecoder,
  ReadableStream,
  TransformStream,
  WritableStream,
});
jest.mock('@/lib/supabase', () => ({ createSupabaseServerClient: jest.fn() }));

const USER = 'u1';
const FARM = `hna-save:sim-farm:${USER}`;
const DEFENSE = `hna-save:block-defense:${USER}`;

type Row = Record<string, unknown>;
type Paid = { claim_id: string; score_paid: Json; pickups_paid: Json };

/** The account as the database keeps it. `level` stays put, so rates do too. */
class Database {
  games = 0;
  scores: number[] = [];
  paid = new Map<string, Paid>();
  seen = new Set<string>();
  /** Without migration 008 there is nowhere to remember what was paid. */
  constructor(readonly has008 = true) {}

  private rows(table: string): unknown {
    if (table === 'profiles') return { id: USER };
    if (table === 'wallets') return { user_id: USER, balance: 0, lifetime_earned: 0 };
    if (table === 'player_state') {
      return {
        user_id: USER,
        level: 1,
        experience: 0,
        total_play_time: 0,
        games_played: this.games,
        unlocked_tiers: [0, 1, 2, 3],
        unlocked_games: ['sim-farm', 'block-defense'],
        stats: {},
        settings: {},
      };
    }
    return [];
  }

  client() {
    const missing = { data: null, error: { code: 'PGRST202', message: 'no such function' } };
    return {
      auth: { getUser: async () => ({ data: { user: { id: USER } }, error: null }) },
      from: (table: string) => {
        const query: Row = {};
        let game = '';
        const again = () => query;
        ['select', 'gte', 'in', 'is', 'update', 'upsert', 'maybeSingle'].forEach(name => {
          query[name] = again;
        });
        query.eq = (column: string, value: string) => {
          if (column === 'game_id') game = value;
          return query;
        };
        query.then = (resolve: (answer: unknown) => unknown) => {
          if (table !== 'paid_earnings') return resolve({ data: this.rows(table), error: null });
          return resolve(
            this.has008
              ? {
                  data: [...this.paid].flatMap(([key, row]) => (key.startsWith(`${game}/`) ? [row] : [])),
                  error: null,
                }
              : { data: null, error: { code: 'PGRST205', message: 'no such table' } }
          );
        };
        return query;
      },
      rpc: async (name: string, args: Row) => {
        const pays = name === 'commit_arcade_session_paid';
        if (name !== 'commit_arcade_session' && !(pays && this.has008)) return missing;
        if (this.seen.has(String(args._mutation_id))) {
          return { data: { status: 'duplicate', balance: 0, level: 1, experience: 0 }, error: null };
        }
        if (args._expected_games_played !== this.games) return { data: { status: 'conflict' }, error: null };
        this.seen.add(String(args._mutation_id));
        this.games += 1;
        this.scores.push(Number(args._score));
        this.coins.push(Number(args._reward));
        if (pays) {
          (args._paid as Paid[]).forEach(row => this.paid.set(`${args._game_id}/${row.claim_id}`, row));
        }
        return { data: { status: 'committed', balance: 0, level: 1, experience: 0 }, error: null };
      },
    };
  }

  coins: number[] = [];
  get score() {
    return this.scores.reduce((sum, value) => sum + value, 0);
  }
}

let database: Database;
let runs = 0;

/** What the shell sends when a run ends. */
const receipt = (gameId: string, result: GameScore & { earnings?: unknown }) => ({
  action: 'record-session',
  gameId,
  score: result.score,
  pickups: result.pickups,
  timePlayedMs: 60_000,
  metrics: {},
  clientMutationId: `run-${(runs += 1)}`,
  earnings: result.earnings,
});

const send = async (body: object) => {
  const { POST } = await import('../route');
  const response = await POST(
    new Request('http://localhost/api', {
      method: 'POST',
      headers: { authorization: 'Bearer t' },
      body: JSON.stringify(body),
    })
  );
  const answer = (await response.json()) as Record<string, unknown>;
  expect([response.status, answer.error]).toEqual([200, undefined]);
  return answer;
};

/** One visit to a game: play, end the run, and hand back its receipt. */
const farm = (sell: number, seconds = 60) => {
  const { game } = initGame(new SimFarmGame());
  const inside = game as unknown as { session: Session; gameTime: number };
  const { session } = inside;
  if (sell > 0) {
    if (!session.save.farms.campaign) session.start('campaign');
    else session.resumeFarm('campaign');
    earnOnFarm(session, sell);
  }
  return {
    session,
    leave: () => session.flush(),
    end: () => {
      inside.gameTime = seconds;
      game.finishRun!();
      return receipt('sim-farm', game.getScore!());
    },
  };
};

/** Points come from the rules; the test only needs to choose how many. */
const earnOnFarm = (session: Session, points: number) => {
  const rules = jest.requireActual('@/games/sim-farm/sim/scoring') as {
    addPoints: (farm: unknown, points: number) => void;
  };
  mockAct = target => {
    rules.addPoints(target, points);
    return { ok: true, events: [] };
  };
  session.run({ c: 'closeReport' });
  mockAct = null;
  session.changed();
};
let mockAct: ((farm: unknown) => { ok: boolean; events: never[] }) | null = null;
jest.mock('@/games/sim-farm/sim/actions', () => {
  const real = jest.requireActual('@/games/sim-farm/sim/actions');
  return { ...real, act: (target: unknown, cmd: unknown) => mockAct?.(target) ?? real.act(target, cmd) };
});

const defense = (difficulty: 0 | 1 | 2 | null) => {
  const { game } = initGame(new BlockDefenseGame());
  const { campaign } = game as unknown as { campaign: Campaign };
  if (difficulty !== null) {
    const world = campaign.start(0, difficulty, false, 1)!;
    world.wave = 7;
    world.phase = 'won';
    campaign.finished(world);
  }
  return {
    campaign,
    end: () => {
      game.finishRun!();
      return receipt('block-defense', game.getScore!());
    },
  };
};

const held = (key: string) => localStorage.getItem(key)!;

beforeAll(async () => {
  if (typeof globalThis.Request !== 'undefined') return;
  const edge = await import('next/dist/compiled/@edge-runtime/primitives/fetch');
  Object.assign(globalThis, {
    Request: edge.Request,
    Response: edge.Response,
    Headers: edge.Headers,
  });
});

beforeEach(() => {
  localStorage.clear();
  setSaveOwner(USER);
  database = new Database();
  jest.mocked(createSupabaseServerClient).mockImplementation(() => database.client() as never);
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => jest.restoreAllMocks());

/** A cloud that never refuses, enough for keeping and choosing copies. */
const cloud = () => {
  let row: CloudSave | null = null;
  let clock = 0;
  const write = (payload: Json) => {
    clock += 1;
    row = { payload, updated_at: `t${clock}`, revision: clock, write_id: null };
    return row;
  };
  const service = {
    fetchGameSave: async () => row && { ...row },
    saveGame: async (_id: string, payload: Json, { baseRevision }: { baseRevision: number }) => {
      if (row && row.revision !== baseRevision) return { status: 'conflict', server: { ...row } };
      const saved = write(payload);
      return { status: 'saved', revision: saved.revision, updatedAt: saved.updated_at };
    },
  } as unknown as SupabaseArcadeService;
  return { service, write, read: () => row!.payload };
};

describe('earnings that wait in a save', () => {
  test('a farm save put back from the database pays only what is new', async () => {
    farm(500).leave();
    const copy = held(FARM);
    await send(farm(0).end());
    expect(database.score).toBe(500);

    localStorage.setItem(FARM, copy);
    const answer = await send(farm(120).end());
    expect(database.score).toBe(620);
    expect(answer.alreadyPaid).toBe(true);

    // And again, from the same copy, with nothing new.
    localStorage.setItem(FARM, copy);
    await send(farm(0).end());
    expect(database.score).toBe(620);
  });

  test('a copy made half-way through a visit is part of the same earnings', async () => {
    const visit = farm(300);
    visit.leave();
    const copy = held(FARM);
    earnOnFarm(visit.session, 200);
    await send(visit.end());
    localStorage.setItem(FARM, copy);
    await send(farm(50).end());
    expect(database.score).toBe(550);
  });

  test('and the longer of two copies still pays the rest', async () => {
    const visit = farm(300);
    visit.leave();
    const copy = held(FARM);
    earnOnFarm(visit.session, 200);
    visit.leave();
    const longer = held(FARM);
    localStorage.setItem(FARM, copy);
    await send(farm(0).end());
    localStorage.setItem(FARM, longer);
    await send(farm(0).end());
    expect(database.score).toBe(500);
  });

  test('a block defense save put back pays neither points nor stars again', async () => {
    defense(1);
    const copy = held(DEFENSE);
    const first = defense(null).end();
    expect(first.pickups).toBe(3);
    await send(first);
    const once = [...database.coins];

    localStorage.setItem(DEFENSE, copy);
    await send(defense(null).end());
    expect(database.coins).toEqual([...once, 0]);

    localStorage.setItem(DEFENSE, copy);
    const harder = defense(2);
    const gained = harder.campaign.save.unpaid - first.score;
    await send(harder.end());
    expect(gained).toBeGreaterThan(0);
    expect(database.score).toBe(first.score + gained);
    expect(database.coins[2]).toBe(Math.floor(gained / 0.8) + 3 * 30);
  });

  test('a kept copy brought back pays only what is new', async () => {
    const { service, write } = cloud();
    farm(500).leave();
    const sync = new GameSaveSync(USER);
    await sync.pushIfChanged(service, 't', 'sim-farm');
    // Another device went on from the same save and was paid.
    const before = held(FARM);
    await send(farm(100).end());
    write(JSON.parse(held(FARM)) as Json);
    localStorage.setItem(FARM, before);
    farm(40).leave();

    expect((await sync.prepare(service, 't', 'sim-farm')).state).toBe('conflict');
    expect(await sync.resolveConflict(service, 't', 'sim-farm', 'other')).toBe('done');
    await send(farm(0).end());
    expect(database.score).toBe(600);

    const [kept] = sync.getStatus().copies;
    expect(sync.restoreCopy('sim-farm', kept.keptAt)).toBe('done');
    await send(farm(7).end());
    expect(database.score).toBe(647);
  });

  test('choosing this device’s copy in a conflict pays only what is new', async () => {
    const { service, write } = cloud();
    defense(1);
    const sync = new GameSaveSync(USER);
    await sync.pushIfChanged(service, 't', 'block-defense');
    const before = held(DEFENSE);
    const first = defense(null).end();
    await send(first);
    write(JSON.parse(held(DEFENSE)) as Json);
    localStorage.setItem(DEFENSE, before);
    const gained = defense(2).campaign.save.unpaid - first.score;

    expect((await sync.prepare(service, 't', 'block-defense')).state).toBe('conflict');
    await sync.resolveConflict(service, 't', 'block-defense', 'here');
    await send(defense(null).end());
    expect(database.score).toBe(first.score + gained);
  });

  test('sim farm’s own Undo brings back the farm, not its pay', async () => {
    const old = farm(500);
    old.session.farm.day += 1; // Only a farm that has seen a night is kept.
    old.leave();
    const visit = farm(0);
    visit.session.start('campaign');
    earnOnFarm(visit.session, 30);
    await send(visit.end());
    const undo = farm(0);
    undo.session.restore('campaign');
    expect(undo.session.save.farms.campaign?.score).toBe(500);
    await send(undo.end());
    expect(database.score).toBe(530);
  });

  test('runs sent out of order still pay everything once', async () => {
    farm(5000).leave();
    const copy = held(FARM);
    const first = farm(0, 0).end();
    const second = farm(0, 0).end();
    const third = farm(0, 0).end();
    expect([first.score, second.score, third.score]).toEqual([2000, 2000, 1000]);
    await send(third);
    await send(first);
    await send(second);
    expect(database.score).toBe(5000);
    localStorage.setItem(FARM, copy);
    await send(farm(0, 600).end());
    expect(database.score).toBe(5000);
  });

  test.each([
    ['sim-farm', FARM, 'farm'],
    ['block-defense', DEFENSE, 'defense'],
  ])('%s: a save from before this pays what it is owed, once', async (id, key, kind) => {
    const old = { version: 1, unpaid: 1234, unpaidStars: 2 };
    const visit = () => (kind === 'farm' ? farm(0) : defense(null)).end();
    localStorage.setItem(key, JSON.stringify(old));
    const first = visit();
    expect([first.score, first.pickups]).toEqual([1234, id === 'sim-farm' ? 0 : 2]);
    await send(first);
    localStorage.setItem(key, JSON.stringify(old));
    await send(visit());
    expect(database.score).toBe(1234);
    expect(database.coins[1]).toBe(0);
  });

  test('a page from before this is paid as it was', async () => {
    const { earnings, ...body } = receipt('sim-farm', {
      score: 400,
      pickups: 0,
      timePlayedMs: 0,
      coinsEarned: 0,
    });
    expect(earnings).toBeUndefined();
    await send(body);
    expect(database.score).toBe(400);
  });

  test('without migration 008 a run still pays, and the owner is told', async () => {
    database = new Database(false);
    farm(500).leave();
    await send(farm(0).end());
    expect(database.score).toBe(500);
    expect(jest.mocked(console.error).mock.calls.join()).toMatch(/ACTION NEEDED.*008/);
  });
});
