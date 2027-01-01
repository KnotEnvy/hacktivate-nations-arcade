'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import type { Session } from '@supabase/supabase-js';
import { ownedGameIds, starterGameOf } from '@/lib/unlocks';
import type { SaveUnlockOptions, UnlockState } from './useArcadeUnlockState';
import { setSaveOwner } from '@/games/shared/save/GameSave';
import { raiseAccountBests } from '@/services/bestSaves';
import { onSlotSaved } from '@/games/shared/save/saveSlot';
import { readDevice, writeDevice } from '@/lib/deviceStorage';
import { signUpName } from '@/lib/signUpName';
import { loadDailyChallenges, showDailyChallenges } from '@/services/dailyChallengeSync';
import {
  EMPTY_SAVE_STATUS,
  GameSaveSync,
  type ChoiceResult,
  type GuestSaveOffer,
  type PrepareResult,
  type SaveStatus,
} from '@/services/GameSaveSync';
import type {
  BackPay,
  SupabaseArcadeService,
  TrustedProgressionRequestError,
  TrustedWalletMutationResult,
} from '@/services/SupabaseArcadeService';
import {
  SupabaseSyncOutbox,
  type Delivery,
  type OutboxOperation,
  type StoredOutboxOperation,
  type SyncOutboxDiagnostics,
} from '@/services/SupabaseSyncOutbox';
import type { AchievementService } from '@/services/AchievementService';
import type { ChallengeService } from '@/services/ChallengeService';
import type { CurrencyService } from '@/services/CurrencyService';
import { UserService, type UserStats } from '@/services/UserServices';
import { useBackPay } from './useBackPay';

const LOCAL_OWNER_KEY = 'hacktivate-session-owner';

/** 'refused': the name cannot be used. 'failed': try again. */
export type RenameOutcome = 'saved' | 'refused' | 'failed';

type UnlockSyncOverrides = {
  unlockedTiers?: number[];
  unlockedGames?: string[];
};

/** A save goes to the account this long after the game writes it... */
const SAVE_PUSH_DELAY_MS = 4_000;
/** ...and at most this often while the game goes on. */
const SAVE_PUSH_GAP_MS = 20_000;
const RETRY_INTERVAL_MS = 15_000;
/** Loading the account longer than this counts as failed; it is tried again. */
const HYDRATE_TIMEOUT_MS = 15_000;

/** What a replayed outbox operation tells the hub. */
export interface SyncEvents {
  onSessionRecorded?: (result: TrustedWalletMutationResult) => void;
  onSessionRejected?: (reason: string) => void;
  onUnlockRefused?: (
    entry: StoredOutboxOperation,
    error: TrustedProgressionRequestError
  ) => void;
  onAchievementsGranted?: (achievementIds: string[]) => void;
}

interface UseArcadeSupabaseSyncOptions {
  syncEventsRef?: MutableRefObject<SyncEvents>;
  session: Session | null;
  achievementService: AchievementService;
  challengeService: ChallengeService;
  currencyService: CurrencyService;
  userService: UserService;
  unlocksRef: MutableRefObject<UnlockState>;
  saveUnlockState: (
    tiers: number[],
    games: string[],
    options?: SaveUnlockOptions
  ) => void;
  resetLocalState: () => void;
  /** The account's name was changed here. */
  onRenamed?: () => void;
}

interface UseArcadeSupabaseSyncResult {
  supabaseService: SupabaseArcadeService | null;
  pendingSyncCount: number;
  isSyncingPending: boolean;
  isAccountHydrating: boolean;
  isBrowserOffline: boolean;
  syncDiagnostics: SyncOutboxDiagnostics;
  isHydratingRef: MutableRefObject<boolean>;
  runWhileHydrating: (callback: () => void) => void;
  schedulePlayerSync: (overrides?: UnlockSyncOverrides) => void;
  queueSyncOperation: (operation: OutboxOperation) => void;
  /** Store an unfinished run without sending it. */
  keepReceipt: (operation: OutboxOperation, ownerId: string) => void;
  /** Store an operation, try to send it, and say what became of it. */
  deliver: (operation: OutboxOperation, ownerId?: string) => Promise<Delivery>;
  cancelDelivery: (match: (entry: StoredOutboxOperation) => boolean) => void;
  /** Take balance and unlocks from the server. False when it is out of reach. */
  refreshAccount: () => Promise<boolean>;
  /** The account could not be loaded: what is shown may be out of date. */
  accountProblem: boolean;
  /**
   * Take a new player's free game. Resolves to the account's free game, which
   * is another one if it was already chosen elsewhere, or null if the server
   * could not be asked.
   */
  chooseFirstGame: (gameId: string) => Promise<string | null>;
  renamePlayer: (name: string) => Promise<RenameOutcome>;
  /** Old achievements were paid and the player has not closed the notice. */
  backPay: BackPay | null;
  showBackPay: (backPay: BackPay) => void;
  dismissBackPay: () => void;
  /** The account's best score in each game it has played. */
  accountBests: Record<string, number>;
  /** Counts the times the account's saves have been brought to this device. */
  savesVersion: number;
  retryPendingSyncs: () => Promise<void>;
  reconcileTrustedBalance: (balance: number) => void;
  pushGameSave: (gameId?: string) => void;
  /** Call before a game reads its save. */
  prepareGameSave: (gameId: string) => Promise<PrepareResult>;
  setActiveGame: (gameId: string | null) => void;
  saveStatus: SaveStatus;
  resolveSaveConflict: (gameId: string, pick: 'here' | 'other') => Promise<ChoiceResult>;
  restoreSaveCopy: (gameId: string, keptAt: string) => ChoiceResult;
  guestSaveOffers: GuestSaveOffer[];
  resolveGuestSaveOffer: (gameId: string, adopt: boolean) => void;
}

export function useArcadeSupabaseSync({
  session,
  achievementService,
  challengeService,
  currencyService,
  userService,
  unlocksRef,
  saveUnlockState,
  resetLocalState,
  syncEventsRef,
  onRenamed,
}: UseArcadeSupabaseSyncOptions): UseArcadeSupabaseSyncResult {
  const [syncOutbox] = useState(() => new SupabaseSyncOutbox());
  const [supabaseService, setSupabaseService] = useState<SupabaseArcadeService | null>(null);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [isSyncingPending, setIsSyncingPending] = useState(false);
  const [isAccountHydrating, setIsAccountHydrating] = useState(false);
  const [isBrowserOffline, setIsBrowserOffline] = useState(
    () => typeof navigator !== 'undefined' && navigator.onLine === false
  );
  const [syncDiagnostics, setSyncDiagnostics] = useState<SyncOutboxDiagnostics>(() =>
    syncOutbox.getDiagnostics()
  );
  const saveUnlockStateRef = useRef(saveUnlockState);
  const syncTimeoutRef = useRef<number | null>(null);
  const flushesRef = useRef(0);
  const isHydratingRef = useRef(false);
  const hasHydratedRef = useRef(false);
  /** Counts balances taken from a run or purchase, to spot an older one. */
  const balancesRef = useRef(0);
  // Set when this browser's cache belonged to someone else.
  const foreignCacheOwnerRef = useRef<string | null>(null);
  const [guestSaveOffers, setGuestSaveOffers] = useState<GuestSaveOffer[]>([]);
  const lastSaveReconcileOwnerRef = useRef<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>(EMPTY_SAVE_STATUS);
  const [accountProblem, setAccountProblem] = useState(false);
  const [hydrateAttempt, setHydrateAttempt] = useState(0);
  const [accountBests, setAccountBests] = useState<Record<string, number>>({});
  const [savesVersion, setSavesVersion] = useState(0);

  const { backPay, askBackPay, showAllBackPay, showBackPay, dismissBackPay } = useBackPay(
    session,
    supabaseService
  );

  const gameSaveSync = useMemo(
    () => (session?.user.id ? new GameSaveSync(session.user.id) : null),
    [session?.user.id]
  );

  useEffect(() => {
    syncOutbox.setOwner(session?.user.id ?? null);
    setPendingSyncCount(syncOutbox.getPendingCount());
    setSyncDiagnostics(syncOutbox.getDiagnostics());
  }, [session?.user.id, syncOutbox]);

  useEffect(() => {
    saveUnlockStateRef.current = saveUnlockState;
  }, [saveUnlockState]);

  useEffect(() => {
    if (!gameSaveSync) {
      setSaveStatus(EMPTY_SAVE_STATUS);
      return;
    }
    return gameSaveSync.onStatus(setSaveStatus);
  }, [gameSaveSync]);

  const enqueueSyncOnly = useCallback(
    (operation: OutboxOperation) => {
      syncOutbox.enqueue(operation);
      setPendingSyncCount(syncOutbox.getPendingCount());
    },
    [syncOutbox]
  );

  const runWhileHydrating = useCallback((callback: () => void) => {
    const wasHydrating = isHydratingRef.current;
    isHydratingRef.current = true;
    try {
      callback();
    } finally {
      isHydratingRef.current = wasHydrating;
    }
  }, []);

  const schedulePlayerSync = useCallback(
    (overrides?: UnlockSyncOverrides) => {
      // Unlock writes are authoritative route mutations; this callback now
      // schedules profile metadata only while preserving the hook contract.
      void overrides;
      if (!supabaseService || !session) return;
      const accessToken = session.access_token;
      // Before the account has loaded, this browser only has placeholders.
      if (!accessToken || isHydratingRef.current || !hasHydratedRef.current) return;

      if (syncTimeoutRef.current) {
        clearTimeout(syncTimeoutRef.current);
      }

      syncTimeoutRef.current = window.setTimeout(() => {
        const profileData = userService.getProfile();

        void supabaseService
          .updateAvatar(session.user.id, profileData.avatar, { accessToken })
          .catch(error => {
            console.warn('Supabase profile sync failed:', error);
            enqueueSyncOnly({
              kind: 'profile-sync',
              payload: {
                id: session.user.id,
                avatar: profileData.avatar,
              },
            });
          });

      }, 600);
    },
    [enqueueSyncOnly, session, supabaseService, userService]
  );

  const reconcileTrustedBalance = useCallback(
    (balance: number) => {
      balancesRef.current += 1;
      runWhileHydrating(() => {
        currencyService.setBalance(balance);
        userService.updateProfile({ totalCoins: balance });
      });
    },
    [currencyService, runWhileHydrating, userService]
  );

  const renamePlayer = useCallback(
    async (name: string): Promise<RenameOutcome> => {
      if (!supabaseService || !session?.access_token) return 'failed';
      const owner = session.user.id;
      try {
        const username = await supabaseService.renameProfile(owner, name, {
          accessToken: session.access_token,
        });
        if (username === null) return 'refused';
        if (readDevice(LOCAL_OWNER_KEY) === owner) userService.updateProfile({ username });
        onRenamed?.();
        return 'saved';
      } catch (error) {
        console.warn('Changing the name failed:', error);
        return 'failed';
      }
    },
    [onRenamed, session, supabaseService, userService]
  );

  const pushGameSave = useCallback(
    (gameId?: string) => {
      if (!gameSaveSync || !supabaseService || !session?.access_token) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      void gameSaveSync.pushIfChanged(supabaseService, session.access_token, gameId);
    },
    [gameSaveSync, session?.access_token, supabaseService]
  );

  const prepareGameSave = useCallback(
    async (gameId: string): Promise<PrepareResult> => {
      if (!gameSaveSync?.isSynced(gameId)) return { state: 'ready' };
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      if (!supabaseService || !session?.access_token || offline) {
        return { state: 'unreachable' };
      }
      return gameSaveSync.prepare(supabaseService, session.access_token, gameId);
    },
    [gameSaveSync, session?.access_token, supabaseService]
  );

  const setActiveGame = useCallback(
    (gameId: string | null) => gameSaveSync?.setActiveGame(gameId),
    [gameSaveSync]
  );

  const resolveSaveConflict = useCallback(
    async (gameId: string, pick: 'here' | 'other'): Promise<ChoiceResult> => {
      if (!gameSaveSync || !supabaseService || !session?.access_token) return 'unreachable';
      return gameSaveSync.resolveConflict(supabaseService, session.access_token, gameId, pick);
    },
    [gameSaveSync, session?.access_token, supabaseService]
  );

  const restoreSaveCopy = useCallback(
    (gameId: string, keptAt: string): ChoiceResult => {
      const result = gameSaveSync?.restoreCopy(gameId, keptAt) ?? 'unreachable';
      if (result === 'done') pushGameSave(gameId);
      return result;
    },
    [gameSaveSync, pushGameSave]
  );

  // Games save as they are played: send that on, a little behind.
  useEffect(() => {
    if (!gameSaveSync) return;
    const timers = new Map<string, number>();
    const lastPush = new Map<string, number>();
    const stop = onSlotSaved(slot => {
      const gameId = gameSaveSync.noteSaved(slot);
      if (!gameId || timers.has(gameId)) return;
      const wait = Math.max(
        SAVE_PUSH_DELAY_MS,
        (lastPush.get(gameId) ?? 0) + SAVE_PUSH_GAP_MS - Date.now()
      );
      timers.set(
        gameId,
        window.setTimeout(() => {
          timers.delete(gameId);
          lastPush.set(gameId, Date.now());
          pushGameSave(gameId);
        }, wait)
      );
    });
    return () => {
      stop();
      timers.forEach(timer => clearTimeout(timer));
    };
  }, [gameSaveSync, pushGameSave]);

  const resolveGuestSaveOffer = useCallback(
    (gameId: string, adopt: boolean) => {
      if (gameSaveSync) {
        if (adopt) {
          if (gameSaveSync.adoptGuestSave(gameId)) {
            pushGameSave(gameId);
          }
        } else {
          gameSaveSync.declineGuestSave(gameId);
        }
      }
      setGuestSaveOffers(previous => previous.filter(offer => offer.gameId !== gameId));
    },
    [gameSaveSync, pushGameSave]
  );

  // Reconcile cloud saves once per signed-in owner, after account hydration
  // (which also guarantees the local owner key already points at this user).
  useEffect(() => {
    const accessToken = session?.access_token;
    if (!gameSaveSync || !supabaseService || !accessToken) return;
    if (isAccountHydrating) return;
    if (lastSaveReconcileOwnerRef.current === session.user.id) return;
    lastSaveReconcileOwnerRef.current = session.user.id;

    let active = true;
    void gameSaveSync
      .reconcile(supabaseService, accessToken)
      .then(offers => {
        if (active && offers.length > 0) {
          setGuestSaveOffers(offers);
        }
      })
      .catch(error => {
        console.warn('Game save reconcile failed:', error);
      })
      .finally(() => {
        if (active) setSavesVersion(version => version + 1);
      });

    return () => {
      active = false;
    };
  }, [gameSaveSync, isAccountHydrating, session, supabaseService]);

  // Best-effort push when the tab is backgrounded or closed mid-session.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const accessToken = session?.access_token;
    if (!gameSaveSync || !supabaseService || !accessToken) return;

    const pushOnHide = () => {
      void gameSaveSync.pushIfChanged(supabaseService, accessToken);
    };
    const pushWhenHidden = () => {
      if (document.visibilityState === 'hidden') pushOnHide();
    };
    window.addEventListener('pagehide', pushOnHide);
    document.addEventListener('visibilitychange', pushWhenHidden);
    return () => {
      window.removeEventListener('pagehide', pushOnHide);
      document.removeEventListener('visibilitychange', pushWhenHidden);
    };
  }, [gameSaveSync, session?.access_token, supabaseService]);

  const flushPendingSyncs = useCallback(async () => {
    if (!supabaseService || !session?.access_token) {
      syncOutbox.releaseWaiters();
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      setIsBrowserOffline(true);
      setIsSyncingPending(false);
      syncOutbox.releaseWaiters();
      return;
    }

    flushesRef.current += 1;
    setIsSyncingPending(true);

    try {
      await syncOutbox.flush(supabaseService, session.access_token, {
        onBalanceReconciled: reconcileTrustedBalance,
        onSessionRecorded: result => syncEventsRef?.current.onSessionRecorded?.(result),
        onSessionRejected: reason => syncEventsRef?.current.onSessionRejected?.(reason),
        onUnlockRefused: (entry, error) =>
          syncEventsRef?.current.onUnlockRefused?.(entry, error),
        onAchievementsGranted: ids => syncEventsRef?.current.onAchievementsGranted?.(ids),
        onUnlockStateReconciled: (tiers, games) => {
          saveUnlockStateRef.current(tiers, games, { sync: false });
        },
      });
    } finally {
      flushesRef.current -= 1;
      setPendingSyncCount(syncOutbox.getPendingCount());
      setSyncDiagnostics(syncOutbox.getDiagnostics());
      setIsSyncingPending(flushesRef.current > 0);
    }
  }, [
    reconcileTrustedBalance,
    session?.access_token,
    supabaseService,
    syncEventsRef,
    syncOutbox,
  ]);

  const queueSyncOperation = useCallback(
    (operation: OutboxOperation) => {
      enqueueSyncOnly(operation);

      if (
        supabaseService &&
        session?.access_token &&
        (typeof navigator === 'undefined' || navigator.onLine !== false)
      ) {
        void flushPendingSyncs();
      }
    },
    [enqueueSyncOnly, flushPendingSyncs, session?.access_token, supabaseService]
  );

  const keepReceipt = useCallback(
    (operation: OutboxOperation, ownerId: string) => {
      syncOutbox.enqueue(operation, { draft: true, ownerId });
    },
    [syncOutbox]
  );

  const deliver = useCallback(
    (operation: OutboxOperation, ownerId?: string): Promise<Delivery> => {
      const entry = syncOutbox.enqueue(operation, { ownerId });
      // Someone else's run waits until they sign in again.
      if (entry.ownerId !== session?.user.id) return Promise.resolve({ status: 'waiting' });
      const delivery = syncOutbox.waitFor(entry.id);
      void flushPendingSyncs();
      return delivery;
    },
    [flushPendingSyncs, session?.user.id, syncOutbox]
  );

  const cancelDelivery = useCallback(
    (match: (entry: StoredOutboxOperation) => boolean) => {
      syncOutbox.getItems().filter(match).forEach(entry => syncOutbox.cancel(entry.id));
    },
    [syncOutbox]
  );

  const refreshAccount = useCallback(async (): Promise<boolean> => {
    if (!supabaseService || !session?.access_token) return false;
    const owner = session.user.id;
    try {
      const { wallet, playerState } = await supabaseService.bootstrapTrusted({
        accessToken: session.access_token,
      });
      if (readDevice(LOCAL_OWNER_KEY) !== owner) return true;
      reconcileTrustedBalance(wallet.balance);
      const starter = starterGameOf(playerState, wallet);
      saveUnlockStateRef.current(
        playerState.unlocked_tiers ?? [0],
        ownedGameIds(starter, playerState.unlocked_games),
        { sync: false, starter }
      );
      return true;
    } catch (error) {
      console.warn('Account refresh failed:', error);
      return false;
    }
  }, [reconcileTrustedBalance, session, supabaseService]);

  const chooseFirstGame = useCallback(
    async (gameId: string): Promise<string | null> => {
      if (!supabaseService || !session?.access_token) return null;
      const owner = session.user.id;
      const accessToken = session.access_token;
      const stillSignedIn = () => readDevice(LOCAL_OWNER_KEY) === owner;
      try {
        const answer = await supabaseService.chooseFirstGameTrusted(gameId, { accessToken });
        if (!stillSignedIn()) return null;
        saveUnlockStateRef.current(answer.unlockedTiers, answer.unlockedGames, {
          sync: false,
          starter: answer.starter,
        });
      } catch (error) {
        // The reply may have been lost after the grant, or another tab chose
        // first: the account says which.
        console.warn('Choosing the first game was not confirmed:', error);
        if (!(await refreshAccount()) || !stillSignedIn()) return null;
      }
      const { starter, games } = unlocksRef.current;
      if (!starter) return null;
      // Today's tasks can now name the game.
      challengeService.setPlayer(owner, games);
      void loadDailyChallenges(supabaseService, owner, accessToken).then(rows => {
        if (stillSignedIn()) showDailyChallenges(challengeService, rows);
      });
      return starter;
    },
    [challengeService, refreshAccount, session, supabaseService, unlocksRef]
  );

  const retryPendingSyncs = useCallback(async () => {
    if (accountProblem) setHydrateAttempt(attempt => attempt + 1);
    pushGameSave();
    await flushPendingSyncs();
  }, [accountProblem, flushPendingSyncs, pushGameSave]);
  const retryRef = useRef(retryPendingSyncs);
  useEffect(() => {
    retryRef.current = retryPendingSyncs;
  }, [retryPendingSyncs]);

  useEffect(() => {
    const unsubscribe = syncOutbox.onChanged(queue => {
      setPendingSyncCount(queue.length);
      setSyncDiagnostics(syncOutbox.getDiagnostics());
    });
    const onStorage = (event: StorageEvent) => {
      if (event.key?.includes('sync-op')) syncOutbox.refresh();
    };
    window.addEventListener('storage', onStorage);
    return () => {
      unsubscribe();
      window.removeEventListener('storage', onStorage);
    };
  }, [syncOutbox]);

  // The browser refused to store something and the account does not have it yet:
  // closing this page is the one thing that would lose it.
  const wouldLose =
    syncDiagnostics.onlyInMemory || saveStatus.problems.some(({ onDevice }) => !onDevice);
  useEffect(() => {
    if (!wouldLose) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [wouldLose]);

  useEffect(() => {
    if (typeof window === 'undefined') {
      return;
    }

    const syncOnlineState = () => {
      setIsBrowserOffline(navigator.onLine === false);
    };

    syncOnlineState();
    window.addEventListener('online', syncOnlineState);
    window.addEventListener('offline', syncOnlineState);

    return () => {
      window.removeEventListener('online', syncOnlineState);
      window.removeEventListener('offline', syncOnlineState);
    };
  }, []);

  useEffect(() => {
    if (!supabaseService || !session?.access_token) {
      setIsSyncingPending(false);
      return;
    }
    // The account loads first, so its older figures cannot land on top of what a
    // replayed run or purchase brings back.
    if (isAccountHydrating) return;

    void flushPendingSyncs();

    const flushOnReconnect = () => {
      void retryRef.current();
    };
    const interval = window.setInterval(() => {
      if (flushesRef.current === 0) void retryRef.current();
    }, RETRY_INTERVAL_MS);

    window.addEventListener('online', flushOnReconnect);
    return () => {
      window.removeEventListener('online', flushOnReconnect);
      window.clearInterval(interval);
    };
  }, [flushPendingSyncs, isAccountHydrating, session?.access_token, supabaseService]);

  // Only a service that never loaded is worth loading again.
  const serviceAttempt = supabaseService ? 0 : hydrateAttempt;
  useEffect(() => {
    let mounted = true;
    if (!session) {
      setSupabaseService(null);
      setIsAccountHydrating(false);
      return () => {
        mounted = false;
      };
    }

    const init = async () => {
      try {
        const [supabaseModule, serviceModule] = await Promise.all([
          import('@/lib/supabase'),
          import('@/services/SupabaseArcadeService'),
        ]);
        const client = supabaseModule.getSupabaseBrowserClient();
        if (!mounted) return;
        setSupabaseService(new serviceModule.SupabaseArcadeService(client));
      } catch (error) {
        console.warn('Supabase unavailable; staying offline:', error);
        if (mounted) {
          setSupabaseService(null);
          setAccountProblem(true);
          setIsAccountHydrating(false);
        }
      }
    };

    void init();
    return () => {
      mounted = false;
    };
  }, [serviceAttempt, session]);

  useEffect(() => {
    hasHydratedRef.current = false;
    setAccountProblem(false);
    setAccountBests({});
    setIsAccountHydrating(Boolean(session?.user.id));
  }, [session?.user.id]);

  useEffect(() => {
    if (typeof window === 'undefined' || !session?.user.id) {
      return;
    }
    const nextOwner = session.user.id;
    const storedOwner = readDevice(LOCAL_OWNER_KEY);
    setSaveOwner(nextOwner);
    if (!storedOwner || storedOwner !== nextOwner) {
      foreignCacheOwnerRef.current = nextOwner;
      resetLocalState();
    }
    writeDevice(LOCAL_OWNER_KEY, nextOwner);
  }, [resetLocalState, session?.user.id]);

  useEffect(() => {
    if (!supabaseService || !session) return;
    const accessToken = session.access_token;
    if (!accessToken) {
      console.warn('Supabase hydration skipped: missing access token.');
      setIsAccountHydrating(false);
      return;
    }
    if (hasHydratedRef.current) return;

    let active = true;
    const balancesBefore = balancesRef.current;
    const timer = window.setTimeout(() => {
      if (!active) return;
      active = false;
      isHydratingRef.current = false;
      setAccountProblem(true);
      setIsAccountHydrating(false);
    }, HYDRATE_TIMEOUT_MS);
    const hydrate = async () => {
      // A retry stays in the background: a game may be running by then.
      isHydratingRef.current = true;
      try {
        const userId = session.user.id;
        const fallbackUsername = signUpName(session.user);
        const [
          profileRow,
          playerStateRow,
          walletRow,
          achievementRows,
          challengeRows,
          owed,
        ] = await Promise.all([
          supabaseService.fetchProfile(userId, { accessToken }),
          supabaseService.fetchPlayerState(userId, { accessToken }),
          supabaseService.fetchWallet(userId, { accessToken }),
          supabaseService.fetchAchievements(userId, { accessToken }),
          loadDailyChallenges(supabaseService, userId, accessToken),
          askBackPay(supabaseService, accessToken),
        ]);

        if (!active) return;

        let nextProfile = UserService.createDefaultProfile({
          username: fallbackUsername,
        });
        let nextStats: UserStats = UserService.createDefaultStats();

        if (profileRow) {
          nextProfile = {
            ...nextProfile,
            username: profileRow.username || fallbackUsername,
            avatar: profileRow.avatar ?? nextProfile.avatar,
            joinedAt: profileRow.created_at ? new Date(profileRow.created_at) : nextProfile.joinedAt,
          };
        } else {
          const created = await supabaseService.createProfile(
            {
              id: userId,
              username: fallbackUsername,
              avatar: nextProfile.avatar,
            },
            { accessToken }
          );
          nextProfile = { ...nextProfile, username: created.username };
        }

        let hydratedPlayerState = playerStateRow;
        let hydratedWallet = walletRow;
        if (!hydratedPlayerState || !hydratedWallet) {
          const bootstrap = await supabaseService.bootstrapTrusted({ accessToken });
          hydratedPlayerState = bootstrap.playerState;
          hydratedWallet = bootstrap.wallet;
        }

        if (hydratedPlayerState) {
          const statsPayload =
            hydratedPlayerState.stats && typeof hydratedPlayerState.stats === 'object'
              ? (hydratedPlayerState.stats as Partial<UserStats>)
              : {};

          nextStats = {
            ...nextStats,
            ...statsPayload,
            gamesPlayed: hydratedPlayerState.games_played,
          };

          // Never lower a level this browser already shows for this account:
          // one that predates server-side XP can be ahead of the database.
          const cached =
            foreignCacheOwnerRef.current === userId
              ? { level: 1, experience: 0 }
              : userService.getProfile();
          nextProfile = {
            ...nextProfile,
            level: Math.max(hydratedPlayerState.level, cached.level),
            experience: Math.max(hydratedPlayerState.experience, cached.experience),
            totalPlayTime: hydratedPlayerState.total_play_time,
            gamesPlayed: hydratedPlayerState.games_played,
            lastActiveAt: hydratedPlayerState.last_active_at
              ? new Date(hydratedPlayerState.last_active_at)
              : nextProfile.lastActiveAt,
          };

          const tiers = Array.from(new Set([0, ...(hydratedPlayerState.unlocked_tiers ?? [])]));
          const starter = starterGameOf(hydratedPlayerState, hydratedWallet ?? {});
          const games = ownedGameIds(starter, hydratedPlayerState.unlocked_games);
          if (balancesRef.current === balancesBefore) {
            saveUnlockState(tiers, games, { sync: false, starter });
          } else {
            // A purchase confirmed meanwhile is newer, but the free game is
            // only known from this load.
            const current = unlocksRef.current;
            saveUnlockState(current.tiers, current.games, { sync: false, starter });
          }
          challengeService.setPlayer(userId, unlocksRef.current.games);
          const settings = hydratedPlayerState.settings as {
            bestScoresByGame?: Record<string, number>;
          } | null;
          setAccountBests(settings?.bestScoresByGame ?? {});
          // A new browser starts the free games from the account's bests.
          raiseAccountBests(userId, settings?.bestScoresByGame ?? {});
        }

        // A run or purchase confirmed while this loaded has the newer figure.
        const newest = balancesRef.current === balancesBefore;
        // The wallet may have been read just before the payment.
        const balance = owed?.backPay ? owed.balance : hydratedWallet.balance;
        if (newest) currencyService.setBalance(balance, { loaded: true });
        if (owed?.backPay) showAllBackPay(owed.backPay);
        nextProfile = {
          ...nextProfile,
          totalCoins: newest ? balance : currencyService.getCurrentCoins(),
        };

        if (achievementRows.length > 0) {
          achievementService.setUnlockedAchievements(
            achievementRows.map(row => ({
              id: row.achievement_id,
              unlockedAt: row.unlocked_at,
            }))
          );
          nextStats = { ...nextStats, achievementsUnlocked: achievementRows.length };
        } else {
          achievementService.setUnlockedAchievements([]);
        }

        const daily = showDailyChallenges(challengeService, challengeRows);
        // The account's lifetime count includes today's; an account from
        // before the server counted it only has today's rows.
        nextStats = {
          ...nextStats,
          challengesCompleted: Math.max(
            nextStats.challengesCompleted,
            daily.filter(challenge => challenge.completed).length
          ),
        };

        userService.setProfile(nextProfile);
        userService.setStats(nextStats);
        hasHydratedRef.current = true;
        setAccountProblem(false);
      } catch (error) {
        console.warn('Supabase hydration failed:', error);
        if (active) setAccountProblem(true);
      } finally {
        clearTimeout(timer);
        if (!active) {
          return;
        }
        isHydratingRef.current = false;
        setIsAccountHydrating(false);
      }
    };

    void hydrate();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [
    achievementService,
    askBackPay,
    challengeService,
    currencyService,
    hydrateAttempt,
    saveUnlockState,
    session,
    showAllBackPay,
    supabaseService,
    unlocksRef,
    userService,
  ]);

  useEffect(() => {
    if (!supabaseService || !session) return;
    if (!session.access_token) {
      console.warn('Supabase sync skipped: missing access token.');
      return;
    }

    schedulePlayerSync();
    const unsubscribe = userService.onUserDataChanged(() => {
      schedulePlayerSync();
    });

    return () => {
      unsubscribe();
      if (syncTimeoutRef.current) {
        clearTimeout(syncTimeoutRef.current);
        syncTimeoutRef.current = null;
      }
    };
  }, [schedulePlayerSync, session, supabaseService, userService]);

  return {
    supabaseService,
    pendingSyncCount,
    isSyncingPending,
    isAccountHydrating,
    isBrowserOffline,
    syncDiagnostics,
    isHydratingRef,
    runWhileHydrating,
    schedulePlayerSync,
    queueSyncOperation,
    keepReceipt,
    deliver,
    cancelDelivery,
    refreshAccount,
    accountProblem,
    chooseFirstGame,
    renamePlayer,
    backPay,
    showBackPay,
    dismissBackPay,
    accountBests,
    savesVersion,
    retryPendingSyncs,
    reconcileTrustedBalance,
    pushGameSave,
    prepareGameSave,
    setActiveGame,
    saveStatus,
    resolveSaveConflict,
    restoreSaveCopy,
    guestSaveOffers,
    resolveGuestSaveOffer,
  };
}
