'use client';

// The one path a finished run takes. A receipt with the run's permanent id is on
// this device before the game clears anything, and stays until the server
// confirms it. The server decides what the run is worth; the browser only
// estimates when the server cannot be reached.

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
import type { GuestRun, RecordedRun } from '@/services/guest/guestStore';
import type { ChallengeService } from '@/services/ChallengeService';
import type { CurrencyService } from '@/services/CurrencyService';
import { onRunDecided } from '@/services/runReceipts';
import type { BackPay, TrustedWalletMutationResult } from '@/services/SupabaseArcadeService';
import type { Delivery, OutboxOperation } from '@/services/SupabaseSyncOutbox';
import { UserService } from '@/services/UserServices';

export interface ArcadeRunRecorderOptions {
  session: Session | null;
  achievementService: AchievementService;
  challengeService: ChallengeService;
  currencyService: CurrencyService;
  userService: UserService;
  runWhileHydrating: (callback: () => void) => void;
  reconcileTrustedBalance: (balance: number) => void;
  /** Store an operation without sending it yet. */
  keepReceipt: (operation: OutboxOperation, ownerId: string) => void;
  /** Store an operation, then try to send it. Answers what became of it. */
  deliver: (operation: OutboxOperation, ownerId?: string) => Promise<Delivery>;
  /** Take balance and unlocks from the server again. */
  refreshAccount: () => Promise<boolean>;
  notify: (type: 'achievement' | 'challenge' | 'levelup', title: string, message: string) => void;
  playSound: (sound: SoundName) => void;
  /** Old achievements were paid along with a run. */
  onBackPay?: (backPay: BackPay) => void;
  /** A guest is playing: runs stay in this browser. */
  guest?: boolean;
  keepGuestRun?: (run: GuestRun) => RecordedRun;
}

/** Stands for a guest where an account's id would be. */
const GUEST = 'guest';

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

const buildRun = (
  gameId: string,
  data: GameScore,
  tracked: Record<string, number>,
  clientMutationId: string,
  /** When it was played: the server counts daily tasks for that day. */
  finishedAt: number
): Run => ({
  gameId,
  score: data.score || 0,
  pickups: data.pickups || 0,
  timePlayedMs: data.timePlayedMs || 0,
  metrics: collectSessionMetrics(gameId, data, tracked),
  clientMutationId,
  finishedAt,
  ...(data.earnings && { earnings: data.earnings }),
});

export function useArcadeRunRecorder({
  session,
  achievementService,
  challengeService,
  currencyService,
  userService,
  runWhileHydrating,
  reconcileTrustedBalance,
  keepReceipt,
  deliver,
  refreshAccount,
  notify,
  playSound,
  onBackPay,
  guest = false,
  keepGuestRun,
}: ArcadeRunRecorderOptions) {
  const [problem, setProblem] = useState<string | null>(null);
  const announcedChallenges = useRef(new Set<string>());
  const ownerId = session?.user?.id;
  const signedIn = useRef(ownerId);
  useEffect(() => {
    signedIn.current = ownerId;
    setProblem(null);
  }, [ownerId]);
  /** Who started playing: a run is theirs even if someone else signs in. */
  const player = useRef<string | undefined>(undefined);
  /** The run a game has announced and the shell has not handed over yet. */
  const openRun = useRef<{ gameId: string; id: string; finishedAt: number } | null>(null);

  const guestNow = useRef(guest);
  guestNow.current = guest;
  const startPlaying = useCallback(() => {
    player.current = signedIn.current ?? (guestNow.current ? GUEST : undefined);
    openRun.current = null;
  }, []);

  /** A guest's run is kept here and never sent. */
  const keepForGuest = useCallback(
    (run: Run) => keepGuestRun?.({ ...run, finishedAt: run.finishedAt ?? Date.now() }),
    [keepGuestRun]
  );

  useEffect(
    () =>
      onRunDecided((gameId, data) => {
        const owner = player.current ?? signedIn.current;
        if (!owner) return;
        if (openRun.current?.gameId !== gameId) {
          openRun.current = { gameId, id: createMutationId(), finishedAt: Date.now() };
        }
        const run = buildRun(
          gameId,
          data,
          achievementService.peekRunMetrics(gameId),
          openRun.current.id,
          openRun.current.finishedAt
        );
        if (owner === GUEST) keepForGuest(run);
        else keepReceipt({ kind: 'trusted-session-record', payload: run }, owner);
      }),
    [achievementService, keepForGuest, keepReceipt]
  );

  /**
   * Unlock these locally and announce the ones that are new on this device.
   * With no `describe` they are only recorded, for a caller with its own notice.
   */
  const unlockAchievements = useCallback(
    (ids: string[], describe: ((reward: number) => string) | null) => {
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
      if (!describe) return fresh;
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
      if (result.backPay) onBackPay?.(result.backPay);
      if (result.challenges) updateChallenges(result.challenges);
      result.challengeRewards?.forEach(paid =>
        announceChallenge(paid.challengeId, paid.title, ` - +${paid.reward} coins`)
      );
      if (result.rewardsHeld) {
        setProblem(
          'Your run is saved. Its bonus rewards are on hold while the arcade is updated, and will be paid after a later run.'
        );
      } else if (result.alreadyPaid) {
        setProblem(
          'Your run is saved. Some of it was already paid from another copy of this save, so only the rest was paid.'
        );
      } else if (result.challengesClosed) {
        setProblem(
          'Your run is saved and paid. It was played on an earlier day, so it did not count toward daily challenges.'
        );
      }
    },
    [
      announceChallenge,
      onBackPay,
      raiseLevel,
      reconcileTrustedBalance,
      unlockAchievements,
      updateChallenges,
    ]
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
      console.warn('Run refused:', reason);
      setProblem('That run was not accepted, so it was not saved or paid.');
      // Drop anything shown for that run by taking the server's balance again.
      void refreshAccount();
    },
    [refreshAccount]
  );

  const recordRun = useCallback(
    (gameId: string, data: GameScore) => {
      const owner = player.current ?? signedIn.current;
      if (!owner) return;
      const open = openRun.current?.gameId === gameId ? openRun.current : null;
      const id = open?.id ?? createMutationId();
      const finishedAt = open?.finishedAt ?? Date.now();
      openRun.current = null;

      const run = buildRun(
        gameId,
        data,
        achievementService.takeRunMetrics(gameId),
        id,
        finishedAt
      );
      const coins = data.coinsEarned || 0;
      setProblem(null);

      if (owner === GUEST) {
        const kept = keepForGuest(run);
        if (kept?.refused) setProblem('That run was not accepted, so it added no coins.');
        return;
      }

      void deliver({ kind: 'trusted-session-record', payload: run }, owner)
        .then(delivery => {
          // Someone else is signed in: none of this belongs on their screen.
          if (signedIn.current !== owner) return;
          if (delivery.status === 'refused') {
            reportRejected(delivery.error.message);
            return;
          }
          if (delivery.status === 'waiting') {
            // Kept until the game is unlocked: show nothing for it yet.
            if (delivery.held) {
              setProblem(`Run not saved yet: ${delivery.held}`);
              return;
            }
            applyOffline(run, coins);
            return;
          }
          const result = delivery.result as TrustedWalletMutationResult;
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
        .catch(error => console.error('Could not show the run’s result:', error));
    },
    [
      achievementService,
      addExperience,
      addLocalStats,
      announceChallenge,
      applyOffline,
      applySessionResult,
      deliver,
      keepForGuest,
      localChallengeProgress,
      reportRejected,
    ]
  );

  /** Hand over a run that ended just before the player left the game. */
  const finishOpenRun = useCallback(
    (gameId: string, data: GameScore | undefined) => {
      if (data && openRun.current?.gameId === gameId) recordRun(gameId, data);
    },
    [recordRun]
  );

  return {
    recordRun,
    startPlaying,
    finishOpenRun,
    applySessionResult,
    reportRejected,
    reportProblem: setProblem,
    unlockAchievements,
    problem,
    dismissProblem: useCallback(() => setProblem(null), []),
  };
}
