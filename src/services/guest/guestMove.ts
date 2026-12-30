// Guest play going into the account it was given to, one step at a time, through
// the same requests normal play makes. The server works out every coin.
//
// A step is removed only once the server has confirmed it. Sending one again is
// harmless: a run is recorded once by its id, the free game is granted once and
// an owned game is not charged for. So a lost reply, a closed tab or a second
// tab changes nothing.

import { TrustedProgressionRequestError, type SupabaseArcadeService } from '@/services/SupabaseArcadeService';
import {
  claimedSteps,
  refuseStep,
  releaseClaims,
  removeStep,
  returnClaim,
  type ClaimedStep,
} from './guestStore';

/** The server takes 30 runs a minute. */
const RETRY_LIMITED_MS = 20_000;
const RETRY_MS = 15_000;

export interface MoveAnswer {
  /** Said when the free game is granted. */
  starter?: string;
  balance?: number;
  unlockedGames?: string[];
  unlockedTiers?: number[];
  achievementIds?: string[];
}

export interface MoveResult {
  /**
   * 'waiting': try again after `retryInMs`. 'stuck': games in `waitingFor` could
   * not be bought yet; their runs are kept.
   */
  status: 'done' | 'waiting' | 'stuck' | 'stopped' | 'nothing' | 'not-new';
  left: number;
  refused: number;
  waitingFor: string[];
  retryInMs?: number;
}

export interface MoveOptions {
  userId: string;
  service: Pick<
    SupabaseArcadeService,
    'chooseFirstGameTrusted' | 'recordTrustedGameSession' | 'unlockGameTrusted'
  >;
  accessToken: string;
  /** False once this account is no longer the one signed in. */
  isCurrent: () => boolean;
  onAnswer?: (answer: MoveAnswer) => void;
  onProgress?: (left: number) => void;
}

interface AccountRecord {
  unlocked_games?: string[] | null;
  unlocked_tiers?: number[] | null;
  games_played?: number | null;
  total_play_time?: number | null;
  experience?: number | null;
  level?: number | null;
  settings?: unknown;
}

/**
 * Whether an account may take everything: it has played and earned nothing, and
 * at most chosen the same free game.
 */
export const isFreshAccount = (
  player: AccountRecord,
  wallet: { balance?: number | null; lifetime_earned?: number | null },
  guestStarter: string
): boolean => {
  const chosen = (player.settings as { firstGame?: unknown } | null | undefined)?.firstGame;
  return (
    (player.unlocked_games ?? []).every(id => id === guestStarter) &&
    (chosen === undefined || chosen === guestStarter) &&
    (player.unlocked_tiers ?? []).every(tier => tier === 0) &&
    !player.games_played &&
    !player.total_play_time &&
    !player.experience &&
    (player.level ?? 1) <= 1 &&
    !wallet.balance &&
    !wallet.lifetime_earned
  );
};

const send = (
  { service, accessToken }: MoveOptions,
  step: ClaimedStep
): Promise<MoveAnswer> => {
  const options = { accessToken };
  if (step.kind === 'start') return service.chooseFirstGameTrusted(step.gameId, options);
  // No price is sent: the server charges what it charges, from what it counted.
  if (step.kind === 'buy') return service.unlockGameTrusted(step.gameId, options);
  return service.recordTrustedGameSession(step.run, options);
};

const run = async (options: MoveOptions): Promise<MoveResult> => {
  const { userId, isCurrent, onAnswer, onProgress } = options;
  let refused = 0;
  const result = (status: MoveResult['status'], waitingFor: string[] = [], retryInMs?: number) => ({
    status,
    left: claimedSteps(userId).length,
    refused,
    waitingFor,
    ...(retryInMs !== undefined && { retryInMs }),
  });
  if (claimedSteps(userId).length === 0) {
    releaseClaims(userId);
    return result('nothing');
  }

  for (;;) {
    let progressed = false;
    const waitingFor = new Set<string>();
    for (const step of claimedSteps(userId)) {
      if (!isCurrent()) return result('stopped');
      try {
        const answer = await send(options, step);
        removeStep(step);
        progressed = true;
        onAnswer?.(answer);
        onProgress?.(claimedSteps(userId).length);
      } catch (error) {
        const refusal = error instanceof TrustedProgressionRequestError ? error : null;
        // Its purchase has not gone through: the run waits for it.
        if (step.kind === 'run' && refusal?.code === 'not_unlocked') {
          waitingFor.add(step.run.gameId);
        } else if (step.kind === 'buy' && refusal?.status === 409) {
          waitingFor.add(step.gameId);
        } else if (step.kind === 'start' && refusal?.code === 'already_chosen') {
          returnClaim(userId, step.progressId);
          return result('not-new');
        } else if (refusal && [400, 413, 422].includes(refusal.status)) {
          refuseStep(step, refusal.message);
          refused += 1;
          progressed = true;
        } else {
          console.warn('Guest progress is waiting to be sent:', error);
          return result('waiting', [], refusal?.status === 429 ? RETRY_LIMITED_MS : RETRY_MS);
        }
      }
    }
    if (claimedSteps(userId).length === 0) {
      releaseClaims(userId);
      return result('done');
    }
    // Later runs may have paid for a purchase that was short: go round again
    // for as long as that gets something through.
    if (!progressed) return result('stuck', [...waitingFor]);
  }
};

const running = new Map<string, Promise<MoveResult>>();

/** Send what is waiting for this account. One sender at a time, over all tabs. */
export const moveGuestProgress = (options: MoveOptions): Promise<MoveResult> => {
  const { userId } = options;
  const under = running.get(userId);
  if (under) return under;
  const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
  const move = (
    locks
      ? (locks.request(`hna-guest-move:${userId}`, () => run(options)) as Promise<MoveResult>)
      : run(options)
  ).finally(() => running.delete(userId));
  running.set(userId, move);
  return move;
};
