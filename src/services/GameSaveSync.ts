// Keeps each game's save on this device and in the player's account the same.
// The device copy is what the game reads and writes; this layer mirrors it to
// the game_saves table.
//
// The rules:
// - A chosen game's save is fetched before the game reads it (prepare).
// - A write names the revision it was based on, and the server refuses a stale
//   one. A database without migration 006 has no revisions, so there the stored
//   save is read again just before it is replaced.
// - When both sides changed, nothing is written: both copies are kept and the
//   player picks. The copy not picked is kept on this device, and in the account
//   when it was the account's.
// - A save a game is playing from is never replaced under it (setActiveGame).
// - Saves are state, never currency: rewards ride trusted session metrics.

import { AVAILABLE_GAMES } from '@/data/Games';
import { GAME_DEFINITIONS } from '@/games/definitions';
import { readLegacySave } from '@/games/platform-adventure/systems/legacySave';
import { gameSaveKey, MAX_SAVE_BYTES } from '@/games/shared/save/GameSave';
import {
  clearSide,
  peekSide,
  peekSlot,
  replaceSlot,
  sideTime,
  slotTime,
} from '@/games/shared/save/saveSlot';
import { isOnlyInMemory, readDevice, removeDevice, writeDevice } from '@/lib/deviceStorage';
import type { Json } from '@/lib/supabase.types';
import type { CloudSave, SupabaseArcadeService } from '@/services/SupabaseArcadeService';
import { describeSave } from '@/services/saveProgress';

const META_PREFIX = 'hacktivate-game-save-sync-v1';
const COPIES_PREFIX = 'hna-save-copies';
const GUEST_OWNER = 'guest';
const MAX_COPIES = 3;
/** Slower than this counts as unreachable. */
const REQUEST_TIMEOUT_MS = 8_000;

export interface SyncedGameSave {
  gameId: string;
  /** Shown to the player. */
  title: string;
  storageKeyFor: (ownerId: string) => string;
  /** A save from before this game had accounts, in today's shape. */
  legacyCopy?: () => string | null;
}

export const SYNCED_GAME_SAVES: SyncedGameSave[] = [
  {
    gameId: 'dungeon-crawl',
    title: 'Dungeon Crawl',
    storageKeyFor: owner => `dungeon-crawl-save:${owner}`,
  },
  ...Object.values(GAME_DEFINITIONS)
    .filter(definition => definition.save)
    .map(({ id }) => ({
      gameId: id,
      title: AVAILABLE_GAMES.find(game => game.id === id)?.title ?? id,
      storageKeyFor: (owner: string) => gameSaveKey(id, owner),
      ...(id === 'platform-adventure' && { legacyCopy: readLegacySave }),
    })),
];

export interface GuestSaveOffer {
  gameId: string;
  title: string;
}

/** Why a save has not reached the account. */
export type SaveProblem = 'unreachable' | 'too-large' | 'unreadable';

export interface SaveCopy {
  label: string;
  /** ISO time, or null when it was never recorded. */
  savedAt: string | null;
  progress: string;
}

/** Two copies of one save. `here` is what the game would load now. */
export interface SaveConflict {
  gameId: string;
  title: string;
  here: SaveCopy;
  other: SaveCopy;
}

export interface KeptCopy extends SaveCopy {
  gameId: string;
  title: string;
  /** Names it for restoreCopy. */
  keptAt: string;
}

export interface SaveStatus {
  saving: boolean;
  problems: Array<{ gameId: string; title: string; problem: SaveProblem; onDevice: boolean }>;
  conflicts: SaveConflict[];
  copies: KeptCopy[];
}

export const EMPTY_SAVE_STATUS: SaveStatus = {
  saving: false,
  problems: [],
  conflicts: [],
  copies: [],
};

export type PrepareResult =
  | { state: 'ready' }
  | { state: 'unreachable' }
  | { state: 'offer'; offer: GuestSaveOffer }
  | { state: 'conflict'; conflict: SaveConflict };

/** 'no-space': nothing was changed, because the other copy could not be kept. */
export type ChoiceResult = 'done' | 'changed-again' | 'unreachable' | 'no-space';

interface SyncMeta {
  lastSyncedHash: string | null;
  serverUpdatedAt: string | null;
  /** The account revision this device's copy descends from. */
  revision: number | null;
  /** Sent and not confirmed: how a save whose answer was lost is recognised. */
  sent: Array<{ id: string; hash: string }>;
  guestMigrationResolved: boolean;
}

const EMPTY_META: SyncMeta = {
  lastSyncedHash: null,
  serverUpdatedAt: null,
  revision: null,
  sent: [],
  guestMigrationResolved: false,
};

interface StoredCopy {
  raw: string;
  savedAt: string | null;
  keptAt: string;
  label: string;
}

/** djb2 — cheap change detection for the sidecar, not a security boundary. */
export const hashSavePayload = (text: string): string => {
  let hash = 5381;
  for (let i = 0; i < text.length; i++) {
    hash = ((hash << 5) + hash + text.charCodeAt(i)) | 0;
  }
  return (hash >>> 0).toString(16);
};

/** The same text for the same content: the database reorders keys. */
const canonical = (value: unknown): string =>
  JSON.stringify(value, (_key, entry: unknown) =>
    entry && typeof entry === 'object' && !Array.isArray(entry)
      ? Object.fromEntries(
          Object.entries(entry).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
        )
      : entry
  );

const parseObject = (raw: string): Json | null => {
  try {
    const parsed = JSON.parse(raw) as Json;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

const withTimeout = <T>(request: Promise<T>): Promise<T> => {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => reject(new Error('Timed out.')), REQUEST_TIMEOUT_MS);
  });
  return Promise.race([request, timeout]).finally(() => clearTimeout(timer));
};

const newWriteId = (): string =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

type Settled = 'synced' | 'push' | 'conflict' | 'offer' | 'unusable';

export class GameSaveSync {
  private activeGame: string | null = null;
  private readonly queues = new Map<string, Promise<unknown>>();
  /** Account copies waiting for the player's choice. */
  private readonly diverged = new Map<string, CloudSave>();
  private readonly problems = new Map<string, SaveProblem>();
  private readonly unsent = new Set<string>();
  private readonly busy = new Set<string>();
  private readonly listeners = new Set<(status: SaveStatus) => void>();
  private lastShown = '';

  constructor(
    private readonly userId: string,
    private readonly games: SyncedGameSave[] = SYNCED_GAME_SAVES
  ) {}

  // ---- What the hub shows -------------------------------------------------

  onStatus(listener: (status: SaveStatus) => void): () => void {
    this.listeners.add(listener);
    listener(this.getStatus());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private changed(): void {
    if (this.listeners.size === 0) return;
    const status = this.getStatus();
    // Games save often; the hub only redraws when there is something new to say.
    const shown = JSON.stringify(status);
    if (shown === this.lastShown) return;
    this.lastShown = shown;
    this.listeners.forEach(listener => listener(status));
  }

  getStatus(): SaveStatus {
    const conflicts = this.games
      .map(game => this.describeConflict(game))
      .filter((conflict): conflict is SaveConflict => conflict !== null);
    return {
      saving:
        this.busy.size > 0 ||
        [...this.unsent].some(id => !this.problems.has(id) && !this.diverged.has(id)),
      problems: this.games.flatMap(({ gameId, title, storageKeyFor }) => {
        const problem = this.problems.get(gameId);
        const onDevice = !isOnlyInMemory(storageKeyFor(this.userId));
        return problem ? [{ gameId, title, problem, onDevice }] : [];
      }),
      conflicts,
      copies: this.games.flatMap(game =>
        this.readCopies(game.gameId).map(copy => ({
          gameId: game.gameId,
          title: game.title,
          label: copy.label,
          keptAt: copy.keptAt,
          savedAt: copy.savedAt,
          progress: describeSave(game.gameId, parseObject(copy.raw)),
        }))
      ),
    };
  }

  private describeConflict(game: SyncedGameSave): SaveConflict | null {
    const key = game.storageKeyFor(this.userId);
    const describe = (label: string, raw: string | null, savedAt: string | null): SaveCopy => ({
      label,
      savedAt,
      progress: describeSave(game.gameId, raw === null ? null : parseObject(raw)),
    });
    const side = peekSide(key);
    const base = { gameId: game.gameId, title: game.title };
    if (side !== null) {
      return {
        ...base,
        here: describe('Saved by your other tab', peekSlot(key), slotTime(key)),
        other: describe('Saved by the older tab', side, sideTime(key)),
      };
    }
    const server = this.diverged.get(game.gameId);
    if (!server) return null;
    return {
      ...base,
      here: describe('In this browser', peekSlot(key), slotTime(key)),
      other: {
        label: 'In your account',
        savedAt: server.updated_at,
        progress: describeSave(game.gameId, server.payload),
      },
    };
  }

  // ---- What this device remembers -----------------------------------------

  private metaKey(gameId: string): string {
    return `${META_PREFIX}:${this.userId}:${gameId}`;
  }

  private readMeta(gameId: string): SyncMeta {
    const parsed = parseObject(readDevice(this.metaKey(gameId)) ?? '') as Partial<SyncMeta> | null;
    if (!parsed) return { ...EMPTY_META };
    const text = (value: unknown) => (typeof value === 'string' ? value : null);
    return {
      lastSyncedHash: text(parsed.lastSyncedHash),
      serverUpdatedAt: text(parsed.serverUpdatedAt),
      revision: typeof parsed.revision === 'number' ? parsed.revision : null,
      sent: Array.isArray(parsed.sent) ? parsed.sent : [],
      guestMigrationResolved: parsed.guestMigrationResolved === true,
    };
  }

  private writeMeta(gameId: string, change: Partial<SyncMeta>): SyncMeta {
    const meta = { ...this.readMeta(gameId), ...change };
    writeDevice(this.metaKey(gameId), JSON.stringify(meta));
    return meta;
  }

  private markSynced(
    gameId: string,
    hash: string,
    server: { updatedAt: string; revision?: number }
  ): void {
    this.writeMeta(gameId, {
      lastSyncedHash: hash,
      serverUpdatedAt: server.updatedAt,
      revision: server.revision ?? null,
      sent: [],
    });
    this.problems.delete(gameId);
    this.diverged.delete(gameId);
    this.noteLocal(gameId);
  }

  /** Is there progress here that the account does not have? */
  private noteLocal(gameId: string): boolean {
    const game = this.games.find(entry => entry.gameId === gameId);
    const raw = game ? peekSlot(game.storageKeyFor(this.userId)) : null;
    const unsent =
      raw !== null && hashSavePayload(raw) !== this.readMeta(gameId).lastSyncedHash;
    if (unsent) this.unsent.add(gameId);
    else this.unsent.delete(gameId);
    return unsent;
  }

  /** A game in this tab saved. Answers which one, when it is this account's. */
  noteSaved(slotKey: string): string | null {
    const game = this.games.find(entry => entry.storageKeyFor(this.userId) === slotKey);
    if (!game) return null;
    this.noteLocal(game.gameId);
    this.changed();
    return game.gameId;
  }

  /** The game being played, whose save must not be replaced under it. */
  setActiveGame(gameId: string | null): void {
    this.activeGame = gameId;
  }

  isSynced(gameId: string): boolean {
    return this.games.some(game => game.gameId === gameId);
  }

  // ---- Syncing ------------------------------------------------------------

  /** One thing at a time per game. */
  private inTurn<T>(gameId: string, work: () => Promise<T>): Promise<T> {
    const previous = this.queues.get(gameId) ?? Promise.resolve();
    const next = previous
      .catch(() => undefined)
      .then(async () => {
        this.busy.add(gameId);
        this.changed();
        try {
          return await work();
        } finally {
          this.busy.delete(gameId);
          this.changed();
        }
      });
    this.queues.set(gameId, next);
    return next;
  }

  private guestCopy(game: SyncedGameSave): string | null {
    return peekSlot(game.storageKeyFor(GUEST_OWNER)) ?? game.legacyCopy?.() ?? null;
  }

  /** Recognise a stored save as one this device sent, whose answer was lost. */
  private recognise(gameId: string, server: CloudSave): SyncMeta {
    const meta = this.readMeta(gameId);
    const sent =
      meta.sent.find(write => write.id === server.write_id) ??
      // No write ids before 006: go by content. An unchanged save is then sent
      // once more, which is harmless.
      (server.revision === undefined
        ? meta.sent.find(write => write.hash === hashSavePayload(canonical(server.payload)))
        : undefined);
    if (!sent) return meta;
    return this.writeMeta(gameId, {
      lastSyncedHash: sent.hash,
      serverUpdatedAt: server.updated_at,
      revision: server.revision ?? null,
      sent: [],
    });
  }

  private isKnownVersion(meta: SyncMeta, server: CloudSave): boolean {
    return meta.revision !== null && server.revision !== undefined
      ? meta.revision === server.revision
      : meta.serverUpdatedAt === server.updated_at;
  }

  private adopt(game: SyncedGameSave, server: CloudSave): void {
    // It waits: the game would go on from the old state and write over this one.
    if (this.activeGame === game.gameId) return;
    const text = JSON.stringify(server.payload);
    replaceSlot(game.storageKeyFor(this.userId), text, server.updated_at);
    this.markSynced(game.gameId, hashSavePayload(text), {
      updatedAt: server.updated_at,
      revision: server.revision,
    });
  }

  /** Compare both sides and bring this one up to date where that is safe. */
  private async settle(
    service: SupabaseArcadeService,
    accessToken: string,
    game: SyncedGameSave
  ): Promise<{ outcome: Settled; server: CloudSave | null }> {
    const key = game.storageKeyFor(this.userId);
    if (peekSide(key) !== null) return { outcome: 'conflict', server: null };

    const server = await withTimeout(
      service.fetchGameSave(this.userId, game.gameId, { accessToken })
    );
    if (this.problems.get(game.gameId) === 'unreachable') this.problems.delete(game.gameId);
    const answer = (outcome: Settled) => ({ outcome, server });
    const raw = peekSlot(key);

    if (!server) {
      this.diverged.delete(game.gameId);
      if (raw !== null) return answer('push');
      const offered =
        !this.readMeta(game.gameId).guestMigrationResolved && this.guestCopy(game) !== null;
      return answer(offered ? 'offer' : 'synced');
    }

    const meta = this.recognise(game.gameId, server);
    if (raw === null) {
      this.adopt(game, server);
      return answer('synced');
    }

    const known = this.isKnownVersion(meta, server);
    const local = parseObject(raw);
    if (local === null) {
      // Damaged beyond reading. Keep the text, in case someone can mend it.
      if (!this.keepCopy(game.gameId, raw, slotTime(key), 'Could not be read')) {
        return answer('unusable');
      }
      this.adopt(game, server);
      return answer('synced');
    }

    const localChanged = hashSavePayload(raw) !== meta.lastSyncedHash;
    if (known) {
      this.diverged.delete(game.gameId);
      if (localChanged) return answer('push');
      this.markSynced(game.gameId, hashSavePayload(raw), {
        updatedAt: server.updated_at,
        revision: server.revision,
      });
      return answer('synced');
    }
    if (canonical(local) === canonical(server.payload)) {
      this.markSynced(game.gameId, hashSavePayload(raw), {
        updatedAt: server.updated_at,
        revision: server.revision,
      });
      return answer('synced');
    }
    if (!localChanged) {
      this.adopt(game, server);
      return answer('synced');
    }
    this.diverged.set(game.gameId, server);
    return answer('conflict');
  }

  /** Send this device's copy as the next version after `base`. */
  private async send(
    service: SupabaseArcadeService,
    accessToken: string,
    game: SyncedGameSave,
    base: number | null,
    keepReplaced = false
  ): Promise<'saved' | 'conflict' | 'unusable' | 'no-revisions'> {
    const { gameId } = game;
    const raw = peekSlot(game.storageKeyFor(this.userId));
    const payload = raw === null ? null : parseObject(raw);
    if (raw === null || payload === null) {
      this.problems.set(gameId, 'unreadable');
      return 'unusable';
    }
    // Blob measures UTF-8 bytes; string length counts UTF-16 units.
    if (new Blob([raw]).size > MAX_SAVE_BYTES) {
      console.warn('Game save is too large to sync to the account.');
      this.problems.set(gameId, 'too-large');
      return 'unusable';
    }

    const hash = hashSavePayload(raw);
    if (base !== null) {
      const { sent } = this.readMeta(gameId);
      const write = sent.find(entry => entry.hash === hash) ?? { id: newWriteId(), hash };
      // On disk before it leaves, so a lost answer is not mistaken for another device.
      this.writeMeta(gameId, {
        sent: [...sent.filter(entry => entry !== write), write].slice(-8),
      });
      const result = await withTimeout(
        service.saveGame(
          gameId,
          payload,
          { baseRevision: base, writeId: write.id, keepReplaced },
          { accessToken }
        )
      );
      if (result?.status === 'saved') {
        this.markSynced(gameId, hash, result);
        return 'saved';
      }
      if (result?.status === 'conflict') {
        this.diverged.set(gameId, result.server);
        return 'conflict';
      }
      if (base > 0) return 'no-revisions';
    }

    this.writeMeta(gameId, {
      sent: [{ id: '', hash: hashSavePayload(canonical(payload)) }],
    });
    const updatedAt = await withTimeout(
      service.upsertGameSave(gameId, payload, { accessToken })
    );
    this.markSynced(gameId, hash, { updatedAt });
    return 'saved';
  }

  /** Settle, then send if this device is ahead. */
  private async syncGame(
    service: SupabaseArcadeService,
    accessToken: string,
    game: SyncedGameSave
  ): Promise<Settled> {
    const { outcome, server } = await this.settle(service, accessToken, game);
    if (outcome !== 'push') return outcome;
    const sent = await this.send(
      service,
      accessToken,
      game,
      server ? (server.revision ?? null) : 0
    );
    return sent === 'saved' ? 'synced' : sent === 'conflict' ? 'conflict' : 'unusable';
  }

  private failed(gameId: string, error: unknown): void {
    console.warn(`Game save sync failed for ${gameId}:`, error);
    this.problems.set(gameId, 'unreachable');
  }

  /**
   * Call before a game reads its save. 'unreachable' means the account's copy
   * is unknown, never that there is none.
   */
  async prepare(
    service: SupabaseArcadeService,
    accessToken: string,
    gameId: string
  ): Promise<PrepareResult> {
    const game = this.games.find(entry => entry.gameId === gameId);
    if (!game) return { state: 'ready' };
    const outcome = await this.inTurn(gameId, async () => {
      try {
        return (await this.settle(service, accessToken, game)).outcome;
      } catch (error) {
        this.failed(gameId, error);
        return null;
      }
    });
    if (outcome === null) return { state: 'unreachable' };
    if (outcome === 'offer') return { state: 'offer', offer: { gameId, title: game.title } };
    if (outcome === 'conflict') {
      const conflict = this.describeConflict(game);
      if (conflict) return { state: 'conflict', conflict };
    }
    // The game can read its save now; sending it need not hold the player up.
    if (outcome === 'push') void this.pushIfChanged(service, accessToken, gameId);
    return { state: 'ready' };
  }

  /**
   * Sign-in reconciliation for every registered game. Returns any pending
   * one-time guest-save migration offers for the UI to surface.
   */
  async reconcile(
    service: SupabaseArcadeService,
    accessToken: string
  ): Promise<GuestSaveOffer[]> {
    const offers: GuestSaveOffer[] = [];
    this.games.forEach(game => this.noteLocal(game.gameId));

    let failures = 0;
    for (const game of this.games) {
      if (failures >= 2) {
        // No connection: do not wait out a timeout for every game.
        if (this.unsent.has(game.gameId)) this.problems.set(game.gameId, 'unreachable');
        continue;
      }
      await this.inTurn(game.gameId, async () => {
        try {
          const outcome = await this.syncGame(service, accessToken, game);
          if (outcome === 'offer') offers.push({ gameId: game.gameId, title: game.title });
          failures = 0;
        } catch (error) {
          failures += 1;
          this.failed(game.gameId, error);
        }
      });
    }
    this.changed();

    return offers;
  }

  /** Send any saves whose content changed since the last sync. */
  async pushIfChanged(
    service: SupabaseArcadeService,
    accessToken: string,
    gameId?: string
  ): Promise<void> {
    for (const game of this.games) {
      if (gameId && game.gameId !== gameId) continue;
      if (!this.noteLocal(game.gameId)) {
        // Only the reading failed earlier; there is nothing of the player's to send.
        if (this.problems.delete(game.gameId)) this.changed();
        continue;
      }
      await this.inTurn(game.gameId, async () => {
        // It may have gone out while this waited its turn.
        if (!this.noteLocal(game.gameId) || this.describeConflict(game)) return;
        try {
          const { revision } = this.readMeta(game.gameId);
          if (revision === null) {
            await this.syncGame(service, accessToken, game);
            return;
          }
          const sent = await this.send(service, accessToken, game, revision);
          // Refused: perhaps by this device's own save, whose answer was lost.
          if (sent === 'conflict' || sent === 'no-revisions') {
            await this.syncGame(service, accessToken, game);
          }
        } catch (error) {
          this.failed(game.gameId, error);
        }
      });
    }
  }

  // ---- The player's choices -----------------------------------------------

  private copiesKey(gameId: string): string {
    return `${COPIES_PREFIX}:${this.userId}:${gameId}`;
  }

  private readCopies(gameId: string): StoredCopy[] {
    try {
      const parsed = JSON.parse(readDevice(this.copiesKey(gameId)) ?? '[]') as StoredCopy[];
      return Array.isArray(parsed) ? parsed.filter(copy => typeof copy?.raw === 'string') : [];
    } catch {
      return [];
    }
  }

  /** False when it could not be written to disk; nothing may be replaced then. */
  private keepCopy(gameId: string, raw: string, savedAt: string | null, label: string): boolean {
    const key = this.copiesKey(gameId);
    const before = this.readCopies(gameId);
    if (before.some(copy => copy.raw === raw)) return true;
    const last = before[0] ? Date.parse(before[0].keptAt) : 0;
    const keptAt = new Date(Math.max(Date.now(), last + 1)).toISOString();
    const next = [{ raw, savedAt, keptAt, label }, ...before].slice(0, MAX_COPIES);
    if (writeDevice(key, JSON.stringify(next))) return true;
    if (before.length > 0) writeDevice(key, JSON.stringify(before));
    else removeDevice(key);
    return false;
  }

  /** Go on with one copy; the other is kept. */
  async resolveConflict(
    service: SupabaseArcadeService,
    accessToken: string,
    gameId: string,
    pick: 'here' | 'other'
  ): Promise<ChoiceResult> {
    const game = this.games.find(entry => entry.gameId === gameId);
    if (!game) return 'done';
    return this.inTurn(gameId, async () => {
      try {
        const key = game.storageKeyFor(this.userId);
        const raw = peekSlot(key);
        const side = peekSide(key);
        if (side !== null) {
          const dropped = pick === 'here' ? side : raw;
          const droppedAt = pick === 'here' ? sideTime(key) : slotTime(key);
          if (dropped !== null && !this.keepCopy(gameId, dropped, droppedAt, 'From another tab')) {
            return 'no-space';
          }
          if (pick === 'other') replaceSlot(key, side, sideTime(key));
          clearSide(key);
          const outcome = await this.syncGame(service, accessToken, game);
          return outcome === 'conflict' ? 'changed-again' : 'done';
        }

        const server = this.diverged.get(gameId);
        if (!server) return 'done';
        const revision = server.revision ?? null;

        if (pick === 'here') {
          const kept = this.keepCopy(
            gameId,
            JSON.stringify(server.payload),
            server.updated_at,
            'From your account'
          );
          // The database keeps it as well, when it can.
          if (!kept && revision === null) return 'no-space';
          if (revision === null) {
            // No revisions: look once more before writing over it.
            const now = await withTimeout(
              service.fetchGameSave(this.userId, gameId, { accessToken })
            );
            if (now && now.updated_at !== server.updated_at) {
              this.diverged.set(gameId, now);
              return 'changed-again';
            }
          }
          const sent = await this.send(service, accessToken, game, revision, true);
          return sent === 'saved' ? 'done' : 'changed-again';
        }

        if (
          raw !== null &&
          !this.keepCopy(gameId, raw, slotTime(key), 'From this browser')
        ) {
          return 'no-space';
        }
        this.adopt(game, server);
        return 'done';
      } catch (error) {
        this.failed(gameId, error);
        return 'unreachable';
      }
    });
  }

  /** Bring a kept copy back. The save it replaces is kept in turn. */
  restoreCopy(gameId: string, keptAt: string): ChoiceResult {
    const game = this.games.find(entry => entry.gameId === gameId);
    const copy = this.readCopies(gameId).find(entry => entry.keptAt === keptAt);
    if (!game || !copy || this.activeGame === gameId || this.describeConflict(game)) {
      return 'changed-again';
    }
    const key = game.storageKeyFor(this.userId);
    const raw = peekSlot(key);
    const rest = this.readCopies(gameId).filter(entry => entry.keptAt !== keptAt);
    const replaced =
      raw === null
        ? []
        : [
            {
              raw,
              savedAt: slotTime(key),
              keptAt: new Date().toISOString(),
              label: 'Before you brought a copy back',
            },
          ];
    const before = readDevice(this.copiesKey(gameId)) ?? '[]';
    if (!writeDevice(this.copiesKey(gameId), JSON.stringify([...replaced, ...rest]))) {
      writeDevice(this.copiesKey(gameId), before);
      return 'no-space';
    }
    replaceSlot(key, copy.raw, copy.savedAt);
    this.noteLocal(gameId);
    this.changed();
    return 'done';
  }

  /**
   * Adopt this device's guest save into the signed-in account's local slot.
   * Returns true when a valid guest save was copied (caller then pushes).
   */
  adoptGuestSave(gameId: string): boolean {
    const game = this.games.find(entry => entry.gameId === gameId);
    if (!game) return false;

    const guestRaw = this.guestCopy(game);
    const key = game.storageKeyFor(this.userId);
    const usable = guestRaw !== null && parseObject(guestRaw) !== null;
    // A save made since the offer appeared is the player's own: leave it.
    const free = peekSlot(key) === null;
    if (usable && free) {
      replaceSlot(key, guestRaw, slotTime(game.storageKeyFor(GUEST_OWNER)));
      this.noteLocal(gameId);
    }
    this.writeMeta(gameId, { guestMigrationResolved: true });
    this.changed();
    return usable && free;
  }

  /** Decline the offer — it never comes back for this account. */
  declineGuestSave(gameId: string): void {
    this.writeMeta(gameId, { guestMigrationResolved: true });
  }
}
