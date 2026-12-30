'use client';

// The account's side of guest play: ask before anything moves, send what was
// accepted, and put each save in once the account owns its game.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { readDevice } from '@/lib/deviceStorage';
import { ownedGameIds, starterGameOf } from '@/lib/unlocks';
import { peekSlot } from '@/games/shared/save/saveSlot';
import { SYNCED_GAME_SAVES, type PrepareResult } from '@/services/GameSaveSync';
import type { SupabaseArcadeService } from '@/services/SupabaseArcadeService';
import { isFreshAccount, moveGuestProgress, type MoveAnswer } from '@/services/guest/guestMove';
import {
  accountSlot,
  describeGuestSave,
  dropSettled,
  guestSaveIds,
  heldSaves,
  heldStatus,
  isGuestSaveSettled,
  isHeldSettled,
  keepAccountSave,
  placeAutomatic,
  takeHeldSave,
  type HeldStatus,
} from '@/services/guest/guestSaves';
import {
  claimedSteps,
  claimGuest,
  declineGuest,
  guestDeclined,
  readGuest,
} from '@/services/guest/guestStore';

export interface MoveOffer {
  /** 'all' for a new account; 'saves' for one with its own coins and games. */
  mode: 'all' | 'saves';
  games: string[];
  coins: number;
  runs: number;
  ready: string[];
  locked: string[];
  clash: string[];
}

/** What a move brought, for the one notice that says so. */
export interface Arrival {
  /** Part of it could not go in yet and is kept. */
  stuck: boolean;
  /** Left out when the account would not say. */
  figures?: { games: string[]; coins: number; achievements: number };
}

export interface HeldRow {
  gameId: string;
  status: HeldStatus;
  /** What each copy holds, in words. */
  browser: string;
  account: string;
  savedAt: string | null;
}

export interface GuestCarryOverOptions {
  userId: string | undefined;
  accessToken: string | undefined;
  /** The account has loaded, so what it owns is known. */
  loaded: boolean;
  service: SupabaseArcadeService | null;
  unlockedGames: string[];
  chooseFirstGame: (gameId: string) => Promise<string | null>;
  reconcileTrustedBalance: (balance: number) => void;
  saveUnlockState: (
    tiers: number[],
    games: string[],
    options?: { sync?: boolean; starter?: string }
  ) => void;
  refreshAccount: () => Promise<boolean>;
  prepareGameSave: (gameId: string) => Promise<PrepareResult>;
  pushGameSave: (gameId?: string) => void;
  declineGuestSave: (gameId: string) => void;
  /** Record what the move earned, without announcing each one. */
  onAchievements: (ids: string[]) => void;
  notify: (title: string, message: string) => void;
}

const offerFor = (userId: string, mode: MoveOffer['mode'], owned: string[]): MoveOffer => {
  const guest = readGuest();
  // A save whose every best the account already has is not worth a question.
  const saves = guestSaveIds().filter(
    id => mode === 'all' || !isGuestSaveSettled(userId, id)
  );
  const taken = (id: string) => peekSlot(accountSlot(id, userId)) !== null;
  return {
    mode,
    games: guest.games,
    coins: guest.coins,
    runs: guest.runs,
    ready: saves.filter(id => owned.includes(id) && !taken(id)),
    locked: saves.filter(id => !owned.includes(id)),
    clash: saves.filter(id => owned.includes(id) && taken(id)),
  };
};

const rowFor = (userId: string, gameId: string, owned: string[]) => {
  const held = heldSaves(userId).find(save => save.gameId === gameId);
  if (!held || isHeldSettled(userId, held)) return null;
  const status = heldStatus(userId, held, owned);
  const own = peekSlot(accountSlot(gameId, userId));
  return {
    auto: held.auto,
    gameId,
    status,
    browser: describeGuestSave(gameId, held.raw),
    account: own === null ? '' : describeGuestSave(gameId, own),
    savedAt: held.savedAt,
  };
};

/** A new account had nothing, so all it has now came across. */
const arrivalFigures = async (
  service: SupabaseArcadeService,
  userId: string,
  accessToken: string,
  earned: number
): Promise<Arrival['figures']> => {
  try {
    const [{ playerState, wallet }, achieved] = await Promise.all([
      service.bootstrapTrusted({ accessToken }),
      service.fetchAchievements(userId, { accessToken }),
    ]);
    return {
      games: ownedGameIds(starterGameOf(playerState, wallet), playerState.unlocked_games),
      coins: wallet.balance,
      achievements: Math.max(achieved.length, earned),
    };
  } catch (error) {
    console.warn('Could not count what arrived:', error);
    return undefined;
  }
};

export function useGuestCarryOver(options: GuestCarryOverOptions) {
  const { userId, loaded, service, unlockedGames } = options;
  const latest = useRef(options);
  latest.current = options;

  const [offer, setOffer] = useState<MoveOffer | null>(null);
  const [checking, setChecking] = useState(false);
  /** The account would not say what it holds, so nothing can be offered yet. */
  const [unreachable, setUnreachable] = useState(false);
  const [asked, setAsked] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [moving, setMoving] = useState<number | null>(null);
  const [attempt, setAttempt] = useState(0);
  /** Bumped when saves or held saves change: they are read from storage. */
  const [version, setVersion] = useState(0);
  const bump = useCallback(() => setVersion(value => value + 1), []);
  const busyRef = useRef(false);
  /** Closed without an answer: not asked again this visit. */
  const putOff = useRef(new Set<string>());
  /** The player asked to see the question again. */
  const askAgain = useRef(false);
  /** Achievements a move has earned, to be recorded when it ends. */
  const earned = useRef(new Set<string>());
  const [arrival, setArrival] = useState<Arrival | null>(null);
  useEffect(() => setArrival(null), [userId]);

  // Ask once the account is known, if there is guest play to ask about.
  useEffect(() => {
    setOffer(null);
    setProblem(null);
    setUnreachable(false);
    const accessToken = latest.current.accessToken;
    if (!userId || !accessToken || !loaded || !service) return;
    const guest = readGuest();
    const forced = askAgain.current;
    askAgain.current = false;
    if (!guest.starter || claimedSteps(userId).length > 0) return;
    if (!forced && (guestDeclined(userId) || putOff.current.has(userId))) return;
    let active = true;
    setChecking(true);
    void service
      .bootstrapTrusted({ accessToken })
      .then(({ playerState, wallet }) => {
        if (!active) return;
        const owned = ownedGameIds(
          starterGameOf(playerState, wallet),
          playerState.unlocked_games
        );
        const fresh = isFreshAccount(playerState, wallet, guest.starter!);
        setOffer(offerFor(userId, fresh ? 'all' : 'saves', owned));
      })
      .catch(error => {
        // Nothing has moved.
        console.warn('Could not check the account for guest progress:', error);
        if (active) setUnreachable(true);
      })
      .finally(() => active && setChecking(false));
    return () => {
      active = false;
      setChecking(false);
    };
  }, [asked, loaded, service, userId]);

  // Send what was accepted, now and after a failure.
  useEffect(() => {
    if (!userId || !loaded || !service) return;
    if (claimedSteps(userId).length === 0) {
      setMoving(null);
      return;
    }
    let active = true;
    let timer: number | undefined;
    const isCurrent = () =>
      latest.current.userId === userId && readDevice('hacktivate-session-owner') === userId;
    const onAnswer = (answer: MoveAnswer) => {
      if (!isCurrent()) return;
      const { reconcileTrustedBalance, saveUnlockState } = latest.current;
      if (answer.balance !== undefined) reconcileTrustedBalance(answer.balance);
      if (answer.unlockedGames && answer.unlockedTiers) {
        saveUnlockState(answer.unlockedTiers, answer.unlockedGames, {
          sync: false,
          ...(answer.starter && { starter: answer.starter }),
        });
      }
      answer.achievementIds?.forEach(id => earned.current.add(id));
    };
    setMoving(claimedSteps(userId).length);
    void moveGuestProgress({
      userId,
      service,
      accessToken: latest.current.accessToken!,
      isCurrent,
      onAnswer,
      // The sender may have been started by an earlier run of this effect.
      onProgress: left => isCurrent() && setMoving(left),
    }).then(async result => {
      if (!active || !isCurrent()) return;
      if (result.status === 'waiting') {
        setMoving(result.left);
        timer = window.setTimeout(() => setAttempt(n => n + 1), result.retryInMs);
        return;
      }
      setMoving(null);
      if (result.status === 'not-new') {
        askAgain.current = true;
        setAsked(n => n + 1);
        return;
      }
      if (result.status !== 'done' && result.status !== 'stuck') return;
      const count = earned.current.size;
      await latest.current.refreshAccount();
      latest.current.onAchievements([...earned.current]);
      earned.current.clear();
      bump();
      const stuck = result.status === 'stuck';
      const figures = stuck
        ? undefined
        : await arrivalFigures(service, userId, latest.current.accessToken!, count);
      // The effect may have run again by now: only the account matters.
      if (isCurrent()) setArrival({ stuck, figures });
    });
    const online = () => setAttempt(n => n + 1);
    window.addEventListener('online', online);
    return () => {
      active = false;
      window.clearTimeout(timer);
      window.removeEventListener('online', online);
    };
    // A newly unlocked game may release runs that were waiting for it.
  }, [attempt, bump, loaded, service, unlockedGames.length, userId]);

  const pushSave = useCallback(
    async (gameId: string): Promise<boolean> => {
      if (!userId) return false;
      // The account's own copy comes down first, so that the two can be compared.
      const prepared = await latest.current.prepareGameSave(gameId);
      if (prepared.state === 'unreachable') {
        latest.current.notify(
          'Your account did not answer',
          'The save from this browser is still waiting.'
        );
        return false;
      }
      return true;
    },
    [userId]
  );

  // A new account's saves go in as its games arrive.
  useEffect(() => {
    if (!userId || !loaded) return;
    const dropped = dropSettled(userId);
    const placed = placeAutomatic(userId, unlockedGames);
    placed.forEach(id => latest.current.pushGameSave(id));
    if (dropped || placed.length > 0) bump();
  }, [bump, loaded, unlockedGames, userId, version]);

  const rows = useMemo(() => {
    if (!userId || !loaded) return [];
    void version;
    return [...new Set(heldSaves(userId).map(save => save.gameId))].flatMap(gameId => {
      const row = rowFor(userId, gameId, unlockedGames);
      // Those about to go in by themselves need no answer.
      if (!row || (row.auto && (row.status === 'ready' || moving !== null))) return [];
      return [row];
    });
  }, [loaded, moving, unlockedGames, userId, version]);

  const bring = useCallback(async () => {
    if (!offer || !userId || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setProblem(null);
    try {
      if (offer.mode === 'all') {
        // The server grants the free game first: an account that turns out to
        // have another one is not new, and then nothing has moved.
        const wanted = readGuest().starter!;
        const starter = await latest.current.chooseFirstGame(wanted);
        if (!starter) {
          setProblem('Your account could not be reached, so nothing was moved. Try again.');
          return;
        }
        if (starter !== wanted) {
          setOffer(offerFor(userId, 'saves', [starter]));
          return;
        }
      }
      const claimed = claimGuest(userId, offer.mode);
      if (claimed === 'not-stored') {
        setProblem(
          'This browser has no room to record the move, so nothing was moved. Free some space and try again.'
        );
        return;
      }
      if (offer.mode === 'saves') {
        for (const gameId of offer.ready) {
          if ((await pushSave(gameId)) && rowFor(userId, gameId, offer.ready)?.status === 'ready') {
            takeHeldSave(userId, gameId);
            latest.current.pushGameSave(gameId);
          }
        }
      }
      setOffer(null);
      bump();
      setAttempt(n => n + 1);
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [bump, offer, pushSave, userId]);

  const leave = useCallback(() => {
    if (!userId) return;
    declineGuest(userId);
    for (const gameId of guestSaveIds()) {
      if (SYNCED_GAME_SAVES.some(save => save.gameId === gameId)) {
        latest.current.declineGuestSave(gameId);
      }
    }
    setOffer(null);
  }, [userId]);

  return {
    offer,
    checking,
    unreachable,
    checkAgain: useCallback(() => setAsked(n => n + 1), []),
    busy,
    problem,
    moving,
    rows,
    arrival,
    dismissArrival: useCallback(() => setArrival(null), []),
    /** Changes when saves or bests in this browser have moved. */
    version,
    bring,
    leave,
    /** Close without answering: asked again on the next visit. */
    later: useCallback(() => {
      if (userId) putOff.current.add(userId);
      setOffer(null);
    }, [userId]),
    /** Ask again, for a player who left it and changed their mind. */
    ask: useCallback(() => {
      askAgain.current = true;
      setAsked(n => n + 1);
    }, []),
    use: useCallback(
      async (gameId: string) => {
        if (!userId || !(await pushSave(gameId))) return;
        if (takeHeldSave(userId, gameId)) latest.current.pushGameSave(gameId);
        bump();
      },
      [bump, pushSave, userId]
    ),
    keep: useCallback(
      (gameId: string) => {
        if (!userId) return;
        keepAccountSave(userId, gameId);
        bump();
      },
      [bump, userId]
    ),
    /** The decision to put to the player before this game opens, if any. */
    pendingFor: useCallback(
      (gameId: string): HeldRow | null => {
        if (!userId) return null;
        const row = rowFor(userId, gameId, [...latest.current.unlockedGames, gameId]);
        return row && !(row.auto && row.status === 'ready') ? row : null;
      },
      [userId]
    ),
  };
}
