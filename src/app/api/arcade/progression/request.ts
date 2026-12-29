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

export type ProgressionAction =
  | { action: 'bootstrap' }
  | { action: 'record-session'; session: TrustedGameSessionInput & { clientMutationId: string } }
  | { action: 'claim-achievements'; achievementIds: string[] }
  | { action: 'sync-challenges'; challenges: ValidatedChallengeSync[] }
  | { action: 'claim-challenge'; challenge: ValidatedChallengeSync }
  | { action: 'unlock-tier'; tier: number }
  | { action: 'unlock-game'; gameId: string };

const MAX_ACHIEVEMENT_IDS = 256;
const MAX_SYNCED_CHALLENGES = 16;
const MAX_ID_LENGTH = 128;
const MAX_TIER = 10;

const reject = (message: string): never => {
  throw new TrustedProgressionValidationError(message);
};

const isId = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= MAX_ID_LENGTH;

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
      return { action: 'record-session', session: { ...session, clientMutationId } };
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
      return {
        action: 'sync-challenges',
        challenges: validateTrustedChallengeSync(challenges.map(parseChallenge)),
      };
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
      return { action: 'unlock-tier', tier };
    }
    case 'unlock-game':
      return isId(body.gameId)
        ? { action: 'unlock-game', gameId: body.gameId }
        : reject('gameId is required.');
    default:
      return reject('Unsupported progression action.');
  }
};
