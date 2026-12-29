import { ACHIEVEMENTS } from '@/data/Achievements';
import { ECONOMY } from '@/lib/constants';
import {
  applyChallengeProgress,
  getChallengeTemplate,
  getDailyChallengeExpiresAt,
  type ChallengeMetric,
  type ChallengeTemplate,
} from '@/lib/challenges';
import { getGameDefinition } from '@/games/definitions';
import { isEarningList, type Earning } from '@/lib/earnings';
import { isGameImplemented, PLAYABLE_GAME_CATALOG } from '@/lib/gameCatalog';
import { runCoins, type RunFacts } from '@/lib/payout';
import { findImpossibility, keepReportedMetrics } from '@/lib/sessionRules';
import { isDefaultUnlockedGame } from '@/lib/unlocks';
import { UserService, type UserStats } from '@/services/UserServices';

const MAX_TRUSTED_SCORE = 100000000;
const MAX_TRUSTED_PICKUPS = 1000000;
const MAX_TRUSTED_PROGRESS = 1000000;
export const MAX_TRUSTED_TIME_PLAYED_MS = ECONOMY.MAX_RUN_TIME_MS;
const MAX_TRUSTED_SESSION_METRIC = 100000000;
export const MAX_TRUSTED_REWARD_PER_SESSION = ECONOMY.MAX_COINS_PER_RUN;
export const MAX_TRUSTED_SESSION_METRICS = 128;
const METRIC_KEY = /^[A-Za-z][A-Za-z0-9_]{0,63}$/;
const RESERVED_METRIC_KEYS = new Set(['constructor', 'prototype']);
const CORE_PAYLOAD_FIELDS = new Set(['score', 'pickups', 'coinsEarned', 'timePlayedMs']);

export const isMetricKey = (key: string): boolean =>
  METRIC_KEY.test(key) && !RESERVED_METRIC_KEYS.has(key);

export const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// Payload rejections must be distinguishable from server faults: the API route
// maps this to a 400 so the client sync outbox discards the operation instead
// of retrying it forever.
export class TrustedProgressionValidationError extends Error {}

const DEFAULT_USER_STATS: UserStats = {
  totalDistance: 0,
  maxSpeed: 0,
  maxCombo: 0,
  totalJumps: 0,
  powerupsUsed: 0,
  achievementsUnlocked: 0,
  challengesCompleted: 0,
  gamesPlayed: 0,
  coinsEarned: 0,
};

const SESSION_METRIC_ALIASES: Record<string, string[]> = {
  max_speed: ['max_speed', 'speed'],
  max_combo: ['max_combo', 'combo'],
  puzzle_level: ['puzzle_level', 'level'],
  tetris_count: ['tetris_count', 'tetrisCount'],
  unique_themes: ['unique_themes', 'uniqueThemes'],
  waves_completed: ['waves_completed', 'wave'],
  max_stage: ['max_stage', 'level'],
  enemies_destroyed: ['enemies_destroyed', 'totalKills'],
  powerup_types: ['powerup_types'],
  max_fever: ['max_fever', 'max_fever_level'],
  owl_found: ['owl_found', 'found_owl'],
  totalScore: ['totalScore', 'score'],
  powerups_used: ['powerups_used', 'powerupsUsed'],
  lines_cleared: ['lines_cleared', 'linesCleared'],
};

export interface TrustedSessionMetrics {
  [metric: string]: number;
}

export interface TrustedGameSessionInput {
  gameId: string;
  score: number;
  pickups: number;
  timePlayedMs?: number;
  metrics?: TrustedSessionMetrics;
  clientMutationId?: string;
  /** Browser only: when the run ended, to tell how long it was queued. */
  finishedAt?: number;
  /** Absent from games that pay as they go, and from older pages. */
  earnings?: Earning[];
}

export interface TrustedChallengeSyncInput {
  challengeId: string;
  progress: number;
  completed: boolean;
}

export interface ValidatedChallengeSync {
  challengeId: string;
  title: string;
  description: string;
  type: ChallengeTemplate['type'];
  gameId: string | null;
  target: number;
  progress: number;
  reward: number;
  completed: boolean;
  expiresAt: string;
}

export interface TrustedProgressionSettings {
  processedSessionMutationIds: string[];
  playedGameIds: string[];
  bestScoresByGame: Record<string, number>;
}

export interface TrustedSessionProgressionState {
  gamesPlayed: number;
  totalPlayTime: number;
  stats: UserStats;
  settings: TrustedProgressionSettings;
}

export interface TrustedChallengeProgressUpdate {
  challengeId: string;
  title: string;
  description: string;
  type: ChallengeTemplate['type'];
  gameId: string | null;
  target: number;
  progress: number;
  reward: number;
  completed: boolean;
  expiresAt: string;
}

const normalizeBoundedInteger = (
  value: number,
  fieldName: string,
  maxValue: number
): number => {
  if (!Number.isFinite(value) || value < 0) {
    throw new TrustedProgressionValidationError(`${fieldName} must be a non-negative number.`);
  }

  const normalized = Math.floor(value);
  if (normalized > maxValue) {
    throw new TrustedProgressionValidationError(`${fieldName} exceeds the supported limit.`);
  }

  return normalized;
};

const normalizeBoundedNumber = (
  value: number,
  fieldName: string,
  maxValue: number
): number => {
  if (!Number.isFinite(value) || value < 0) {
    throw new TrustedProgressionValidationError(`${fieldName} must be a non-negative number.`);
  }

  if (value > maxValue) {
    throw new TrustedProgressionValidationError(`${fieldName} exceeds the supported limit.`);
  }

  return value;
};

const getNumericStat = (
  value: unknown,
  fallback: number
): number => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);

const getMetricValue = (
  metrics: TrustedSessionMetrics,
  metric: string
): number => {
  const keys = SESSION_METRIC_ALIASES[metric] ?? [metric];

  for (const key of keys) {
    const value = metrics[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
  }

  if (metric === 'time_bonus') {
    const timeRemaining = metrics.time_remaining;
    return typeof timeRemaining === 'number' && timeRemaining >= 60 ? 1 : 0;
  }

  return 0;
};

/**
 * Every numeric fact a finished run reports, in the shape the server accepts.
 * `tracked` holds stats a game only reports while playing.
 */
export const collectSessionMetrics = (
  gameId: string,
  payload: object,
  tracked: TrustedSessionMetrics = {}
): TrustedSessionMetrics => {
  const metrics = new Map<string, number>();
  const limits = getGameDefinition(gameId)?.scoring?.metrics ?? {};
  const add = (key: string, value: unknown) => {
    if (CORE_PAYLOAD_FIELDS.has(key) || !isMetricKey(key)) return;
    const number = typeof value === 'boolean' ? Number(value) : value;
    if (typeof number !== 'number' || !Number.isFinite(number) || number < 0) return;
    metrics.set(key, Math.min(number, MAX_TRUSTED_SESSION_METRIC));
  };

  Object.entries(payload).forEach(([key, value]) => {
    if (key !== 'powerupTypesUsed') {
      add(key, value);
      return;
    }
    const count = Array.isArray(value) ? value.length : value;
    add(key, count);
    add('powerup_types', count);
  });

  // A tracked value can be a lifetime counter: it never pushes a run past a
  // declared limit, which would reject the whole run.
  Object.entries(tracked).forEach(([key, value]) => {
    const capped = Math.min(value, limits[key] ?? MAX_TRUSTED_SESSION_METRIC);
    add(key, Math.max(capped, metrics.get(key) ?? 0));
  });

  return Object.fromEntries(Array.from(metrics).slice(0, MAX_TRUSTED_SESSION_METRICS));
};

const normalizeTrustedSessionMetrics = (metrics: unknown): TrustedSessionMetrics => {
  if (metrics === undefined || metrics === null) {
    return {};
  }
  if (!isPlainObject(metrics)) {
    throw new TrustedProgressionValidationError('metrics must be an object.');
  }

  const entries = Object.entries(metrics);
  if (entries.length > MAX_TRUSTED_SESSION_METRICS) {
    throw new TrustedProgressionValidationError('Too many session metrics.');
  }

  return Object.fromEntries(
    entries.map(([metric, value]) => {
      if (!isMetricKey(metric)) {
        throw new TrustedProgressionValidationError('A session metric name is not allowed.');
      }
      return [
        metric,
        normalizeBoundedNumber(
          value as number,
          `trusted session metric "${metric}"`,
          MAX_TRUSTED_SESSION_METRIC
        ),
      ];
    })
  );
};

const normalizeBestScoresByGame = (value: unknown): Record<string, number> => {
  if (typeof value !== 'object' || value === null) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>)
      .filter(([, score]) => typeof score === 'number' && Number.isFinite(score))
      .map(([gameId, score]) => [gameId, Math.max(0, Math.floor(score as number))])
  );
};

export const getTrustedProgressionSettings = (
  settings: unknown
): TrustedProgressionSettings => {
  const record =
    typeof settings === 'object' && settings !== null
      ? (settings as Record<string, unknown>)
      : {};

  return {
    processedSessionMutationIds: Array.isArray(record.processedSessionMutationIds)
      ? record.processedSessionMutationIds.filter(
          (entry): entry is string => typeof entry === 'string'
        )
      : [],
    playedGameIds: Array.isArray(record.playedGameIds)
      ? Array.from(
          new Set(
            record.playedGameIds.filter(
              (entry): entry is string => typeof entry === 'string'
            )
          )
        )
      : [],
    bestScoresByGame: normalizeBestScoresByGame(record.bestScoresByGame),
  };
};

export const getProcessedSessionMutationIds = (settings: unknown): string[] =>
  getTrustedProgressionSettings(settings).processedSessionMutationIds;

export const appendProcessedSessionMutationId = (
  settings: unknown,
  mutationId: string
): TrustedProgressionSettings => {
  const nextSettings = getTrustedProgressionSettings(settings);
  nextSettings.processedSessionMutationIds = Array.from(
    new Set([...nextSettings.processedSessionMutationIds, mutationId])
  ).slice(-100);
  return nextSettings;
};

export const getTrustedUserStats = (stats: unknown): UserStats => {
  const record =
    typeof stats === 'object' && stats !== null
      ? (stats as Record<string, unknown>)
      : {};

  return {
    totalDistance: getNumericStat(record.totalDistance, DEFAULT_USER_STATS.totalDistance),
    maxSpeed: getNumericStat(record.maxSpeed, DEFAULT_USER_STATS.maxSpeed),
    maxCombo: getNumericStat(record.maxCombo, DEFAULT_USER_STATS.maxCombo),
    totalJumps: getNumericStat(record.totalJumps, DEFAULT_USER_STATS.totalJumps),
    powerupsUsed: getNumericStat(record.powerupsUsed, DEFAULT_USER_STATS.powerupsUsed),
    achievementsUnlocked: getNumericStat(
      record.achievementsUnlocked,
      DEFAULT_USER_STATS.achievementsUnlocked
    ),
    challengesCompleted: getNumericStat(
      record.challengesCompleted,
      DEFAULT_USER_STATS.challengesCompleted
    ),
    gamesPlayed: getNumericStat(record.gamesPlayed, DEFAULT_USER_STATS.gamesPlayed),
    coinsEarned: getNumericStat(record.coinsEarned, DEFAULT_USER_STATS.coinsEarned),
  };
};

/** Rejects runs outside the limits the game itself declares. */
const assertBelievableRun = (input: TrustedGameSessionInput): void => {
  const limits = getGameDefinition(input.gameId)?.scoring;
  if (!limits) return;
  const seconds = Math.max(0, input.timePlayedMs ?? 0) / 1000;
  const reject = (what: string) => {
    throw new TrustedProgressionValidationError(
      `${what} is outside the limits for ${input.gameId}.`
    );
  };
  if (
    input.score > limits.maxScore ||
    input.score > (limits.scoreGrace ?? 0) + limits.maxScorePerSecond * seconds
  ) {
    reject('score');
  }
  if (input.pickups > limits.maxPickups) reject('pickups');
  for (const [metric, max] of Object.entries(limits.metrics ?? {})) {
    if ((input.metrics?.[metric] ?? 0) > max) reject(`metric "${metric}"`);
  }
  const impossible = findImpossibility(
    input.gameId,
    input.pickups,
    input.timePlayedMs ?? 0,
    input.metrics ?? {}
  );
  if (impossible) reject(impossible);
};

export const validateTrustedGameSession = (
  input: TrustedGameSessionInput
): TrustedGameSessionInput => {
  if (typeof input.gameId !== 'string' || !isGameImplemented(input.gameId)) {
    throw new TrustedProgressionValidationError('Game is not registered for trusted progression writes.');
  }
  if (input.clientMutationId !== undefined && typeof input.clientMutationId !== 'string') {
    throw new TrustedProgressionValidationError('clientMutationId must be a string.');
  }

  const session: TrustedGameSessionInput = {
    gameId: input.gameId,
    score: normalizeBoundedInteger(input.score, 'score', MAX_TRUSTED_SCORE),
    pickups: normalizeBoundedInteger(input.pickups, 'pickups', MAX_TRUSTED_PICKUPS),
    // A long sitting is counted up to the cap rather than thrown away whole.
    // The score-per-second check below runs on the capped time.
    timePlayedMs: Math.min(
      normalizeBoundedInteger(input.timePlayedMs ?? 0, 'timePlayedMs', Number.MAX_SAFE_INTEGER),
      MAX_TRUSTED_TIME_PLAYED_MS
    ),
    // Only what this game reports counts. Anything else is dropped rather than
    // refused, so a run from a newer or older page is never lost over a key.
    metrics: keepReportedMetrics(input.gameId, normalizeTrustedSessionMetrics(input.metrics)),
    clientMutationId: input.clientMutationId?.trim() || undefined,
  };

  assertBelievableRun(session);

  if (input.earnings !== undefined) {
    if (!isEarningList(input.earnings)) {
      throw new TrustedProgressionValidationError('earnings must be a list of earnings.');
    }
    session.earnings = input.earnings;
  }
  return session;
};

export const calculateTrustedGameReward = (
  params: RunFacts & { level: number; dailyChallengeMultiplierActive: boolean }
): number =>
  runCoins(
    params,
    UserService.getPerkModifiersForLevel(params.level),
    params.dailyChallengeMultiplierActive ? ECONOMY.DAILY_CHALLENGE_MULTIPLIER : 1
  );

export const getAchievementDefinition = (achievementId: string) =>
  ACHIEVEMENTS.find(achievement => achievement.id === achievementId) ?? null;

export const validateAchievementIds = (achievementIds: string[]): string[] => {
  const uniqueIds = Array.from(new Set(achievementIds));

  uniqueIds.forEach(achievementId => {
    if (!getAchievementDefinition(achievementId)) {
      throw new TrustedProgressionValidationError(
        `Unknown achievement id: ${String(achievementId).slice(0, 64)}`
      );
    }
  });

  return uniqueIds;
};

export const validateTrustedChallengeSync = (
  challenges: TrustedChallengeSyncInput[]
): ValidatedChallengeSync[] => {
  return challenges.map(challenge => {
    const template = getChallengeTemplate(challenge.challengeId);
    if (!template) {
      throw new TrustedProgressionValidationError(
        `Unknown challenge id: ${String(challenge.challengeId).slice(0, 64)}`
      );
    }

    const expiresAt = getDailyChallengeExpiresAt(challenge.challengeId);
    if (!expiresAt) {
      throw new TrustedProgressionValidationError(
        `Challenge id is missing a valid expiry: ${challenge.challengeId.slice(0, 64)}`
      );
    }

    const progress = normalizeBoundedInteger(
      challenge.progress,
      'challenge progress',
      Math.max(template.target, MAX_TRUSTED_PROGRESS)
    );

    return {
      challengeId: challenge.challengeId,
      title: template.title,
      description: template.description,
      type: template.type,
      gameId: template.gameId ?? null,
      target: template.target,
      progress: Math.min(template.target, progress),
      reward: template.reward,
      completed: challenge.completed,
      expiresAt,
    };
  });
};

export const buildTrustedSessionProgressionState = (params: {
  currentStats: unknown;
  currentSettings: unknown;
  currentGamesPlayed: number;
  currentTotalPlayTime: number;
  session: TrustedGameSessionInput;
  rewardAwarded: number;
}): TrustedSessionProgressionState => {
  const stats = getTrustedUserStats(params.currentStats);
  const settings = getTrustedProgressionSettings(params.currentSettings);
  const metrics = params.session.metrics ?? {};

  const nextStats: UserStats = {
    ...stats,
    totalDistance: Math.max(stats.totalDistance, getMetricValue(metrics, 'distance')),
    maxSpeed: Math.max(stats.maxSpeed, getMetricValue(metrics, 'max_speed')),
    maxCombo: Math.max(stats.maxCombo, getMetricValue(metrics, 'max_combo')),
    totalJumps: stats.totalJumps + Math.floor(getMetricValue(metrics, 'jumps')),
    powerupsUsed:
      stats.powerupsUsed + Math.floor(getMetricValue(metrics, 'powerups_used')),
    achievementsUnlocked: stats.achievementsUnlocked,
    challengesCompleted: stats.challengesCompleted,
    gamesPlayed: Math.max(0, Math.floor(params.currentGamesPlayed)) + 1,
    coinsEarned: stats.coinsEarned + params.rewardAwarded,
  };

  const nextSettings: TrustedProgressionSettings = {
    ...settings,
    playedGameIds: Array.from(
      new Set([...settings.playedGameIds, params.session.gameId])
    ),
    bestScoresByGame: {
      ...settings.bestScoresByGame,
      [params.session.gameId]: Math.max(
        settings.bestScoresByGame[params.session.gameId] ?? 0,
        params.session.score
      ),
    },
  };

  return {
    gamesPlayed: nextStats.gamesPlayed,
    totalPlayTime:
      Math.max(0, Math.floor(params.currentTotalPlayTime)) +
      Math.floor((params.session.timePlayedMs ?? 0) / 1000),
    stats: nextStats,
    settings: nextSettings,
  };
};

const getHighScoresAcrossGamesCount = (
  bestScoresByGame: Record<string, number>
): number =>
  Object.values(bestScoresByGame).filter(score => score >= 1000).length;

/** Requirements measured over the account, not over one run. */
export type AccountTotal =
  | 'games_played'
  | 'total_playtime'
  | 'total_coins_earned'
  | 'total_coins'
  | 'total_jumps'
  | 'powerups_total'
  | 'unique_games_played'
  | 'high_scores_across_games'
  | 'consecutive_days'
  | 'games_unlocked'
  | 'all_games_unlocked';

export type AccountTotals = Partial<Record<AccountTotal, number>>;

const ACCOUNT_TOTALS: ReadonlySet<string> = new Set<AccountTotal>([
  'games_played',
  'total_playtime',
  'total_coins_earned',
  'total_coins',
  'total_jumps',
  'powerups_total',
  'unique_games_played',
  'high_scores_across_games',
  'consecutive_days',
  'games_unlocked',
  'all_games_unlocked',
]);

export const getUnlockTotals = (unlockedGames: string[]): AccountTotals => {
  const playable = new Set(unlockedGames.filter(isGameImplemented));
  unlockedGames.filter(isDefaultUnlockedGame).forEach(id => playable.add(id));
  return {
    games_unlocked: Array.from(playable).filter(id => !isDefaultUnlockedGame(id)).length,
    all_games_unlocked: playable.size >= PLAYABLE_GAME_CATALOG.length ? 1 : 0,
  };
};

/**
 * The achievements this run reaches. A total the caller does not know counts
 * as zero, so the browser can use the same rules with fewer totals.
 */
export const findReachedAchievements = (params: {
  gameId: string;
  score: number;
  metrics: TrustedSessionMetrics;
  totals: AccountTotals;
}) =>
  ACHIEVEMENTS.filter(achievement => {
    if (achievement.gameId && achievement.gameId !== params.gameId) return false;
    const { type, value: required } = achievement.requirement;
    const value = ACCOUNT_TOTALS.has(type)
      ? (params.totals[type as AccountTotal] ?? 0)
      : type === 'score'
        ? params.score
        : getMetricValue(params.metrics, type);
    return value >= required;
  });

export const getTrustedSessionAchievementIds = (params: {
  session: TrustedGameSessionInput;
  totalPlayTime: number;
  stats: UserStats;
  settings: TrustedProgressionSettings;
  existingAchievementIds: string[];
  totals?: AccountTotals;
}): string[] => {
  const existingIds = new Set(params.existingAchievementIds);
  const { stats, settings } = params;

  return findReachedAchievements({
    gameId: params.session.gameId,
    score: params.session.score,
    metrics: params.session.metrics ?? {},
    totals: {
      games_played: stats.gamesPlayed,
      total_playtime: params.totalPlayTime,
      total_coins_earned: stats.coinsEarned,
      total_jumps: stats.totalJumps,
      powerups_total: stats.powerupsUsed,
      unique_games_played: settings.playedGameIds.length,
      high_scores_across_games: getHighScoresAcrossGamesCount(settings.bestScoresByGame),
      ...params.totals,
    },
  })
    .filter(achievement => !existingIds.has(achievement.id))
    .map(achievement => achievement.id);
};

export interface PlayDays {
  /** UTC date, YYYY-MM-DD. */
  lastPlayDay: string;
  streak: number;
  bestStreak: number;
  totalDays: number;
}

/** Count today's run toward the player's UTC play days. */
export const advancePlayDays = (stored: unknown, now: Date): PlayDays => {
  const record = isPlainObject(stored) ? stored : {};
  const count = (value: unknown) =>
    typeof value === 'number' && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
  const day = (date: Date) => date.toISOString().slice(0, 10);

  const today = day(now);
  const yesterday = day(new Date(now.getTime() - 24 * 60 * 60 * 1000));
  const last = typeof record.lastPlayDay === 'string' ? record.lastPlayDay : '';
  const seenToday = last === today;
  const streak = seenToday
    ? Math.max(1, count(record.streak))
    : last === yesterday
      ? count(record.streak) + 1
      : 1;

  return {
    lastPlayDay: today,
    streak,
    bestStreak: Math.max(streak, count(record.bestStreak)),
    totalDays: Math.max(1, count(record.totalDays) + (seenToday ? 0 : 1)),
  };
};

export const getTrustedChallengeMetricValue = (params: {
  metric: ChallengeMetric;
  session: TrustedGameSessionInput;
  rewardAwarded: number;
}): number => {
  switch (params.metric) {
    case 'games_played':
      return 1;
    case 'time_played':
      return Math.floor((params.session.timePlayedMs ?? 0) / 1000);
    case 'coins_earned':
      return params.rewardAwarded;
    case 'score':
      return params.session.score;
    case 'coins_collected':
      return getMetricValue(params.session.metrics ?? {}, 'coins_collected') || params.session.pickups;
    default:
      return getMetricValue(params.session.metrics ?? {}, params.metric);
  }
};

export const buildTrustedChallengeProgressUpdate = (params: {
  challengeId: string;
  currentProgress: number;
  session: TrustedGameSessionInput;
  rewardAwarded: number;
}): TrustedChallengeProgressUpdate | null => {
  const template = getChallengeTemplate(params.challengeId);
  if (!template) {
    return null;
  }

  const expiresAt = getDailyChallengeExpiresAt(params.challengeId);
  if (!expiresAt) {
    return null;
  }

  // A challenge tied to one game only moves on that game's runs. It stays in the
  // result either way, so any run pays one that is already complete.
  const progress =
    template.gameId && template.gameId !== params.session.gameId
      ? Math.min(template.target, Math.max(0, Math.floor(params.currentProgress)))
      : applyChallengeProgress(
          params.currentProgress,
          template.target,
          template.requirement,
          getTrustedChallengeMetricValue({
            metric: template.requirement.metric,
            session: params.session,
            rewardAwarded: params.rewardAwarded,
          })
        );

  return {
    challengeId: params.challengeId,
    title: template.title,
    description: template.description,
    type: template.type,
    gameId: template.gameId ?? null,
    target: template.target,
    progress,
    reward: template.reward,
    completed: progress >= template.target,
    expiresAt,
  };
};
