// Bringing the server's set of daily tasks into this browser.

import { getChallengeTemplate, isSwappedOut } from '@/lib/challenges';
import type { Database } from '@/lib/supabase.types';
import type { Challenge, ChallengeService } from '@/services/ChallengeService';
import type { SupabaseArcadeService } from '@/services/SupabaseArcadeService';

type Assignment = Database['public']['Tables']['challenge_assignments']['Row'];

export const toChallenge = (row: Assignment): Challenge => ({
  id: row.challenge_id,
  title: row.title,
  description: row.description,
  type: row.type,
  gameId: row.game_id ?? undefined,
  target: row.target,
  progress: row.progress,
  reward: row.reward,
  completed: !!row.completed_at || row.progress >= row.target,
  expiresAt: new Date(row.expires_at),
  requirement: getChallengeTemplate(row.challenge_id)?.requirement,
});

/**
 * The server's set for today, chosen there if this is the day's first visit.
 * Falls back to reading what is stored, then to nothing.
 */
export const loadDailyChallenges = (
  service: SupabaseArcadeService,
  userId: string,
  accessToken: string
): Promise<Assignment[]> =>
  service
    .fetchDailyChallenges({ accessToken })
    .then(result => result.challenges)
    .catch(error => {
      console.warn('Daily challenges could not be requested:', error);
      return service
        .fetchChallenges(userId, { accessToken })
        .then(rows => rows.filter(row => !isSwappedOut(row)));
    });

/** Show the server's set, or keep today's local stand-in when there is none. */
export const showDailyChallenges = (
  challengeService: ChallengeService,
  rows: Assignment[]
): Challenge[] => {
  if (rows.length > 0) {
    challengeService.setChallenges(rows.map(toChallenge));
  } else {
    challengeService.init();
    challengeService.setChallenges(challengeService.getChallenges());
  }
  return rows.map(toChallenge);
};
