// What the server would make of a finished run, using its own pure rules.

import {
  calculateTrustedGameReward,
  getTrustedProgressionSettings,
  getTrustedSessionAchievementIds,
  getTrustedUserStats,
  validateTrustedGameSession,
} from '@/lib/trustedProgression';
import type { GameScore } from '@/lib/types';
import { ACHIEVEMENTS } from '@/data/Achievements';

export interface RunReview {
  score: number;
  pickups: number;
  timePlayedMs: number;
  /** What the player was shown. */
  coins: number;
  /** What the server would pay: a new account, no daily bonus. */
  serverCoins: number | null;
  metrics: Record<string, number>;
  /** Why the server would refuse the session, or null. */
  rejection: string | null;
  /** This game's achievements the run earns on its own. */
  unlocked: string[];
  /** Metrics this game's achievements need that the run never sent. */
  unsentMetrics: string[];
}

const CORE = new Set(['score', 'pickups', 'coinsEarned', 'timePlayedMs']);

export function reviewRun(gameId: string, result: GameScore): RunReview {
  // Mirrors getTrustedSessionMetrics in ArcadeHub.
  const metrics: Record<string, number> = {};
  const extras = result as unknown as Record<string, unknown>;
  for (const [key, value] of Object.entries(extras)) {
    if (CORE.has(key)) continue;
    if (typeof value === 'number' && Number.isFinite(value) && value >= 0) {
      metrics[key] = value;
    }
  }
  if (Array.isArray(extras.powerupTypesUsed)) {
    metrics.powerup_types = extras.powerupTypesUsed.length;
  }

  const session = {
    gameId,
    score: result.score,
    pickups: result.pickups,
    timePlayedMs: result.timePlayedMs,
    metrics,
  };

  let rejection: string | null = null;
  let serverCoins: number | null = null;
  try {
    const trusted = validateTrustedGameSession(session);
    serverCoins = calculateTrustedGameReward({
      level: 1,
      gameId,
      score: trusted.score,
      pickups: trusted.pickups,
      timePlayedMs: trusted.timePlayedMs ?? 0,
      dailyChallengeMultiplierActive: false,
    });
  } catch (error) {
    rejection = error instanceof Error ? error.message : String(error);
  }

  const own = ACHIEVEMENTS.filter(a => a.gameId === gameId);
  const ownIds = new Set(own.map(a => a.id));
  const unlocked = getTrustedSessionAchievementIds({
    session,
    totalPlayTime: result.timePlayedMs,
    stats: getTrustedUserStats({}),
    settings: getTrustedProgressionSettings({}),
    existingAchievementIds: [],
  }).filter(id => ownIds.has(id));

  const unsentMetrics = Array.from(
    new Set(own.map(a => a.requirement.type))
  ).filter(type => type !== 'score' && !(type in metrics));

  return {
    score: result.score,
    pickups: result.pickups,
    timePlayedMs: result.timePlayedMs,
    coins: result.coinsEarned,
    serverCoins,
    metrics,
    rejection,
    unlocked,
    unsentMetrics,
  };
}
