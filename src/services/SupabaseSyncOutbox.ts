// What the server has not confirmed yet: finished runs, purchases and small
// syncs, in the order they happened. Each entry has its own storage key, so tabs
// never write over each other's, and it stays there, under the account that
// earned it, until the server answers.

import {
  deviceKeys,
  isOnlyInMemory,
  keepReserve,
  readDevice,
  removeDevice,
  writeDevice,
} from '@/lib/deviceStorage';
import type { Earning } from '@/lib/earnings';
import type {
  PlayerStateUpsertInput,
  SupabaseArcadeService,
  TrustedChallengeSyncInput,
  TrustedSessionMetrics,
  TrustedWalletMutationResult,
} from '@/services/SupabaseArcadeService';
import { TrustedProgressionRequestError } from '@/services/SupabaseArcadeService';

const ENTRY_PREFIX = 'hacktivate-sync-op-v2:';
/** One list for the whole queue, before entries had their own keys. */
const LEGACY_KEY = 'hacktivate-supabase-sync-outbox-v1';
/** A run another tab is still finishing is left to that tab for this long. */
const DRAFT_GRACE_MS = 10_000;
/** A run for a game the account does not own is kept this long for its unlock. */
const UNLOCK_WAIT_MS = 24 * 60 * 60 * 1000;

export type OutboxOperation =
  | {
      kind: 'profile-sync';
      /** Entries from older versions also carry a name, which is not sent. */
      payload: { id: string; avatar: string };
    }
  | {
      kind: 'player-state-sync';
      payload: PlayerStateUpsertInput;
    }
  | {
      kind: 'trusted-challenge-sync';
      payload: TrustedChallengeSyncInput[];
    }
    | {
        kind: 'trusted-session-record';
        payload: {
          gameId: string;
          score: number;
          pickups: number;
          timePlayedMs: number;
          metrics?: TrustedSessionMetrics;
          clientMutationId: string;
          earnings?: Earning[];
        };
      }
  | {
      kind: 'trusted-achievement-claim';
      payload: {
        achievementIds: string[];
      };
    }
  | {
      kind: 'trusted-challenge-claim';
      payload: {
        challengeId: string;
        progress: number;
      };
    }
  | {
      kind: 'trusted-tier-unlock';
      payload: {
        tier: number;
        /** The price the player agreed to. */
        cost?: number;
      };
    }
  | {
      kind: 'trusted-game-unlock';
      payload: {
        gameId: string;
        cost?: number;
      };
    };

export type StoredOutboxOperation = OutboxOperation & {
  ownerId: string;
  id: string;
  createdAt: string;
  updatedAt: string;
  /** Order of play. Entries from the old list have none and come first. */
  seq?: number;
  /** A run whose results are not final yet. */
  draft?: boolean;
  retryCount: number;
  lastError?: string;
};

/** What became of one entry. 'waiting' means it is still queued. */
export type Delivery =
  | { status: 'sent'; result: unknown }
  | { status: 'refused'; error: TrustedProgressionRequestError }
  /** `held`: the server answered, and says why it cannot take the run yet. */
  | { status: 'waiting'; held?: string };

export interface SyncOutboxDiagnostics {
  pendingCount: number;
  failedCount: number;
  highestRetryCount: number;
  lastError: string | null;
  lastErrorAt: string | null;
  /** Some of it is only in this page: closing it would lose that. */
  onlyInMemory: boolean;
}

/** For entries nobody is waiting for: replays of something queued earlier. */
interface FlushCallbacks {
  onBalanceReconciled?: (balance: number) => void;
  /** A queued run reached the server: rewards may have been paid. */
  onSessionRecorded?: (result: TrustedWalletMutationResult) => void;
  /** A queued run was refused and dropped. */
  onSessionRejected?: (reason: string) => void;
  /** A queued unlock was refused and dropped. */
  onUnlockRefused?: (
    entry: StoredOutboxOperation,
    error: TrustedProgressionRequestError
  ) => void;
  /** A queued unlock earned achievements. */
  onAchievementsGranted?: (achievementIds: string[]) => void;
  onUnlockStateReconciled?: (unlockedTiers: number[], unlockedGames: string[]) => void;
}

const isUnlock = (kind: OutboxOperation['kind']): boolean =>
  kind === 'trusted-tier-unlock' || kind === 'trusted-game-unlock';

/** Nothing the player would miss: a failure here must not hold up a reward. */
const isMinor = (kind: OutboxOperation['kind']): boolean =>
  kind === 'profile-sync' || kind === 'trusted-challenge-sync';

/** A run for a game the server does not have as unlocked. */
const isNotUnlocked = (kind: OutboxOperation['kind'], error: unknown): boolean =>
  kind === 'trusted-session-record' &&
  error instanceof TrustedProgressionRequestError &&
  error.code === 'not_unlocked';

/** The answers that mean "never". A run is only given up when it is invalid. */
const isRefusal = (kind: OutboxOperation['kind'], error: unknown): boolean =>
  error instanceof TrustedProgressionRequestError &&
  (kind === 'trusted-session-record' ? [400, 413, 422] : [400, 404, 409, 413, 422]).includes(
    error.status
  );

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const createOperationId = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

const entryKey = (entry: { ownerId: string; id: string }): string =>
  `${ENTRY_PREFIX}${entry.ownerId}:${entry.id}`;

const readEntries = (raw: string | null): StoredOutboxOperation[] => {
  try {
    const parsed = JSON.parse(raw ?? '[]') as unknown;
    return (Array.isArray(parsed) ? parsed : [parsed])
      .filter(isRecord)
      .filter(entry => typeof entry.ownerId === 'string' && typeof entry.id === 'string')
      // Browsers may no longer write player_state, so these old entries can
      // never succeed.
      .filter(entry => entry.kind !== 'player-state-sync')
      .map(entry => entry as StoredOutboxOperation);
  } catch (error) {
    console.warn('Failed to load Supabase sync outbox:', error);
    return [];
  }
};

/** Give each entry of the old list its own key. A second time changes nothing. */
const splitLegacyList = (): void => {
  const raw = readDevice(LEGACY_KEY);
  if (raw === null) return;
  const stored = readEntries(raw).map((entry, index) =>
    writeDevice(entryKey(entry), JSON.stringify({ ...entry, seq: entry.seq ?? index }))
  );
  if (stored.every(Boolean)) removeDevice(LEGACY_KEY);
};

export class SupabaseSyncOutbox {
  private listeners: Array<(queue: StoredOutboxOperation[]) => void> = [];
  private waiters = new Map<string, Array<(delivery: Delivery) => void>>();
  private openDrafts = new Set<string>();
  private flushing = new Map<string, Promise<unknown>>();

  constructor(private ownerId: string | null = null) {}

  setOwner(ownerId: string | null) {
    if (ownerId !== this.ownerId) this.openDrafts.clear();
    this.ownerId = ownerId;
    this.notify();
  }

  private readAll(ownerId: string | null): StoredOutboxOperation[] {
    if (typeof window === 'undefined' || !ownerId) return [];
    splitLegacyList();
    return deviceKeys(`${ENTRY_PREFIX}${ownerId}:`)
      .flatMap(key => readEntries(readDevice(key)))
      .sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0) || a.createdAt.localeCompare(b.createdAt));
  }

  private write(entry: StoredOutboxOperation): void {
    writeDevice(entryKey(entry), JSON.stringify(entry));
  }

  private notify() {
    const snapshot = this.getItems();
    this.listeners.forEach(listener => listener(snapshot));
  }

  /** Another tab changed the queue. */
  refresh() {
    this.notify();
  }

  getItems(): StoredOutboxOperation[] {
    return this.readAll(this.ownerId);
  }

  getPendingCount(): number {
    return this.getItems().length;
  }

  getDiagnostics(): SyncOutboxDiagnostics {
    const ownedQueue = this.getItems();
    const failedEntries = ownedQueue.filter(entry => Boolean(entry.lastError));
    const latestFailedEntry = [...failedEntries].sort((left, right) =>
      right.updatedAt.localeCompare(left.updatedAt)
    )[0];

    return {
      pendingCount: ownedQueue.length,
      failedCount: failedEntries.length,
      highestRetryCount: ownedQueue.reduce(
        (highest, entry) => Math.max(highest, entry.retryCount),
        0
      ),
      lastError: latestFailedEntry?.lastError ?? null,
      lastErrorAt: latestFailedEntry?.updatedAt ?? null,
      onlyInMemory: ownedQueue.some(entry => isOnlyInMemory(entryKey(entry))),
    };
  }

  onChanged(callback: (queue: StoredOutboxOperation[]) => void): () => void {
    this.listeners.push(callback);
    callback(this.getItems());

    return () => {
      const index = this.listeners.indexOf(callback);
      if (index >= 0) {
        this.listeners.splice(index, 1);
      }
    };
  }

  /**
   * Keep an operation until the server confirms it. A `draft` is a run whose
   * game is about to clear what it earned; queue the same run again, without
   * the option, once its results are final. `ownerId` is who earned it, when
   * that is no longer who is signed in.
   */
  enqueue(
    operation: OutboxOperation,
    options: { draft?: boolean; ownerId?: string } = {}
  ): StoredOutboxOperation {
    const ownerId = options.ownerId ?? this.ownerId;
    if (!ownerId) {
      throw new Error('Cannot queue a Supabase sync operation without an account owner.');
    }
    const timestamp = new Date().toISOString();
    const queue = this.readAll(ownerId);
    const existing = this.findMergeCandidate(queue, operation);
    const entry: StoredOutboxOperation = existing
      ? this.mergeOperations(existing, operation, timestamp)
      : {
          ...operation,
          ownerId,
          id: createOperationId(),
          createdAt: timestamp,
          updatedAt: timestamp,
          // Later than everything queued, even if the clock was turned back.
          seq: Math.max(Date.now(), ...queue.map(item => (item.seq ?? 0) + 1)),
          retryCount: 0,
        };
    const stored: StoredOutboxOperation = { ...entry, draft: options.draft || undefined };
    if (options.draft) this.openDrafts.add(stored.id);
    else this.openDrafts.delete(stored.id);
    this.write(stored);
    this.notify();
    return stored;
  }

  /** Take back something the player no longer wants sent. */
  cancel(id: string) {
    this.remove(this.ownerId, id);
  }

  /** What becomes of an entry at the next flush. */
  waitFor(id: string): Promise<Delivery> {
    return new Promise(resolve => {
      this.waiters.set(id, [...(this.waiters.get(id) ?? []), resolve]);
    });
  }

  /** Nothing can be sent now: whoever is waiting goes on without an answer. */
  releaseWaiters() {
    [...this.waiters.keys()].forEach(id => this.tell(id, { status: 'waiting' }));
  }

  /** True when somebody was waiting for this. */
  private tell(id: string, delivery: Delivery): boolean {
    const waiting = this.waiters.get(id);
    this.waiters.delete(id);
    waiting?.forEach(resolve => resolve(delivery));
    return Boolean(waiting);
  }

  private findMergeCandidate(
    queue: StoredOutboxOperation[],
    operation: OutboxOperation
  ): StoredOutboxOperation | undefined {
    return queue.find(entry => {
      if (entry.kind !== operation.kind) {
        return false;
      }

      switch (operation.kind) {
        case 'profile-sync': {
          const existing = entry as Extract<
            StoredOutboxOperation,
            { kind: 'profile-sync' }
          >;
          return existing.payload.id === operation.payload.id;
        }
        case 'player-state-sync': {
          const existing = entry as Extract<
            StoredOutboxOperation,
            { kind: 'player-state-sync' }
          >;
          return existing.payload.userId === operation.payload.userId;
        }
        case 'trusted-challenge-sync':
          return true;
        case 'trusted-achievement-claim':
          return true;
        case 'trusted-challenge-claim': {
          const existing = entry as Extract<
            StoredOutboxOperation,
            { kind: 'trusted-challenge-claim' }
          >;
          return existing.payload.challengeId === operation.payload.challengeId;
        }
        case 'trusted-tier-unlock': {
          const existing = entry as Extract<
            StoredOutboxOperation,
            { kind: 'trusted-tier-unlock' }
          >;
          return existing.payload.tier === operation.payload.tier;
        }
        case 'trusted-game-unlock': {
          const existing = entry as Extract<
            StoredOutboxOperation,
            { kind: 'trusted-game-unlock' }
          >;
          return existing.payload.gameId === operation.payload.gameId;
        }
        case 'trusted-session-record': {
          const existing = entry as Extract<
            StoredOutboxOperation,
            { kind: 'trusted-session-record' }
          >;
          return (
            existing.payload.clientMutationId === operation.payload.clientMutationId
          );
        }
        default:
          return false;
      }
    });
  }

  private mergeOperations(
    existing: StoredOutboxOperation,
    incoming: OutboxOperation,
    timestamp: string
  ): StoredOutboxOperation {
    if (existing.kind !== incoming.kind) {
      return {
        ...existing,
        ...incoming,
        updatedAt: timestamp,
      } as StoredOutboxOperation;
    }

    switch (incoming.kind) {
      case 'trusted-achievement-claim': {
        const previous = existing as Extract<
          StoredOutboxOperation,
          { kind: 'trusted-achievement-claim' }
        >;
        return {
          ...previous,
          payload: {
            achievementIds: Array.from(
              new Set([
                ...previous.payload.achievementIds,
                ...incoming.payload.achievementIds,
              ])
            ),
          },
          updatedAt: timestamp,
        };
      }
      case 'trusted-challenge-claim': {
        const previous = existing as Extract<
          StoredOutboxOperation,
          { kind: 'trusted-challenge-claim' }
        >;
        return {
          ...previous,
          payload: {
            challengeId: incoming.payload.challengeId,
            progress: Math.max(previous.payload.progress, incoming.payload.progress),
          },
          updatedAt: timestamp,
        };
      }
      default:
        return {
          ...existing,
          payload: incoming.payload,
          updatedAt: timestamp,
        } as StoredOutboxOperation;
    }
  }

  private remove(ownerId: string | null, id: string) {
    if (!ownerId) return;
    removeDevice(entryKey({ ownerId, id }));
    this.notify();
  }

  private markFailure(entry: StoredOutboxOperation, error: unknown) {
    // Read again: the run may have been finished while its first version was sent.
    const [current] = readEntries(readDevice(entryKey(entry)));
    if (!current) return;
    this.write({
      ...current,
      retryCount: current.retryCount + 1,
      updatedAt: new Date().toISOString(),
      lastError: error instanceof Error ? error.message : String(error),
    });
    this.notify();
  }

  private send(
    service: SupabaseArcadeService,
    accessToken: string,
    entry: StoredOutboxOperation
  ): Promise<unknown> {
    const agreed = (cost?: number) => ({
      accessToken,
      ...(cost !== undefined && { expectedCost: cost }),
    });
    switch (entry.kind) {
      case 'profile-sync':
        return service.updateAvatar(entry.payload.id, entry.payload.avatar, { accessToken });
      case 'player-state-sync':
        return service.upsertPlayerState(entry.payload, { accessToken });
      case 'trusted-challenge-sync':
        return service.syncChallengesTrusted(entry.payload, { accessToken });
      case 'trusted-session-record':
        return service.recordTrustedGameSession(entry.payload, { accessToken });
      case 'trusted-achievement-claim':
        return service.claimAchievements(entry.payload.achievementIds, { accessToken });
      case 'trusted-challenge-claim':
        return service.claimChallenge(entry.payload.challengeId, entry.payload.progress, {
          accessToken,
        });
      case 'trusted-tier-unlock':
        return service.unlockTierTrusted(entry.payload.tier, agreed(entry.payload.cost));
      case 'trusted-game-unlock':
        return service.unlockGameTrusted(entry.payload.gameId, agreed(entry.payload.cost));
    }
  }

  private reportReplay(
    entry: StoredOutboxOperation,
    result: unknown,
    callbacks: FlushCallbacks
  ): void {
    if (isMinor(entry.kind) || entry.kind === 'player-state-sync') return;
    const answer = result as TrustedWalletMutationResult & {
      unlockedTiers: number[];
      unlockedGames: string[];
    };
    callbacks.onBalanceReconciled?.(answer.balance);
    if (entry.kind === 'trusted-session-record') callbacks.onSessionRecorded?.(answer);
    if (isUnlock(entry.kind)) {
      callbacks.onUnlockStateReconciled?.(answer.unlockedTiers, answer.unlockedGames);
      callbacks.onAchievementsGranted?.(answer.achievementIds ?? []);
    }
  }

  /**
   * Send the signed-in account's queue in order. Stops where the server cannot
   * be reached, so a purchase never overtakes the run that pays for it.
   */
  async flush(
    service: SupabaseArcadeService,
    accessToken: string,
    callbacks: FlushCallbacks = {}
  ): Promise<{ processed: number; remaining: number }> {
    const owner = this.ownerId;
    if (!owner) return { processed: 0, remaining: 0 };
    // Let a flush under way finish, then look for what it did not see.
    const previous = this.flushing.get(owner) ?? Promise.resolve();
    const run = previous
      .catch(() => undefined)
      .then(() => this.flushOwner(owner, service, accessToken, callbacks));
    this.flushing.set(owner, run);
    return run;
  }

  private async flushOwner(
    owner: string,
    service: SupabaseArcadeService,
    accessToken: string,
    callbacks: FlushCallbacks
  ) {
    let processed = 0;
    let runFailed = false;
    const tried = new Set<string>();
    const awaitingUnlock = new Set<string>();
    const next = () =>
      this.readAll(owner).find(
        entry =>
          !tried.has(entry.id) &&
          !this.openDrafts.has(entry.id) &&
          !(entry.draft && Date.now() - Date.parse(entry.updatedAt) < DRAFT_GRACE_MS) &&
          !(runFailed && isUnlock(entry.kind))
      );

    // Read afresh each time: other tabs and this one add to the queue meanwhile.
    for (let entry = next(); entry && this.ownerId === owner; entry = next()) {
      tried.add(entry.id);
      // Answers for an account that has since signed out are kept off the screen.
      const shown = () => this.ownerId === owner;
      try {
        const result = await this.send(service, accessToken, entry);
        processed += 1;
        this.remove(owner, entry.id);
        if (!this.tell(entry.id, { status: 'sent', result }) && shown()) {
          this.reportReplay(entry, result, callbacks);
        }
        // Runs played before this unlock arrived can be taken now.
        if (entry.kind === 'trusted-game-unlock') {
          awaitingUnlock.forEach(id => tried.delete(id));
          awaitingUnlock.clear();
        }
      } catch (error) {
        const notUnlocked = isNotUnlocked(entry.kind, error);
        // Its unlock may be queued behind it, so it blocks nothing.
        if (notUnlocked && Date.now() - Date.parse(entry.createdAt) < UNLOCK_WAIT_MS) {
          this.markFailure(entry, error);
          this.tell(entry.id, {
            status: 'waiting',
            held: (error as TrustedProgressionRequestError).message,
          });
          awaitingUnlock.add(entry.id);
          continue;
        }
        if (notUnlocked || isRefusal(entry.kind, error)) {
          const refusal = error as TrustedProgressionRequestError;
          console.warn('Discarding permanently rejected Supabase sync operation:', error);
          this.remove(owner, entry.id);
          if (this.tell(entry.id, { status: 'refused', error: refusal }) || !shown()) continue;
          if (entry.kind === 'trusted-session-record') {
            callbacks.onSessionRejected?.(refusal.message);
          } else if (isUnlock(entry.kind)) {
            callbacks.onUnlockRefused?.(entry, refusal);
          }
          continue;
        }
        this.markFailure(entry, error);
        if (isMinor(entry.kind)) continue;
        // The server answered but could not record this run. Others may do
        // better; purchases wait, because they may depend on its coins.
        if (
          entry.kind === 'trusted-session-record' &&
          error instanceof TrustedProgressionRequestError &&
          error.status >= 500
        ) {
          runFailed = true;
          continue;
        }
        break;
      }
    }

    const left = this.readAll(owner);
    left.forEach(entry => this.tell(entry.id, { status: 'waiting' }));
    const remaining = left.length;
    if (remaining === 0) keepReserve();
    return { processed, remaining };
  }
}
