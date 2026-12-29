'use client';

// The one path a finished run takes. The server decides what it is worth; the
// browser only estimates when the server cannot be reached.

import { useCallback, useEffect, useRef, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { ACHIEVEMENTS } from '@/data/Achievements';
import { getChallengeTemplate, isDailyMultiplierActive } from '@/lib/challenges';
import { ECONOMY } from '@/lib/constants';
import {
  buildTrustedChallengeProgressUpdate,
  buildTrustedSessionProgressionState,
  collectSessionMetrics,
  findReachedAchievements,
  type TrustedGameSessionInput,
} from '@/lib/trustedProgression';
import type { GameScore } from '@/lib/types';
import type { AchievementService } from '@/services/AchievementService';
import type { SoundName } from '@/services/AudioManager';
import type { ChallengeService } from '@/services/ChallengeService';
import type { CurrencyService } from '@/services/CurrencyService';
import {
  TrustedProgressionRequestError,
  type SupabaseArcadeService,
  type TrustedWalletMutationResult,
} from '@/services/SupabaseArcadeService';
import type { SupabaseSyncOutbox } from '@/services/SupabaseSyncOutbox';
import { UserService } from '@/services/UserServices';

export interface ArcadeRunRecorderOptions {
  session: Session | null;
  supabaseService: SupabaseArcadeService | null;
  achievementService: AchievementService;
  challengeService: ChallengeService;
  currencyService: CurrencyService;
  userService: UserService;
  runWhileHydrating: (callback: () => void) => void;
  reconcileTrustedBalance: (balance: number) => void;
  queueSyncOperation: (operation: Parameters<SupabaseSyncOutbox['enqueue']>[0]) => void;
  notify: (type: 'achievement' | 'challenge' | 'levelup', title: string, message: string) => void;
  playSound: (sound: SoundName) => void;
}

/** Statuses the server answers when a run will never be accepted. */
const REJECTED_STATUSES = [400, 413, 422];

type Run = TrustedGameSessionInput & {
  pickups: number;
  timePlayedMs: number;
  metrics: Record<string, number>;
  clientMutationId: string;
};

const createMutationId = () =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

export function useArcadeRunRecorder({
  session,
  supabaseService,
  achievementService,
  challengeService,
  currencyService,
  userService,
  runWhileHydrating,
  reconcileTrustedBalance,
  queueSyncOperation,
  notify,
  playSound,
}: ArcadeRunRecorderOptions) {
  const [problem, setProblem] = useState<string | null>(null);
  const announcedChallenges = useRef(new Set<string>());
  const ownerId = session?.user?.id;
  useEffect(() => setProblem(null), [ownerId]);

  /** Unlock these locally and announce the ones that are new on this device. */
  const unlockAchievements = useCallback(
    (ids: string[], describe: (reward: number) => string) => {
      const unlocked = achievementService.getUnlockedAchievements();
      const known = new Set(achievementService.getUnlockedAchievementIds());
      const fresh = ACHIEVEMENTS.filter(a => ids.includes(a.id) && !known.has(a.id));
      if (fresh.length === 0) return fresh;

      runWhileHydrating(() => {
        achievementService.setUnlockedAchievements([
          ...Array.from(known, id => ({
            id,
            unlockedAt: unlocked.find(a => a.id === id)?.unlockedAt,
          })),
          ...fresh.map(a => ({ id: a.id, unlockedAt: new Date() })),
        ]);
        userService.updateStats({ achievementsUnlocked: known.size + fresh.length });
      });
      fresh.forEach(achievement => {
        playSound('success');
        notify('achievement', achievement.title, describe(achievement.reward));
      });
      return fresh;
    },
    [achievementService, notify, playSound, runWhileHydrating, userService]
  );

  const raiseLevel = useCallback(
    (level: number, experience: number) => {
      const before = userService.getProfile();
      const nextLevel = Math.max(before.level, level);
      userService.updateProfile({
        level: nextLevel,
        experience: Math.max(before.experience, experience),
      });
      if (nextLevel === before.level) return;

      playSound('powerup');
      notify('levelup', 'Level Up!', `You reached level ${nextLevel}!`);
      UserService.getNewPerks(before.level, nextLevel).forEach(perk =>
        notify('levelup', `Perk Unlocked: ${perk.name}`, perk.description)
      );
      UserService.getNewMilestones(before.level, nextLevel).forEach(milestone =>
        notify('levelup', milestone.title, milestone.description)
      );
    },
    [notify, playSound, userService]
  );

  const updateChallenges = useCallback(
    (updates: Array<{ challengeId: string; progress: number; completed: boolean }>) => {
      const current = challengeService.getChallenges();
      const next = current.map(challenge => {
        const update = updates.find(u => u.challengeId === challenge.id);
        return update
          ? {
              ...challenge,
              progress: Math.max(challenge.progress, update.progress),
              completed: challenge.completed || update.completed,
            }
          : challenge;
      });
      const wasActive = isDailyMultiplierActive(current);
      runWhileHydrating(() => challengeService.setChallenges(next));

      if (!wasActive && isDailyMultiplierActive(next)) {
        playSound('powerup');
        notify(
          'challenge',
          'All Daily Challenges Complete!',
          `Coins are now multiplied by ${ECONOMY.DAILY_CHALLENGE_MULTIPLIER}x`
        );
      }
      return next.filter((challenge, index) => challenge.completed && !current[index].completed);
    },
    [challengeService, notify, playSound, runWhileHydrating]
  );

  const announceChallenge = useCallback(
    (challengeId: string, title: string, message: string) => {
      if (announcedChallenges.current.has(challengeId)) return;
      announcedChallenges.current.add(challengeId);
      playSound('success');
      notify('challenge', 'Challenge Complete!', `${title}${message}`);
      userService.updateStats({
        challengesCompleted: userService.getStats().challengesCompleted + 1,
      });
    },
    [notify, playSound, userService]
  );

  /** Apply what the server says about a recorded run, live or replayed. */
  const applySessionResult = useCallback(
    (result: TrustedWalletMutationResult) => {
      reconcileTrustedBalance(result.balance);
      if (result.level !== undefined && result.experience !== undefined) {
        raiseLevel(result.level, result.experience);
      }
      // Without 005 the server records achievements but pays nothing for them.
      unlockAchievements(result.achievementIds ?? [], reward =>
        result.level === undefined ? 'Unlocked' : `+${reward} coins`
      );
      if (result.challenges) updateChallenges(result.challenges);
      result.challengeRewards?.forEach(paid =>
        announceChallenge(paid.challengeId, paid.title, ` - +${paid.reward} coins`)
      );
    },
    [announceChallenge, raiseLevel, reconcileTrustedBalance, unlockAchievements, updateChallenges]
  );

  const addLocalStats = useCallback(
    (run: Run) => {
      const profile = userService.getProfile();
      const state = buildTrustedSessionProgressionState({
        currentStats: userService.getStats(),
        currentSettings: {},
        currentGamesPlayed: userService.getStats().gamesPlayed,
        currentTotalPlayTime: profile.totalPlayTime,
        session: run,
        // The game already banked its coins, which counted them.
        rewardAwarded: 0,
      });
      userService.updateStats(state.stats);
      userService.updateProfile({
        totalPlayTime: state.totalPlayTime,
        gamesPlayed: state.gamesPlayed,
      });
    },
    [userService]
  );

  const localChallengeProgress = useCallback(
    (run: Run, coins: number) =>
      updateChallenges(
        challengeService.getChallenges().flatMap(challenge => {
          const update = buildTrustedChallengeProgressUpdate({
            challengeId: challenge.id,
            currentProgress: challenge.progress,
            session: run,
            rewardAwarded: coins,
          });
          return update ? [update] : [];
        })
      ),
    [challengeService, updateChallenges]
  );

  const addExperience = useCallback(
    (run: Run, coins: number) => {
      const { level, experience } = userService.getProfile();
      const next = UserService.applyExperience(
        level,
        experience,
        UserService.experienceForRun(coins, run.timePlayedMs, level)
      );
      raiseLevel(next.level, next.experience);
      return { previousLevel: level, level: next.level };
    },
    [raiseLevel, userService]
  );

  /**
   * The server cannot be reached and the run is queued: show the expected
   * result now. The server's balance replaces these coins when it replays.
   */
  const applyOffline = useCallback(
    (run: Run, coins: number) => {
      addLocalStats(run);
      const { previousLevel, level } = addExperience(run, coins);
      UserService.getNewMilestones(previousLevel, level).forEach(milestone =>
        currencyService.addCoins(milestone.bonusCoins, `milestone_level_${milestone.level}`)
      );

      const stats = userService.getStats();
      unlockAchievements(
        findReachedAchievements({
          gameId: run.gameId,
          score: run.score,
          metrics: run.metrics,
          totals: {
            games_played: stats.gamesPlayed,
            total_playtime: userService.getProfile().totalPlayTime,
            total_coins: currencyService.getCurrentCoins(),
            total_coins_earned: stats.coinsEarned,
            total_jumps: stats.totalJumps,
            powerups_total: stats.powerupsUsed,
          },
        }).map(achievement => achievement.id),
        reward => `+${reward} coins`
      ).forEach(achievement =>
        currencyService.addCoins(achievement.reward, `achievement_${achievement.id}`)
      );

      const multiplier = userService.getPerkModifiers().challengeRewardMultiplier;
      localChallengeProgress(run, coins).forEach(challenge => {
        const reward = Math.floor(
          (getChallengeTemplate(challenge.id)?.reward ?? challenge.reward) * multiplier
        );
        currencyService.addCoins(reward, `challenge_${challenge.id}`);
        announceChallenge(challenge.id, challenge.title, ` - +${reward} coins`);
      });
    },
    [
      addExperience,
      addLocalStats,
      announceChallenge,
      currencyService,
      localChallengeProgress,
      unlockAchievements,
      userService,
    ]
  );

  const reportRejected = useCallback(
    (reason: string) => {
      setProblem(`Run not saved: ${reason}`);
      // Drop anything shown for that run by taking the server's balance again.
      if (supabaseService && session?.access_token) {
        void supabaseService
          .bootstrapTrusted({ accessToken: session.access_token })
          .then(({ wallet }) => reconcileTrustedBalance(wallet.balance))
          .catch(error => console.warn('Balance refresh failed:', error));
      }
    },
    [reconcileTrustedBalance, session?.access_token, supabaseService]
  );

  const recordRun = useCallback(
    (gameId: string, data: GameScore) => {
      const accessToken = session?.access_token;
      if (!accessToken || !supabaseService) return;

      const run: Run = {
        gameId,
        score: data.score || 0,
        pickups: data.pickups || 0,
        timePlayedMs: data.timePlayedMs || 0,
        metrics: collectSessionMetrics(
          gameId,
          data,
          achievementService.takeRunMetrics(gameId)
        ),
        clientMutationId: createMutationId(),
        finishedAt: Date.now(),
      };
      const coins = data.coinsEarned || 0;
      setProblem(null);

      void supabaseService
        .recordTrustedGameSession(run, { accessToken })
        .then(result => {
          if (!result.duplicate) {
            addLocalStats(run);
            // Added here as well as on the server, so the bar still moves in a
            // browser that is ahead of it. The server's total wins if higher.
            addExperience(run, result.rewardAwarded ?? coins);
            if (result.level === undefined) {
              // Server without 005: challenges are still tracked locally.
              localChallengeProgress(run, coins).forEach(challenge =>
                announceChallenge(challenge.id, challenge.title, '')
              );
            }
          }
          applySessionResult(result);
        })
        .catch(error => {
          console.warn('Trusted session sync failed:', error);
          if (
            error instanceof TrustedProgressionRequestError &&
            REJECTED_STATUSES.includes(error.status)
          ) {
            reportRejected(error.message);
            return;
          }
          queueSyncOperation({ kind: 'trusted-session-record', payload: run });
          // 409: the server does not have this game's unlock. It may be queued
          // ahead of the run, so keep the run, but show nothing for it yet.
          if (error instanceof TrustedProgressionRequestError && error.status === 409) {
            setProblem(`Run not saved yet: ${error.message}`);
            return;
          }
          applyOffline(run, coins);
        });
    },
    [
      achievementService,
      addExperience,
      addLocalStats,
      announceChallenge,
      applyOffline,
      applySessionResult,
      localChallengeProgress,
      queueSyncOperation,
      reportRejected,
      session?.access_token,
      supabaseService,
    ]
  );

  return {
    recordRun,
    applySessionResult,
    reportRejected,
    reportProblem: setProblem,
    unlockAchievements,
    problem,
    dismissProblem: useCallback(() => setProblem(null), []),
  };
}
