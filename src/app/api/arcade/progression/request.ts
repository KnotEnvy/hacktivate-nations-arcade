// Turns an untrusted request body into one known action, or rejects it.

import {
  isPlainObject,
  TrustedProgressionValidationError,
  validateAchievementIds,
  validateTrustedChallengeSync,
  validateTrustedGameSession,
  type TrustedChallengeSyncInput,
  type TrustedGameSessionInput,
  type ValidatedChallengeSync,
} from '@/lib/trustedProgression';

/** Whether a run was sent as it ended, or waited in the offline queue. */
export type Arrival = 'live' | 'late';

/** Longer than a slow request takes: the run waited in the queue. */
const LATE_AFTER_MS = 2 * 60 * 1000;

/** No stored run is older than this; a larger figure is nonsense. */
const MAX_HELD_MS = 366 * 24 * 60 * 60 * 1000;

// Only the player's own browser can say how long it held a run. It places an
// honest run on the day it was played; it is no proof against a cheat.
const holdOf = (queuedMs: unknown): { arrival: Arrival | null; queuedMs: number } =>
  typeof queuedMs === 'number' && Number.isFinite(queuedMs) && queuedMs >= 0
    ? {
        arrival: queuedMs > LATE_AFTER_MS ? 'late' : 'live',
        queuedMs: Math.min(queuedMs, MAX_HELD_MS),
      }
    : { arrival: null, queuedMs: 0 };

export type ProgressionAction =
  | { action: 'bootstrap' }
  | {
      action: 'record-session';
      session: TrustedGameSessionInput & { clientMutationId: string };
      arrival: Arrival | null;
      /** How long the browser held the run before sending it; 0 if not said. */
      queuedMs: number;
    }
  | { action: 'daily-challenges' }
  /** Pay achievements from before the server paid for them. */
  | { action: 'back-pay' }
  | { action: 'back-pay-seen'; upTo: number }
  | { action: 'claim-achievements'; achievementIds: string[] }
  | { action: 'sync-challenges' }
  | { action: 'claim-challenge'; challenge: ValidatedChallengeSync }
  | { action: 'unlock-tier'; tier: number; expectedCost?: number }
  | { action: 'unlock-game'; gameId: string; expectedCost?: number }
  | { action: 'choose-first-game'; gameId: string };

const MAX_ACHIEVEMENT_IDS = 256;
const MAX_SYNCED_CHALLENGES = 16;
const MAX_ID_LENGTH = 128;
const MAX_TIER = 10;

const reject = (message: string): never => {
  throw new TrustedProgressionValidationError(message);
};

const isId = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= MAX_ID_LENGTH;

/** The price the player saw. Browsers from before it was sent leave it out. */
const parseExpectedCost = (value: unknown): { expectedCost?: number } => {
  if (value === undefined) return {};
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
    ? { expectedCost: value }
    : reject('expectedCost must be a whole number.');
};

const parseChallenge = (value: unknown): TrustedChallengeSyncInput => {
  if (!isPlainObject(value) || !isId(value.challengeId)) {
    return reject('A challenge entry is malformed.');
  }
  return {
    challengeId: value.challengeId,
    progress: value.progress as number,
    completed: value.completed === true,
  };
};

export const parseProgressionRequest = (body: unknown): ProgressionAction => {
  if (!isPlainObject(body)) {
    return reject('Request body must be a JSON object.');
  }

  switch (body.action) {
    case 'bootstrap':
      return { action: 'bootstrap' };
    case 'record-session': {
      const session = validateTrustedGameSession(
        body as unknown as TrustedGameSessionInput
      );
      const { clientMutationId } = session;
      if (!clientMutationId || clientMutationId.length > MAX_ID_LENGTH) {
        return reject('A valid client mutation id is required.');
      }
      return {
        action: 'record-session',
        session: { ...session, clientMutationId },
        ...holdOf(body.queuedMs),
      };
    }
    case 'daily-challenges':
      return { action: 'daily-challenges' };
    case 'back-pay':
      return { action: 'back-pay' };
    case 'back-pay-seen': {
      const { upTo } = body;
      return typeof upTo === 'number' && Number.isSafeInteger(upTo) && upTo > 0
        ? { action: 'back-pay-seen', upTo }
        : reject('upTo must be a receipt number.');
    }
    case 'claim-achievements': {
      const ids = body.achievementIds;
      if (!Array.isArray(ids) || ids.length > MAX_ACHIEVEMENT_IDS || !ids.every(isId)) {
        return reject('achievementIds must be a list of ids.');
      }
      return { action: 'claim-achievements', achievementIds: validateAchievementIds(ids) };
    }
    case 'sync-challenges': {
      const { challenges } = body;
      if (!Array.isArray(challenges) || challenges.length > MAX_SYNCED_CHALLENGES) {
        return reject('challenges must be a short list.');
      }
      // Older pages still send the tasks they chose. They are checked and
      // accepted, so a queued copy drains, but nothing in them is stored.
      validateTrustedChallengeSync(challenges.map(parseChallenge));
      return { action: 'sync-challenges' };
    }
    case 'claim-challenge': {
      const [challenge] = validateTrustedChallengeSync([
        parseChallenge({ ...body, completed: true }),
      ]);
      return { action: 'claim-challenge', challenge };
    }
    case 'unlock-tier': {
      const { tier } = body;
      if (typeof tier !== 'number' || !Number.isInteger(tier) || tier < 0 || tier > MAX_TIER) {
        return reject('tier must be a whole number.');
      }
      return { action: 'unlock-tier', tier, ...parseExpectedCost(body.expectedCost) };
    }
    case 'unlock-game':
      return isId(body.gameId)
        ? {
            action: 'unlock-game',
            gameId: body.gameId,
            ...parseExpectedCost(body.expectedCost),
          }
        : reject('gameId is required.');
    case 'choose-first-game':
      return isId(body.gameId)
        ? { action: 'choose-first-game', gameId: body.gameId }
        : reject('gameId is required.');
    default:
      return reject('Unsupported progression action.');
  }
};
