'use client';

import { useEffect } from 'react';
import type { Session } from '@supabase/supabase-js';
import { getDailyChallengeExpiresAt, createDailyChallengeId, getDayKey } from '@/lib/challenges';
import { DEFAULT_UNLOCKED_GAME_IDS } from '@/lib/unlocks';
import type { ChallengeService } from '@/services/ChallengeService';
import { showDailyChallenges } from '@/services/dailyChallengeSync';
import type { SupabaseArcadeService } from '@/services/SupabaseArcadeService';

const msUntilNextDay = (now: Date): number =>
  Date.parse(getDailyChallengeExpiresAt(createDailyChallengeId(getDayKey(now), 'any'))!) -
  now.getTime();

/**
 * Turn the day over at UTC midnight, and when a sleeping tab wakes: the set,
 * its countdown and its bonus change together, then the server's copy replaces
 * the local one.
 */
export function useDailyChallengeRollover({
  challengeService,
  supabaseService,
  session,
  unlockedGames,
}: {
  challengeService: ChallengeService;
  supabaseService: SupabaseArcadeService | null;
  session: Session | null;
  unlockedGames: string[];
}): void {
  const userId = session?.user.id;
  const accessToken = session?.access_token;

  useEffect(() => {
    if (!userId) return;
    challengeService.setPlayer(
      userId,
      Array.from(new Set([...DEFAULT_UNLOCKED_GAME_IDS, ...unlockedGames]))
    );
  }, [challengeService, unlockedGames, userId]);

  useEffect(() => {
    let timer: number | undefined;
    let active = true;
    // Set until the server has answered for the day that started.
    let unfetched = false;

    const refresh = () => {
      if (challengeService.rollOver()) unfetched = true;
      if (!unfetched || !supabaseService || !accessToken) return;
      void supabaseService
        .fetchDailyChallenges({ accessToken })
        .then(({ challenges }) => {
          if (!active) return;
          unfetched = false;
          showDailyChallenges(challengeService, challenges);
        })
        .catch(error => console.warn('Daily challenges could not be refreshed:', error));
    };
    const arm = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        refresh();
        arm();
      }, msUntilNextDay(new Date()) + 500);
    };
    const wake = () => {
      if (document.visibilityState === 'hidden') return;
      refresh();
      arm();
    };

    arm();
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', wake);
    window.addEventListener('online', wake);
    return () => {
      active = false;
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('focus', wake);
      window.removeEventListener('online', wake);
    };
  }, [accessToken, challengeService, supabaseService]);
}
