// What one run does to an account, computed from a snapshot of it. Pure: the
// database function applies the result only if the snapshot is still current.

import {
  getChallengeTemplate,
  getDailyChallengeExpiresAt,
  getDayKey,
  isDailyMultiplierActive,
  isSwappedOut,
} from '@/lib/challenges';
import {
  advancePlayDays,
  buildTrustedChallengeProgressUpdate,
  buildTrustedSessionProgressionState,
  calculateTrustedGameReward,
  getAchievementDefinition,
  getTrustedProgressionSettings,
  getTrustedSessionAchievementIds,
  getUnlockTotals,
  isPlainObject,
  type AccountTotals,
  type TrustedChallengeProgressUpdate,
  type TrustedGameSessionInput,
} from '@/lib/trustedProgression';
import { UserService } from '@/services/UserServices';

const DAY_MS = 24 * 60 * 60 * 1000;

export interface AccountSnapshot {
  level: number;
  experience: number;
  gamesPlayed: number;
  totalPlayTime: number;
  stats: unknown;
  settings: unknown;
  /** Everything the account may play, its free game included. */
  unlockedGames: string[];
  starter: string | null;
  balance: number;
  lifetimeEarned: number;
  achievementIds: string[];
  challenges: Array<{
    challenge_id: string;
    type: string;
    progress: number;
    target: number;
    completed_at: string | null;
    expires_at?: string;
  }>;
}

/** Today's assignments: the only ones a run may move. */
const activeChallenges = (rows: AccountSnapshot['challenges'], now: Date) =>
  rows.filter(row => {
    const expires = Date.parse(getDailyChallengeExpiresAt(row.challenge_id) ?? '');
    return expires > now.getTime() && expires <= now.getTime() + DAY_MS && !isSwappedOut(row);
  });

export const challengePayout = (challengeId: string, level: number): number =>
  Math.floor(
    (getChallengeTemplate(challengeId)?.reward ?? 0) *
      UserService.getPerkModifiersForLevel(level).challengeRewardMultiplier
  );

export const planSessionCommit = (
  session: TrustedGameSessionInput,
  account: AccountSnapshot,
  now: Date,
  playedAt: Date = now
) => {
  const today = activeChallenges(account.challenges, now);
  // A stored run from an earlier day arrives after that day's tasks closed. It
  // is paid as that day would have paid it, and counts toward no other day.
  const challengesClosed = getDayKey(playedAt) < getDayKey(now);
  const playedDay = challengesClosed ? activeChallenges(account.challenges, playedAt) : today;
  const reward = calculateTrustedGameReward({
    level: account.level,
    gameId: session.gameId,
    score: session.score,
    pickups: session.pickups,
    timePlayedMs: session.timePlayedMs ?? 0,
    dailyChallengeMultiplierActive: isDailyMultiplierActive(playedDay),
  });

  const next = UserService.applyExperience(
    account.level,
    account.experience,
    UserService.experienceForRun(reward, session.timePlayedMs ?? 0, account.level)
  );
  const bonusCoins = UserService.getNewMilestones(account.level, next.level).reduce(
    (total, milestone) => total + milestone.bonusCoins,
    0
  );

  const state = buildTrustedSessionProgressionState({
    currentStats: account.stats,
    currentSettings: getTrustedProgressionSettings(account.settings),
    currentGamesPlayed: account.gamesPlayed,
    currentTotalPlayTime: account.totalPlayTime,
    session,
    rewardAwarded: reward,
  });
  const playDays = advancePlayDays(
    isPlainObject(account.settings) ? account.settings.playDays : undefined,
    now
  );

  const achievementsFor = (totals: AccountTotals) =>
    getTrustedSessionAchievementIds({
      session,
      totalPlayTime: state.totalPlayTime,
      stats: state.stats,
      settings: state.settings,
      existingAchievementIds: account.achievementIds,
      totals,
    });

  const challengeUpdates = today
    .map(row => {
      const update = buildTrustedChallengeProgressUpdate({
        challengeId: row.challenge_id,
        currentProgress: row.progress,
        session,
        rewardAwarded: reward,
      });
      if (!update) return update;
      const progress = challengesClosed ? Math.min(update.target, row.progress) : update.progress;
      return {
        ...update,
        progress,
        completed: progress >= update.target,
        changed: progress !== row.progress,
      };
    })
    .filter((update): update is TrustedChallengeProgressUpdate & { changed: boolean } =>
      Boolean(update)
    );

  return {
    challengesClosed,
    reward,
    bonusCoins,
    level: next.level,
    experience: next.experience,
    state,
    settings: {
      playedGameIds: state.settings.playedGameIds,
      bestScoresByGame: state.settings.bestScoresByGame,
      playDays,
    },
    achievements: achievementsFor({
      ...getUnlockTotals(account.unlockedGames, account.starter),
      consecutive_days: playDays.streak,
      total_coins: account.balance + reward + bonusCoins,
      total_coins_earned: Math.max(
        state.stats.coinsEarned,
        account.lifetimeEarned + reward + bonusCoins
      ),
    }).map(id => ({ id, reward: getAchievementDefinition(id)?.reward ?? 0 })),
    /** What the pre-005 commit function accepts: it records but never pays. */
    unpaidAchievementIds: () => achievementsFor({}),
    challengeUpdates,
  };
};
