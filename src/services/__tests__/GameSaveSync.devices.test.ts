// Saves across devices, tabs, accounts and bad connections. `Cloud` follows the
// rules of supabase/006_save_revisions.sql, or of a database without it.

import { GameSave, setSaveOwner } from '@/games/shared/save/GameSave';
import { LEGACY_KEYS } from '@/games/platform-adventure/systems/legacySave';
import type { Json } from '@/lib/supabase.types';
import { GameSaveSync } from '@/services/GameSaveSync';
import type { CloudSave, SupabaseArcadeService } from '@/services/SupabaseArcadeService';

const TOKEN = 'token';
const GAME = 'bubble';
type Tank = { unlocked: number; note?: string };

class Cloud {
  rows = new Map<string, CloudSave>();
  kept: Json[] = [];
  clock = 0;
  /** What happens to the next requests. */
  failing: 'no' | 'refuse' | 'hang' | 'lose-answer' = 'no';

  constructor(readonly revisions = true) {}

  private now = () => new Date(Date.UTC(2026, 0, 1, 0, 0, (this.clock += 1))).toISOString();
  private async answer<T>(value: () => T, isWrite = true): Promise<T> {
    if (this.failing === 'refuse') throw new TypeError('Failed to fetch');
    if (this.failing === 'hang') return new Promise(() => {});
    const result = value();
    if (isWrite && this.failing === 'lose-answer') throw new TypeError('Failed to fetch');
    return result;
  }

  /** The service as one signed-in account sees it. */
  as(user: string): SupabaseArcadeService {
    const key = (gameId: string) => `${user}/${gameId}`;
    return {
      fetchGameSave: (_user: string, gameId: string) =>
        this.answer(() => structuredCloneJson(this.rows.get(key(gameId)) ?? null), false),
      upsertGameSave: (gameId: string, payload: Json) =>
        this.answer(() => {
          const old = this.rows.get(key(gameId));
          const updated_at = this.now();
          this.rows.set(key(gameId), {
            payload,
            updated_at,
            ...(this.revisions && { revision: (old?.revision ?? 0) + 1, write_id: null }),
          });
          return updated_at;
        }),
      saveGame: (
        gameId: string,
        payload: Json,
        write: { baseRevision: number; writeId: string; keepReplaced?: boolean }
      ) =>
        this.answer(() => {
          if (!this.revisions) return null;
          const old = this.rows.get(key(gameId));
          const saved = (row: CloudSave) => ({
            status: 'saved' as const,
            revision: row.revision!,
            updatedAt: row.updated_at,
          });
          if (old && (old.write_id === write.writeId || sameJson(old.payload, payload))) {
            return saved(old);
          }
          if (old && old.revision !== write.baseRevision) {
            return { status: 'conflict' as const, server: structuredCloneJson(old) };
          }
          if (old && write.keepReplaced) this.kept.push(old.payload);
          const row = {
            payload,
            updated_at: this.now(),
            revision: write.baseRevision + 1,
            write_id: write.writeId,
          };
          this.rows.set(key(gameId), row);
          return saved(row);
        }),
    } as unknown as SupabaseArcadeService;
  }

  tank(user = 'a'): number | undefined {
    return (this.rows.get(`${user}/${GAME}`)?.payload as unknown as Tank | undefined)?.unlocked;
  }
}
const structuredCloneJson = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** A browser: its own localStorage, swapped in while it acts. */
class Device {
  private disk: Record<string, string> = {};
  constructor(private readonly cloud: Cloud) {}

  async use<T>(
    user: string,
    act: (tools: {
      sync: GameSaveSync;
      service: SupabaseArcadeService;
      play: (unlocked: number) => void;
      tank: () => number;
    }) => Promise<T>
  ): Promise<T> {
    localStorage.clear();
    Object.entries(this.disk).forEach(([key, value]) => localStorage.setItem(key, value));
    localStorage.setItem('hacktivate-session-owner', user);
    const game = new GameSave<Tank>(GAME, raw => (raw as Tank | null) ?? { unlocked: 0 });
    const result = await act({
      sync: new GameSaveSync(user),
      service: this.cloud.as(user),
      play: unlocked => {
        game.load();
        game.store({ unlocked });
      },
      tank: () => game.load().unlocked,
    });
    this.disk = { ...localStorage };
    return result;
  }
}

beforeEach(() => {
  jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  setSaveOwner(null);
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe.each([
  ['with migration 006', true],
  ['without it', false],
])('two devices, %s', (_name, revisions) => {
  const setup = () => {
    const cloud = new Cloud(revisions);
    return { cloud, phone: new Device(cloud), laptop: new Device(cloud) };
  };

  test('progress follows the player', async () => {
    const { phone, laptop } = setup();
    await phone.use('a', async ({ play, sync, service }) => {
      play(3);
      await sync.pushIfChanged(service, TOKEN);
    });
    await laptop.use('a', async ({ sync, service, tank, play }) => {
      expect(await sync.prepare(service, TOKEN, GAME)).toEqual({ state: 'ready' });
      expect(tank()).toBe(3);
      play(5);
      await sync.pushIfChanged(service, TOKEN, GAME);
    });
    await phone.use('a', async ({ sync, service, tank }) => {
      expect(await sync.prepare(service, TOKEN, GAME)).toEqual({ state: 'ready' });
      expect(tank()).toBe(5);
    });
  });

  const diverge = async () => {
    const all = setup();
    await all.phone.use('a', async ({ play, sync, service }) => {
      play(3);
      await sync.pushIfChanged(service, TOKEN);
    });
    await all.laptop.use('a', async ({ sync, service, play }) => {
      await sync.prepare(service, TOKEN, GAME);
      play(20);
      await sync.pushIfChanged(service, TOKEN);
    });
    return all;
  };

  test('a late upload is refused, and both copies stay', async () => {
    const { cloud, phone } = await diverge();
    await phone.use('a', async ({ play, sync, service, tank }) => {
      play(4);
      await sync.pushIfChanged(service, TOKEN);
      expect(cloud.tank()).toBe(20);
      expect(tank()).toBe(4);
      expect(sync.getStatus().conflicts).toMatchObject([
        {
          gameId: GAME,
          here: { label: 'In this browser', progress: 'Tank 5 open', savedAt: expect.any(String) },
          other: { label: 'In your account', progress: 'Tank 21 open', savedAt: expect.any(String) },
        },
      ]);
      // Asked before the game reads it, and nothing moves until answered.
      expect((await sync.prepare(service, TOKEN, GAME)).state).toBe('conflict');
      await sync.pushIfChanged(service, TOKEN);
      expect([cloud.tank(), tank()]).toEqual([20, 4]);
    });
  });

  test.each([
    ['here', 4, 'Tank 21 open'],
    ['other', 20, 'Tank 5 open'],
  ] as const)('choosing %s keeps the other copy, and it can come back', async (pick, chosen, lost) => {
    const { cloud, phone } = await diverge();
    await phone.use('a', async ({ play, sync, service, tank }) => {
      play(4);
      await sync.prepare(service, TOKEN, GAME);
      expect(await sync.resolveConflict(service, TOKEN, GAME, pick)).toBe('done');
      expect([cloud.tank(), tank()]).toEqual([chosen, chosen]);
      const { copies, conflicts } = sync.getStatus();
      expect(conflicts).toEqual([]);
      expect(copies).toMatchObject([{ progress: lost }]);
      if (pick === 'here' && revisions) expect(cloud.kept).toEqual([{ unlocked: 20 }]);

      expect(sync.restoreCopy(GAME, copies[0].keptAt)).toBe('done');
      await sync.pushIfChanged(service, TOKEN);
      expect([cloud.tank(), tank()]).toEqual([24 - chosen, 24 - chosen]);
      expect(sync.getStatus().copies).toHaveLength(1);
    });
  });

  test('the account moving again while the player decides asks again', async () => {
    const { cloud, phone } = await diverge();
    await phone.use('a', async ({ play, sync, service }) => {
      play(4);
      await sync.prepare(service, TOKEN, GAME);
      await cloud.as('a').upsertGameSave(GAME, { unlocked: 30 }, {});
      expect(await sync.resolveConflict(service, TOKEN, GAME, 'here')).toBe('changed-again');
      expect(cloud.tank()).toBe(30);
      expect(sync.getStatus().conflicts[0].other.progress).toBe('Tank 31 open');
    });
  });

  test('a save whose answer was lost is recognised as our own', async () => {
    const { cloud, phone } = setup();
    await phone.use('a', async ({ play, sync, service }) => {
      play(1);
      await sync.pushIfChanged(service, TOKEN);
      play(2);
      cloud.failing = 'lose-answer';
      await sync.pushIfChanged(service, TOKEN);
      expect(sync.getStatus().problems).toHaveLength(1);
    });
    expect(cloud.tank()).toBe(2);
    cloud.failing = 'no';
    // The page was closed, and the player went on.
    await phone.use('a', async ({ play, sync, service }) => {
      play(3);
      await sync.pushIfChanged(service, TOKEN);
      expect(cloud.tank()).toBe(3);
      expect(sync.getStatus()).toMatchObject({ conflicts: [], problems: [], saving: false });
    });
  });

  test('a first visit on a device never replaces the account copy', async () => {
    const { cloud, laptop, phone } = setup();
    await phone.use('a', async ({ play, sync, service }) => {
      play(9);
      await sync.pushIfChanged(service, TOKEN);
    });
    await laptop.use('a', async ({ play, sync, service }) => {
      cloud.failing = 'refuse';
      expect(await sync.prepare(service, TOKEN, GAME)).toEqual({ state: 'unreachable' });
      play(1); // "Play in this browser"
      cloud.failing = 'no';
      await sync.pushIfChanged(service, TOKEN);
      expect(cloud.tank()).toBe(9);
      expect(sync.getStatus().conflicts).toHaveLength(1);
    });
  });
});

test('a silent connection counts as unreachable, and a retry works', async () => {
  jest.useFakeTimers();
  const cloud = new Cloud();
  await new Device(cloud).use('a', async ({ sync, service }) => {
    cloud.failing = 'hang';
    const waiting = sync.prepare(service, TOKEN, GAME);
    await jest.advanceTimersByTimeAsync(8_000);
    expect(await waiting).toEqual({ state: 'unreachable' });
    cloud.failing = 'no';
    expect(await sync.prepare(service, TOKEN, GAME)).toEqual({ state: 'ready' });
    expect(sync.getStatus().problems).toEqual([]);
  });
});

test('a save in play is not replaced under the game', async () => {
  const cloud = new Cloud();
  await new Device(cloud).use('a', async ({ sync, service, play, tank }) => {
    play(1);
    await sync.pushIfChanged(service, TOKEN);
    sync.setActiveGame(GAME);
    await cloud.as('a').upsertGameSave(GAME, { unlocked: 8 }, {});
    await sync.reconcile(service, TOKEN);
    expect(tank()).toBe(1);
    sync.setActiveGame(null);
    await sync.reconcile(service, TOKEN);
    expect(tank()).toBe(8);
  });
});

test('a stale tab: both copies are kept and the player picks', async () => {
  const cloud = new Cloud();
  await new Device(cloud).use('a', async ({ sync, service, play, tank }) => {
    play(1);
    await sync.pushIfChanged(service, TOKEN);
    const stale = new GameSave<Tank>(GAME, raw => raw as Tank);
    stale.load();
    // The other tab played on.
    localStorage.setItem('hna-save:bubble:a', '{"unlocked":50}');
    stale.store({ unlocked: 2 });
    await sync.pushIfChanged(service, TOKEN);
    expect(cloud.tank()).toBe(1);

    const asked = await sync.prepare(service, TOKEN, GAME);
    expect(asked).toMatchObject({
      state: 'conflict',
      conflict: { here: { progress: 'Tank 51 open' }, other: { progress: 'Tank 3 open' } },
    });
    expect(await sync.resolveConflict(service, TOKEN, GAME, 'here')).toBe('done');
    expect([cloud.tank(), tank()]).toEqual([50, 50]);
    expect(sync.getStatus().copies).toMatchObject([{ progress: 'Tank 3 open' }]);
  });
});

test('accounts on one device never mix: A, B, then A again', async () => {
  const cloud = new Cloud();
  const shared = new Device(cloud);
  await shared.use('a', async ({ play, sync, service }) => {
    play(7);
    cloud.failing = 'refuse';
    await sync.pushIfChanged(service, TOKEN);
  });
  cloud.failing = 'no';
  await shared.use('b', async ({ sync, service, tank, play }) => {
    expect(await sync.reconcile(service, TOKEN)).toEqual([]);
    expect(tank()).toBe(0);
    play(1);
    await sync.pushIfChanged(service, TOKEN);
    expect([cloud.tank('a'), cloud.tank('b')]).toEqual([undefined, 1]);
  });
  await shared.use('a', async ({ sync, service, tank }) => {
    await sync.reconcile(service, TOKEN);
    expect([tank(), cloud.tank('a'), cloud.tank('b')]).toEqual([7, 7, 1]);
  });
});

describe('a full device', () => {
  const full = () =>
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });

  test('still sends progress to the account', async () => {
    const cloud = new Cloud();
    await new Device(cloud).use('a', async ({ play, sync, service }) => {
      play(1);
      await sync.pushIfChanged(service, TOKEN);
      const spy = full();
      play(6);
      cloud.failing = 'refuse';
      await sync.pushIfChanged(service, TOKEN);
      expect(sync.getStatus().problems).toMatchObject([{ gameId: GAME, onDevice: false }]);
      cloud.failing = 'no';
      await sync.pushIfChanged(service, TOKEN);
      expect(cloud.tank()).toBe(6);
      expect(sync.getStatus().problems).toEqual([]);
      spy.mockRestore();
      play(6);
    });
  });

  test('changes nothing when the copy not picked cannot be kept', async () => {
    const cloud = new Cloud();
    await new Device(cloud).use('a', async ({ play, sync, service, tank }) => {
      play(4);
      await cloud.as('a').upsertGameSave(GAME, { unlocked: 20 }, {});
      await sync.prepare(service, TOKEN, GAME);
      const spy = full();
      expect(await sync.resolveConflict(service, TOKEN, GAME, 'other')).toBe('no-space');
      expect([cloud.tank(), tank()]).toEqual([20, 4]);
      spy.mockRestore();
      expect(await sync.resolveConflict(service, TOKEN, GAME, 'other')).toBe('done');
      expect(tank()).toBe(20);
    });
  });
});

test('the old device-wide Crystal Caverns save is offered, once per account', async () => {
  const cloud = new Cloud();
  localStorage.setItem(LEGACY_KEYS.progress, '{"unlockedLevels":4}');
  const sync = new GameSaveSync('a');
  const asked = await sync.prepare(cloud.as('a'), TOKEN, 'platform-adventure');
  expect(asked).toEqual({
    state: 'offer',
    offer: { gameId: 'platform-adventure', title: 'Crystal Caverns' },
  });
  expect(sync.adoptGuestSave('platform-adventure')).toBe(true);
  await sync.pushIfChanged(cloud.as('a'), TOKEN);
  expect(cloud.rows.get('a/platform-adventure')?.payload).toMatchObject({
    progress: { unlockedLevels: 4 },
  });
  expect(localStorage.getItem(LEGACY_KEYS.progress)).toBe('{"unlockedLevels":4}');

  const other = new GameSaveSync('b');
  other.declineGuestSave('platform-adventure');
  expect(await other.prepare(cloud.as('b'), TOKEN, 'platform-adventure')).toEqual({ state: 'ready' });
});
