// Before migration 005 the database can record a run but not pay its XP,
// achievements or challenges. What it could not pay is written into the player's
// settings with that run, and the first run after 005 pays it, in the same
// transaction that clears it.

import { getDailyChallengeExpiresAt } from '@/lib/challenges';
import { isPlainObject } from '@/lib/trustedProgression';
import { UserService } from '@/services/UserServices';

export interface HeldRewards {
  coins: number;
  experience: number;
  /** Finished challenges. Those of today are paid by 005 itself. */
  challenges: Array<{ challengeId: string; reward: number }>;
}

const amount = (value: unknown, max: number): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(0, Math.floor(value)))
    : 0;

export const readHeldRewards = (settings: unknown): HeldRewards => {
  const held = isPlainObject(settings) ? settings.heldRewards : null;
  if (!isPlainObject(held)) return { coins: 0, experience: 0, challenges: [] };
  return {
    coins: amount(held.coins, 1_000_000),
    experience: amount(held.experience, 100_000_000),
    challenges: (Array.isArray(held.challenges) ? held.challenges : [])
      .filter(isPlainObject)
      .filter(entry => typeof entry.challengeId === 'string')
      .map(entry => ({
        challengeId: String(entry.challengeId),
        reward: amount(entry.reward, 5_000),
      })),
  };
};

export const addHeldRewards = (held: HeldRewards, run: HeldRewards): HeldRewards => ({
  coins: held.coins + run.coins,
  experience: held.experience + run.experience,
  challenges: [
    ...held.challenges,
    ...run.challenges.filter(
      entry => !held.challenges.some(known => known.challengeId === entry.challengeId)
    ),
  ],
});

/**
 * Which achievements are in the hold, kept after it is paid: 010 reads this, to
 * leave them out when it pays what nobody has. A hold begun without the list
 * never gets one, because it would not be complete.
 */
export const heldAchievementIds = (
  settings: unknown,
  ids: string[]
): { heldAchievementIds?: string[] } => {
  const before = isPlainObject(settings) ? settings : {};
  const known = before.heldAchievementIds;
  if (!Array.isArray(known)) return 'heldRewards' in before ? {} : { heldAchievementIds: ids };
  return { heldAchievementIds: Array.from(new Set([...known.map(String), ...ids])) };
};

export const isEmpty = (held: HeldRewards): boolean =>
  held.coins === 0 && held.experience === 0 && held.challenges.length === 0;

/** Add what is held to a run that can pay it. */
export const releaseHeldRewards = (
  held: HeldRewards,
  plan: { level: number; experience: number; bonusCoins: number },
  now: Date
): { level: number; experience: number; bonusCoins: number } => {
  if (isEmpty(held)) return plan;
  const next = UserService.applyExperience(plan.level, plan.experience, held.experience);
  const milestoneCoins = UserService.getNewMilestones(plan.level, next.level).reduce(
    (total, milestone) => total + milestone.bonusCoins,
    0
  );
  const challengeCoins = held.challenges
    .filter(
      ({ challengeId }) =>
        Date.parse(getDailyChallengeExpiresAt(challengeId) ?? '') <= now.getTime()
    )
    .reduce((total, { reward }) => total + reward, 0);
  return {
    level: next.level,
    experience: next.experience,
    bonusCoins: plan.bonusCoins + held.coins + milestoneCoins + challengeCoins,
  };
};
