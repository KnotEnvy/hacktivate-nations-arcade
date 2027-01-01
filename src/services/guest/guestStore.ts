// A guest's play, kept in this browser and nowhere else.
//
// What happened is kept as a list of steps: the free game chosen, each run that
// paid, each game bought. Coins are never stored: they are worked out from the
// steps with the rules and prices the server uses, so a guest is shown no more
// than an account would be given for the same play.
//
// Handing it over: one write records which account the steps belong to, before
// anything is sent. From then on only that account can receive them, however
// often it is interrupted, and new guest play starts an empty list.
//
// Each step has its own storage key, so two tabs never write over each other.

import { deviceKeys, isOnlyInMemory, readDevice, removeDevice, writeDevice } from '@/lib/deviceStorage';
import { NO_PERKS, runCoins } from '@/lib/payout';
import { validateTrustedGameSession } from '@/lib/trustedProgression';
import { getNextGameUnlockCost, getPaidUnlockedCountInTier, isStarterChoice } from '@/lib/unlocks';
import { clearGuestSlots, copyGuestSaves, discardHeld, moveGuestBests } from './guestSaves';

const HEADER_KEY = 'hna-guest';
const STEP_PREFIX = 'hna-guest-step:';
/** More runs than this are not held; at 30 a minute they take about 7 minutes to send. */
export const GUEST_RUN_LIMIT = 200;

export interface GuestRun {
  gameId: string;
  score: number;
  pickups: number;
  timePlayedMs: number;
  metrics: Record<string, number>;
  clientMutationId: string;
  /** When it was played: the server counts daily tasks for that day. */
  finishedAt: number;
}

export type GuestStep = { id: string; seq: number; refused?: string } & (
  | { kind: 'start'; gameId: string }
  | { kind: 'buy'; gameId: string }
  | { kind: 'run'; run: GuestRun }
);

/** A step with the list it is part of. */
export type ClaimedStep = GuestStep & { progressId: string };

interface Header {
  /** Playing as a guest: a reload comes back to it. */
  active: boolean;
  /** Names the play that no account has. */
  id: string;
  /** Accounts that were asked about it and left it here. */
  declined: string[];
  /** Lists given to an account and not all delivered: list id to account id. */
  claims: Record<string, string>;
}

export interface GuestView {
  active: boolean;
  starter: string | null;
  /** Every game this guest has, the free one first. */
  games: string[];
  /** This browser's count. Not a balance: no account has these coins. */
  coins: number;
  runs: number;
  full: boolean;
  hasProgress: boolean;
  /** False when this browser is not storing it: it lasts as long as the page. */
  kept: boolean;
  /** Play given to an account is still waiting to be sent to it. */
  waiting: boolean;
}

const newId = (): string =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

const listeners = new Set<() => void>();
/** Called after this tab changes what a guest has. */
export const onGuestChange = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const changed = () => listeners.forEach(listener => listener());

const parse = <T>(raw: string | null): T | null => {
  if (!raw) return null;
  try {
    const value = JSON.parse(raw) as T;
    return value && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
};

const storedHeader = (): Header | null => {
  const header = parse<Partial<Header>>(readDevice(HEADER_KEY));
  if (!header || typeof header.id !== 'string') return null;
  return {
    active: header.active === true,
    id: header.id,
    declined: Array.isArray(header.declined) ? header.declined : [],
    claims: header.claims && typeof header.claims === 'object' ? header.claims : {},
  };
};

const writeHeader = (header: Header): boolean => writeDevice(HEADER_KEY, JSON.stringify(header));

/** The header, written first so that the steps under its id can be found again. */
const ensureHeader = (): Header => {
  const found = storedHeader();
  if (found) return found;
  const header: Header = { active: false, id: newId(), declined: [], claims: {} };
  writeHeader(header);
  return header;
};

const stepKey = (progressId: string, stepId: string) => `${STEP_PREFIX}${progressId}:${stepId}`;

const stepsOf = (progressId: string): GuestStep[] =>
  deviceKeys(`${STEP_PREFIX}${progressId}:`)
    .flatMap(key => parse<GuestStep>(readDevice(key)) ?? [])
    .sort((a, b) => a.seq - b.seq || a.id.localeCompare(b.id));

const nextSeq = (steps: GuestStep[]) => Math.max(Date.now(), ...steps.map(step => step.seq + 1));

const writeStep = (progressId: string, step: GuestStep): boolean =>
  writeDevice(stepKey(progressId, step.id), JSON.stringify(step));

/** What a run is worth to a guest: the base rate, with no perks or bonus. */
export const guestRunWorth = (run: GuestRun): number => runCoins(run, NO_PERKS, 1);

const priceFor = (games: string[], starter: string | null) =>
  getNextGameUnlockCost(0, getPaidUnlockedCountInTier(0, games, starter));

/** The steps read in order, the way the server will take them. */
const tally = (steps: GuestStep[]) => {
  let starter: string | null = null;
  const games: string[] = [];
  let coins = 0;
  let runs = 0;
  for (const step of steps) {
    if (step.kind === 'start') {
      if (starter || !isStarterChoice(step.gameId)) continue;
      starter = step.gameId;
      games.push(step.gameId);
    } else if (step.kind === 'buy') {
      const price = priceFor(games, starter);
      if (!starter || games.includes(step.gameId) || !isStarterChoice(step.gameId)) continue;
      if (coins < price) continue;
      coins -= price;
      games.push(step.gameId);
    } else if (!step.refused && games.includes(step.run.gameId)) {
      coins += guestRunWorth(step.run);
      runs += 1;
    }
  }
  return { starter, games, coins, runs };
};

const pending = (progressId: string) => stepsOf(progressId).filter(step => !step.refused);

export const readGuest = (): GuestView => {
  const header = storedHeader();
  const steps = header ? stepsOf(header.id) : [];
  const { starter, games, coins, runs } = tally(steps);
  return {
    active: header?.active ?? false,
    starter,
    games,
    coins,
    runs,
    full: runs >= GUEST_RUN_LIMIT,
    hasProgress: starter !== null,
    kept:
      !header ||
      (!isOnlyInMemory(HEADER_KEY) &&
        steps.every(step => !isOnlyInMemory(stepKey(header.id, step.id)))),
    waiting: Object.keys(header?.claims ?? {}).some(id => pending(id).length > 0),
  };
};

export const setGuestActive = (active: boolean): void => {
  const header = ensureHeader();
  if (header.active === active) return;
  writeHeader({ ...header, active });
  changed();
};

export const chooseGuestStarter = (gameId: string): boolean => {
  if (!isStarterChoice(gameId)) return false;
  const header = ensureHeader();
  const steps = stepsOf(header.id);
  if (tally(steps).starter) return false;
  writeStep(header.id, { kind: 'start', id: 'start', seq: nextSeq(steps), gameId });
  changed();
  return true;
};

export type GuestPurchase =
  | { ok: true; cost: number }
  | { ok: false; reason: 'not-free' | 'owned' | 'coins'; cost?: number };

/** Buy another free-tier game at the price an account would pay. */
export const buyGuestGame = (gameId: string): GuestPurchase => {
  const header = ensureHeader();
  const steps = stepsOf(header.id);
  const { starter, games, coins } = tally(steps);
  if (!starter || !isStarterChoice(gameId)) return { ok: false, reason: 'not-free' };
  if (games.includes(gameId)) return { ok: false, reason: 'owned' };
  const cost = priceFor(games, starter);
  if (coins < cost) return { ok: false, reason: 'coins', cost };
  writeStep(header.id, { kind: 'buy', id: `buy-${gameId}`, seq: nextSeq(steps), gameId });
  changed();
  return { ok: true, cost };
};

export interface RecordedRun {
  /** Coins this run added to this browser's count. */
  added: number;
  /** Why it was not accepted, as an account's run would be refused. */
  refused?: string;
  /** This browser holds all the runs it can. */
  full?: boolean;
}

/** Keep a finished run. Told again with final figures, it is still one run. */
export const recordGuestRun = (run: GuestRun): RecordedRun => {
  const header = storedHeader();
  if (!header) return { added: 0 };
  let checked: GuestRun;
  try {
    const { gameId, score, pickups, timePlayedMs, metrics } = validateTrustedGameSession(run);
    checked = {
      gameId,
      score,
      pickups,
      timePlayedMs: timePlayedMs ?? 0,
      metrics: (metrics ?? {}) as Record<string, number>,
      clientMutationId: run.clientMutationId,
      finishedAt: run.finishedAt,
    };
  } catch (error) {
    return { added: 0, refused: error instanceof Error ? error.message : 'Not accepted.' };
  }
  const steps = stepsOf(header.id);
  const before = steps.find(step => step.id === run.clientMutationId);
  const { games, runs } = tally(steps.filter(step => step !== before));
  if (!games.includes(checked.gameId)) return { added: 0 };
  const added = guestRunWorth(checked);
  // A run that pays nothing takes no room.
  if (!before && added <= 0) return { added: 0 };
  if (!before && runs >= GUEST_RUN_LIMIT) return { added: 0, full: true };
  writeStep(header.id, {
    kind: 'run',
    id: run.clientMutationId,
    seq: before?.seq ?? nextSeq(steps),
    run: checked,
  });
  changed();
  return { added };
};

const hasPendingClaim = (header: Header, userId: string) =>
  Object.entries(header.claims).some(
    ([progressId, owner]) => owner === userId && pending(progressId).length > 0
  );

export type ClaimMode = 'all' | 'saves';
export type ClaimResult = 'claimed' | 'nothing' | 'pending' | 'not-stored';

/**
 * Give this browser's guest play to an account. 'all', for a new account: the
 * steps and the saves. 'saves', for one with its own coins and games: the saves
 * only; coins and games stay here.
 */
export const claimGuest = (userId: string, mode: ClaimMode): ClaimResult => {
  const header = storedHeader();
  if (!header) return 'nothing';
  const steps = stepsOf(header.id);
  if (!tally(steps).starter) return 'nothing';
  if (mode === 'saves') {
    const copied = copyGuestSaves(userId, false);
    if (copied.failed) return 'not-stored';
    clearGuestSlots(copied.gameIds);
    declineGuest(userId);
    return 'claimed';
  }
  if (hasPendingClaim(header, userId)) return 'pending';

  const onDisk =
    !isOnlyInMemory(HEADER_KEY) &&
    steps.every(step => !isOnlyInMemory(stepKey(header.id, step.id)));
  const before = readDevice(HEADER_KEY)!;
  // Saves are copied first and removed last: a failure in between loses nothing.
  const copied = copyGuestSaves(userId, true);
  if (copied.failed) return 'not-stored';
  const written = writeHeader({
    active: false,
    id: newId(),
    declined: [],
    claims: { ...header.claims, [header.id]: userId },
  });
  // Unrecorded, the play on disk could be given to a second account later.
  if (!written && onDisk) {
    writeDevice(HEADER_KEY, before);
    discardHeld(copied.keys);
    return 'not-stored';
  }
  clearGuestSlots(copied.gameIds);
  moveGuestBests(userId);
  changed();
  return 'claimed';
};

/** Leave it here. This account is not asked about it again. */
export const declineGuest = (userId: string): void => {
  const header = ensureHeader();
  if (header.declined.includes(userId)) return;
  writeHeader({ ...header, declined: [...header.declined, userId] });
  changed();
};

export const guestDeclined = (userId: string): boolean =>
  storedHeader()?.declined.includes(userId) ?? false;

/** What has still to be sent to this account, in order. */
export const claimedSteps = (userId: string): ClaimedStep[] => {
  const header = storedHeader();
  return Object.entries(header?.claims ?? {})
    .filter(([, owner]) => owner === userId)
    .map(([progressId]) => pending(progressId).map(step => ({ ...step, progressId })))
    .sort((a, b) => (a[0]?.seq ?? 0) - (b[0]?.seq ?? 0))
    .flat();
};

/** The server has confirmed it. */
export const removeStep = ({ progressId, id }: ClaimedStep): void => {
  removeDevice(stepKey(progressId, id));
  changed();
};

/** The server will never take it: kept, and not sent again. */
export const refuseStep = (step: ClaimedStep, reason: string): void => {
  const { progressId, ...stored } = step;
  writeStep(progressId, { ...stored, refused: reason });
  changed();
};

export const releaseClaims = (userId: string): void => {
  const header = storedHeader();
  if (!header) return;
  const claims = Object.fromEntries(
    Object.entries(header.claims).filter(
      ([progressId, owner]) => owner !== userId || stepsOf(progressId).length > 0
    )
  );
  if (Object.keys(claims).length === Object.keys(header.claims).length) return;
  writeHeader({ ...header, claims });
  changed();
};

/**
 * The account turned out not to be new, and nothing was sent: the play is this
 * browser's again, unless the guest has started afresh meanwhile.
 */
export const returnClaim = (userId: string, progressId: string): void => {
  const header = storedHeader();
  if (!header || header.claims[progressId] !== userId || tally(stepsOf(header.id)).starter) return;
  const claims = { ...header.claims };
  delete claims[progressId];
  writeHeader({ ...header, id: progressId, claims, declined: [userId] });
  changed();
};
