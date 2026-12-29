import type { SupabaseClient, PostgrestError } from '@supabase/supabase-js';
import type { Database, Json } from '@/lib/supabase.types';
import { createSupabaseAccessTokenClient } from '@/lib/supabase';
import { MAX_TRUSTED_TIME_PLAYED_MS } from '@/lib/trustedProgression';

type DbClient = SupabaseClient<Database>;
type LeaderboardPeriod = Database['public']['Enums']['leaderboard_period'];

export class TrustedProgressionRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'TrustedProgressionRequestError';
  }
}

export interface ProfileUpsertInput {
  id: string;
  username?: string | null;
  avatar?: string | null;
}

export interface PlayerStateUpsertInput {
  userId: string;
  level: number;
  experience: number;
  totalPlayTime: number;
  gamesPlayed: number;
  lastActiveAt?: string | null;
  unlockedTiers: number[];
  unlockedGames: string[];
  stats: Json;
  settings?: Json;
  updatedAt?: string;
}

export interface WalletUpsertInput {
  userId: string;
  balance: number;
  lifetimeEarned: number;
  updatedAt?: string;
}

export interface AchievementUpsertInput {
  userId: string;
  achievementId: string;
  progress?: number | null;
  unlockedAt?: string | null;
}

export interface ChallengeUpsertInput {
  userId: string;
  challengeId: string;
  title: string;
  description: string;
  type: Database['public']['Enums']['challenge_type'];
  gameId?: string | null;
  target: number;
  progress: number;
  reward: number;
  completedAt?: string | null;
  expiresAt: string;
  updatedAt?: string;
}

export interface LeaderboardScoreInput {
  gameId: string;
  score: number;
}

export interface LeaderboardQuery {
  gameId: string;
  period?: LeaderboardPeriod;
  limit?: number;
}

export interface TrustedChallengeSyncInput {
  challengeId: string;
  progress: number;
  completed: boolean;
}

export interface TrustedSessionMetrics {
  [metric: string]: number;
}

export interface TrustedGameSessionInput extends LeaderboardScoreInput {
  pickups: number;
  timePlayedMs: number;
  metrics?: TrustedSessionMetrics;
  clientMutationId?: string;
  /** When the run ended, by this browser's clock: tells how long it queued. */
  finishedAt?: number;
}

export interface TrustedWalletMutationResult {
  balance: number;
  rewardAwarded?: number;
  achievementIds?: string[];
  duplicate?: boolean;
  /** The fields below are absent until the database has migration 005. */
  level?: number;
  experience?: number;
  bonusCoins?: number;
  challenges?: Array<{ challengeId: string; progress: number; completed: boolean }>;
  challengeRewards?: Array<{ challengeId: string; title: string; reward: number }>;
  diagnostics?: {
    challengeUpdatesApplied?: number;
    mutationId?: string | null;
  };
}

interface SupabaseRequestOptions {
  accessToken?: string;
}

const throwOnError = (error: PostgrestError | null, context: string) => {
  if (error) {
    const meta = [error.code, error.details, error.hint].filter(Boolean).join(' | ');
    throw new Error(`[Supabase] ${context}: ${error.message}${meta ? ` | ${meta}` : ''}`);
  }
};

// Thin service to keep Supabase calls in one place so we can wire games
// without touching the existing local-only services.
export class SupabaseArcadeService {
  constructor(private readonly client: DbClient) {}

  private getClient(options?: SupabaseRequestOptions) {
    return options?.accessToken ? createSupabaseAccessTokenClient(options.accessToken) : this.client;
  }

  async upsertProfile(input: ProfileUpsertInput, options?: SupabaseRequestOptions) {
    const client = this.getClient(options);
    const { data, error } = await client
      .from('profiles')
      .upsert(
        {
          id: input.id,
          // The database rejects longer values.
          username: (input.username ?? 'Player').slice(0, 64),
          avatar: input.avatar?.slice(0, 512) ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id' }
      )
      .select()
      .single();

    throwOnError(error, 'upsertProfile');
    return data;
  }

  async fetchProfile(userId: string, options?: SupabaseRequestOptions) {
    const client = this.getClient(options);
    const { data, error } = await client
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (error?.code === 'PGRST116') {
      return null;
    }

    throwOnError(error, 'fetchProfile');
    return data;
  }

  /** Read the caller's cloud save for one game (null when none exists). */
  async fetchGameSave(userId: string, gameId: string, options?: SupabaseRequestOptions) {
    const client = this.getClient(options);
    const { data, error } = await client
      .from('game_saves')
      .select('payload, updated_at')
      .eq('user_id', userId)
      .eq('game_id', gameId)
      .maybeSingle();

    throwOnError(error, 'fetchGameSave');
    return data;
  }

  /**
   * Upsert the caller's cloud save through the auth.uid()-gated RPC.
   * Returns the server's updated_at for the sync sidecar.
   */
  async upsertGameSave(
    gameId: string,
    payload: Json,
    options?: SupabaseRequestOptions
  ): Promise<string> {
    const client = this.getClient(options);
    const { data, error } = await client.rpc('upsert_game_save', {
      _game_id: gameId,
      _payload: payload,
    });

    throwOnError(error, 'upsertGameSave');
    if (typeof data !== 'string' || data.length === 0) {
      throw new Error('upsertGameSave did not return a server timestamp.');
    }
    return data;
  }

  async fetchPlayerState(userId: string, options?: SupabaseRequestOptions) {
    const client = this.getClient(options);
    const { data, error } = await client
      .from('player_state')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (error?.code === 'PGRST116') {
      return null;
    }

    throwOnError(error, 'fetchPlayerState');
    return data;
  }

  async upsertPlayerState(input: PlayerStateUpsertInput, options?: SupabaseRequestOptions) {
    const client = this.getClient(options);
    const { data, error } = await client
      .from('player_state')
      .upsert(
        {
          user_id: input.userId,
          level: input.level,
          experience: input.experience,
          total_play_time: input.totalPlayTime,
          games_played: input.gamesPlayed,
          last_active_at: input.lastActiveAt ?? null,
          unlocked_tiers: input.unlockedTiers,
          unlocked_games: input.unlockedGames,
          stats: input.stats ?? {},
          settings: input.settings ?? {},
          updated_at: input.updatedAt ?? new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      )
      .select()
      .single();

    throwOnError(error, 'upsertPlayerState');
    return data;
  }

  async upsertWallet(input: WalletUpsertInput, options?: SupabaseRequestOptions) {
    const client = this.getClient(options);
    const { data, error } = await client
      .from('wallets')
      .upsert(
        {
          user_id: input.userId,
          balance: input.balance,
          lifetime_earned: input.lifetimeEarned,
          updated_at: input.updatedAt ?? new Date().toISOString(),
        },
        { onConflict: 'user_id' }
      )
      .select()
      .single();

    throwOnError(error, 'upsertWallet');
    return data;
  }

  async fetchWallet(userId: string, options?: SupabaseRequestOptions) {
    const client = this.getClient(options);
    const { data, error } = await client
      .from('wallets')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (error?.code === 'PGRST116') {
      return null;
    }

    throwOnError(error, 'fetchWallet');
    return data;
  }

  async upsertAchievement(input: AchievementUpsertInput, options?: SupabaseRequestOptions) {
    const client = this.getClient(options);
    const { data, error } = await client
      .from('achievements')
      .upsert(
        {
          user_id: input.userId,
          achievement_id: input.achievementId,
          progress: input.progress ?? null,
          unlocked_at: input.unlockedAt ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,achievement_id' }
      )
      .select()
      .single();

    throwOnError(error, 'upsertAchievement');
    return data;
  }

  async fetchAchievements(userId: string, options?: SupabaseRequestOptions) {
    const client = this.getClient(options);
    const { data, error } = await client
      .from('achievements')
      .select('*')
      .eq('user_id', userId);

    throwOnError(error, 'fetchAchievements');
    return data ?? [];
  }

  async upsertChallenges(challenges: ChallengeUpsertInput[], options?: SupabaseRequestOptions) {
    const client = this.getClient(options);
    if (challenges.length === 0) return [];
    const payload = challenges.map(challenge => ({
      user_id: challenge.userId,
      challenge_id: challenge.challengeId,
      title: challenge.title,
      description: challenge.description,
      type: challenge.type,
      game_id: challenge.gameId ?? null,
      target: challenge.target,
      progress: challenge.progress,
      reward: challenge.reward,
      completed_at: challenge.completedAt ?? null,
      expires_at: challenge.expiresAt,
      updated_at: challenge.updatedAt ?? new Date().toISOString(),
    }));
    const { data, error } = await client
      .from('challenge_assignments')
      .upsert(payload, { onConflict: 'user_id,challenge_id' })
      .select();

    throwOnError(error, 'upsertChallenges');
    return data ?? [];
  }

  async fetchChallenges(userId: string, options?: SupabaseRequestOptions) {
    const client = this.getClient(options);
    const { data, error } = await client
      .from('challenge_assignments')
      .select('*')
      .eq('user_id', userId)
      .gte('expires_at', new Date().toISOString());

    throwOnError(error, 'fetchChallenges');
    return data ?? [];
  }

  async recordLeaderboardScore(input: LeaderboardScoreInput, options?: SupabaseRequestOptions) {
    const client = this.getClient(options);
    const { error } = await client.rpc('record_leaderboard_score', {
      game_id: input.gameId,
      score: input.score,
    });

    throwOnError(error, 'recordLeaderboardScore');
  }

  async fetchLeaderboard(query: LeaderboardQuery) {
    const period = query.period ?? 'all_time';
    const now = new Date();
    const toDateKey = (value: Date) => value.toISOString().slice(0, 10);
    const getWeekStartUtc = (value: Date) => {
      const utc = new Date(Date.UTC(value.getUTCFullYear(), value.getUTCMonth(), value.getUTCDate()));
      const day = utc.getUTCDay();
      const diff = (day + 6) % 7;
      utc.setUTCDate(utc.getUTCDate() - diff);
      return utc;
    };
    const periodStart =
      period === 'all_time'
        ? '1970-01-01'
        : period === 'daily'
          ? toDateKey(now)
          : period === 'weekly'
            ? toDateKey(getWeekStartUtc(now))
            : toDateKey(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)));
    const { data, error } = await this.client
      .from('leaderboards_view')
      .select('*')
      .eq('game_id', query.gameId)
      .eq('period', period)
      .eq('period_start', periodStart)
      .order('score', { ascending: false })
      .order('created_at', { ascending: true })
      .order('id', { ascending: true })
      .limit(query.limit ?? 25);

    throwOnError(error, 'fetchLeaderboard');
    return data ?? [];
  }

  private async postTrustedProgression<TResponse>(
    payload: Record<string, unknown>,
    options?: SupabaseRequestOptions
  ): Promise<TResponse> {
    if (!options?.accessToken) {
      throw new Error('Trusted progression requests require an access token.');
    }

    const response = await fetch('/api/arcade/progression', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${options.accessToken}`,
      },
      body: JSON.stringify(payload),
    });

    const body = (await response.json().catch(() => null)) as
      | { error?: string }
      | null;
    if (!response.ok) {
      throw new TrustedProgressionRequestError(
        body?.error || `[Trusted progression] request failed with ${response.status}`,
        response.status
      );
    }

    return body as TResponse;
  }

  async bootstrapTrusted(options?: SupabaseRequestOptions) {
    return this.postTrustedProgression<{
      playerState: Database['public']['Tables']['player_state']['Row'];
      wallet: Database['public']['Tables']['wallets']['Row'];
    }>({ action: 'bootstrap' }, options);
  }

  async recordTrustedGameSession(
    input: TrustedGameSessionInput,
    options?: SupabaseRequestOptions
  ) {
    return this.postTrustedProgression<TrustedWalletMutationResult>(
      {
        action: 'record-session',
        gameId: input.gameId,
        score: input.score,
        pickups: input.pickups,
        // Clamp instead of letting the server reject the session outright — an
        // over-cap duration (e.g. a legacy queued entry) still banks its rewards.
        timePlayedMs: Math.min(input.timePlayedMs, MAX_TRUSTED_TIME_PLAYED_MS),
        metrics: input.metrics ?? {},
        clientMutationId: input.clientMutationId,
        // Both times are this browser's, so a wrong clock does not matter.
        queuedMs:
          input.finishedAt === undefined ? undefined : Math.max(0, Date.now() - input.finishedAt),
      },
      options
    );
  }

  /** Today's tasks; the server chooses them on the day's first request. */
  async fetchDailyChallenges(options?: SupabaseRequestOptions) {
    return this.postTrustedProgression<{
      day: string;
      challenges: Database['public']['Tables']['challenge_assignments']['Row'][];
    }>({ action: 'daily-challenges' }, options);
  }

  async claimAchievements(
    achievementIds: string[],
    options?: SupabaseRequestOptions
  ) {
    return this.postTrustedProgression<{
      achievementIds: string[];
      balance: number;
      rewardAwarded: number;
    }>(
      {
        action: 'claim-achievements',
        achievementIds,
      },
      options
    );
  }

  async syncChallengesTrusted(
    challenges: TrustedChallengeSyncInput[],
    options?: SupabaseRequestOptions
  ) {
    return this.postTrustedProgression<{ synced: number }>(
      {
        action: 'sync-challenges',
        challenges,
      },
      options
    );
  }

  async claimChallenge(
    challengeId: string,
    progress: number,
    options?: SupabaseRequestOptions
  ) {
    return this.postTrustedProgression<{
      alreadyClaimed: boolean;
      balance: number;
      rewardAwarded: number;
    }>(
      {
        action: 'claim-challenge',
        challengeId,
        progress,
      },
      options
    );
  }

  async unlockTierTrusted(tier: number, options?: SupabaseRequestOptions) {
    return this.postTrustedProgression<{
      balance: number;
      unlockedGames: string[];
      unlockedTiers: number[];
      achievementIds?: string[];
    }>(
      {
        action: 'unlock-tier',
        tier,
      },
      options
    );
  }

  async unlockGameTrusted(gameId: string, options?: SupabaseRequestOptions) {
    return this.postTrustedProgression<{
      balance: number;
      unlockedGames: string[];
      unlockedTiers: number[];
      achievementIds?: string[];
    }>(
      {
        action: 'unlock-game',
        gameId,
      },
      options
    );
  }
}
