import type { SupabaseClient, PostgrestError } from '@supabase/supabase-js';
import type { Earning } from '@/lib/earnings';
import type { Database, Json } from '@/lib/supabase.types';
import { createSupabaseAccessTokenClient } from '@/lib/supabase';
import { MAX_TRUSTED_TIME_PLAYED_MS } from '@/lib/trustedProgression';

type DbClient = SupabaseClient<Database>;
type LeaderboardPeriod = Database['public']['Enums']['leaderboard_period'];
export type LeaderboardViewRow = Database['public']['Views']['leaderboards_view']['Row'];

export class TrustedProgressionRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** 'price_changed': `cost` is what it costs now. */
    readonly code?: string,
    readonly cost?: number
  ) {
    super(message);
    this.name = 'TrustedProgressionRequestError';
  }
}

export interface ProfileCreateInput {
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
  /** What the score was made of, if it waited in a save. */
  earnings?: Earning[];
}

/** One stored cloud save. The last two are absent before migration 006. */
export interface CloudSave {
  payload: Json;
  updated_at: string;
  revision?: number;
  write_id?: string | null;
}

export type SaveGameResult =
  | { status: 'saved'; revision: number; updatedAt: string }
  /** Nothing was written: the stored save is not the one this was based on. */
  | { status: 'conflict'; server: CloudSave };

/** Coins paid late for old achievements. They are in the balance already. */
export interface BackPay {
  coins: number;
  achievements: number;
  /** The newest payment in it: say this one was seen and it is not told again. */
  upTo: number;
}

export interface TrustedWalletMutationResult {
  balance: number;
  /** Old achievements were paid along with this run. */
  backPay?: BackPay | null;
  rewardAwarded?: number;
  achievementIds?: string[];
  duplicate?: boolean;
  /** The fields below are absent until the database has migration 005. */
  level?: number;
  experience?: number;
  bonusCoins?: number;
  /** The database cannot pay some of this run yet; the server kept a record. */
  rewardsHeld?: boolean;
  /** Played on an earlier day: paid, but counted toward no daily challenge. */
  challengesClosed?: boolean;
  /** Part of the score was paid before, from another copy of the save. */
  alreadyPaid?: boolean;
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

interface UnlockRequestOptions extends SupabaseRequestOptions {
  /** The price the player agreed to. The server refuses a different one. */
  expectedCost?: number;
}

/** A reply slower than this counts as none; the request is safe to repeat. */
const REQUEST_TIMEOUT_MS = 20_000;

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

  /**
   * Make the caller's profile if there is none, and answer with what is stored:
   * the server may have made it already, and the database keeps a name it
   * refuses as "Player".
   */
  async createProfile(input: ProfileCreateInput, options?: SupabaseRequestOptions) {
    const name = typeof input.username === 'string' ? input.username.trim() : '';
    const { error } = await this.getClient(options)
      .from('profiles')
      .upsert(
        {
          id: input.id,
          // By character, so an emoji is never cut in half.
          username: Array.from(name).slice(0, 32).join('') || 'Player',
          avatar: input.avatar?.slice(0, 512) ?? null,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'id', ignoreDuplicates: true }
      );
    throwOnError(error, 'createProfile');

    const profile = await this.fetchProfile(input.id, options);
    if (!profile) throw new Error('[Supabase] createProfile: no profile was stored.');
    return profile;
  }

  /** Change only the avatar. A name sent along could undo a change made elsewhere. */
  async updateAvatar(userId: string, avatar: string, options?: SupabaseRequestOptions) {
    const { error } = await this.getClient(options)
      .from('profiles')
      .update({ avatar: avatar.slice(0, 512), updated_at: new Date().toISOString() })
      .eq('id', userId);
    throwOnError(error, 'updateAvatar');
  }

  /** The name now stored, or null when the database refuses this one. */
  async renameProfile(
    userId: string,
    username: string,
    options?: SupabaseRequestOptions
  ): Promise<string | null> {
    const { data, error } = await this.getClient(options)
      .from('profiles')
      .update({ username: username.trim(), updated_at: new Date().toISOString() })
      .eq('id', userId)
      .select()
      .single();
    if (error?.message.includes('username_refused')) return null;
    throwOnError(error, 'renameProfile');
    if (!data) throw new Error('[Supabase] renameProfile: there is no such profile.');
    return data.username;
  }

  /**
   * Whether a new account may have this name. True when that cannot be asked:
   * the database checks again, and no name may stop a sign-up.
   */
  async usernameAllowed(username: string): Promise<boolean> {
    try {
      const { data, error } = await this.client.rpc('username_allowed', { _name: username });
      return Boolean(error) || data !== false;
    } catch {
      return true;
    }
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
  async fetchGameSave(
    userId: string,
    gameId: string,
    options?: SupabaseRequestOptions
  ): Promise<CloudSave | null> {
    const client = this.getClient(options);
    const read = (columns: string) =>
      client
        .from('game_saves')
        .select(columns)
        .eq('user_id', userId)
        .eq('game_id', gameId)
        .maybeSingle();

    let { data, error } = await read('payload, updated_at, revision, write_id');
    // 42703: no such column. 006 has not been applied.
    if (error?.code === '42703') ({ data, error } = await read('payload, updated_at'));

    throwOnError(error, 'fetchGameSave');
    return data as unknown as CloudSave | null;
  }

  /**
   * Save, but only over the revision this copy was based on (0: none stored).
   * Null when the database has no such function yet; use upsertGameSave then.
   */
  async saveGame(
    gameId: string,
    payload: Json,
    write: { baseRevision: number; writeId: string; keepReplaced?: boolean },
    options?: SupabaseRequestOptions
  ): Promise<SaveGameResult | null> {
    const { data, error } = await this.getClient(options).rpc('save_game', {
      _game_id: gameId,
      _payload: payload,
      _base_revision: write.baseRevision,
      _write_id: write.writeId,
      _keep_replaced: write.keepReplaced ?? false,
    });
    if (error?.code === 'PGRST202' || error?.code === '42883') return null;
    throwOnError(error, 'saveGame');

    const answer = data as {
      status?: string;
      revision: number;
      updatedAt: string;
      writeId?: string | null;
      payload?: Json;
    } | null;
    if (answer?.status === 'saved') {
      return { status: 'saved', revision: answer.revision, updatedAt: answer.updatedAt };
    }
    if (answer?.status === 'conflict' && answer.payload !== undefined) {
      return {
        status: 'conflict',
        server: {
          payload: answer.payload,
          updated_at: answer.updatedAt,
          revision: answer.revision,
          write_id: answer.writeId ?? null,
        },
      };
    }
    throw new Error('saveGame returned no result.');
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

  /** The player's own bests, and whether public leaderboards are on. */
  async fetchOwnScores(options: SupabaseRequestOptions) {
    return this.getScores<{ publicBoards: boolean; bests: Record<string, number> }>('', options);
  }

  /** One public board. The server refuses while they are switched off. */
  async fetchLeaderboard(query: LeaderboardQuery, options: SupabaseRequestOptions) {
    const params = new URLSearchParams({ game: query.gameId, period: query.period ?? 'all_time' });
    const { rows } = await this.getScores<{ rows: LeaderboardViewRow[] }>(`?${params}`, options);
    return rows;
  }

  private async getScores<TResponse>(
    search: string,
    options: SupabaseRequestOptions
  ): Promise<TResponse> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const response = await fetch(`/api/arcade/scores${search}`, {
        headers: { authorization: `Bearer ${options.accessToken}` },
        signal: controller.signal,
      });
      if (!response.ok) throw new Error('Scores could not be loaded.');
      return (await response.json()) as TResponse;
    } finally {
      clearTimeout(timeout);
    }
  }

  private async postTrustedProgression<TResponse>(
    payload: Record<string, unknown>,
    options?: SupabaseRequestOptions
  ): Promise<TResponse> {
    if (!options?.accessToken) {
      throw new Error('Trusted progression requests require an access token.');
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    let response: Response;
    let body: { error?: string; code?: string; cost?: number } | null;
    try {
      response = await fetch('/api/arcade/progression', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${options.accessToken}`,
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });
      body = await response.json().catch(() => null);
    } finally {
      clearTimeout(timeout);
    }
    if (response.status === 401) {
      // A session ended from another device still looks good here until its
      // token runs out. Asking who this is makes supabase-js drop it, and the
      // player is asked to sign in while the run is still waiting.
      void this.client.auth?.getUser().catch(() => {});
    }
    if (!response.ok) {
      throw new TrustedProgressionRequestError(
        body?.error || `[Trusted progression] request failed with ${response.status}`,
        response.status,
        body?.code,
        body?.cost
      );
    }
    // An empty answer is not a confirmation: the caller must ask again.
    if (!body) throw new Error('[Trusted progression] the answer was unreadable.');

    return body as TResponse;
  }

  async bootstrapTrusted(options?: SupabaseRequestOptions) {
    return this.postTrustedProgression<{
      playerState: Database['public']['Tables']['player_state']['Row'];
      wallet: Database['public']['Tables']['wallets']['Row'];
    }>({ action: 'bootstrap' }, options);
  }

  /** Pay what old achievements are owed; what the player has not seen yet. */
  async fetchBackPay(options?: SupabaseRequestOptions) {
    return this.postTrustedProgression<{ balance: number; backPay: BackPay | null }>(
      { action: 'back-pay' },
      options
    );
  }

  async markBackPaySeen(upTo: number, options?: SupabaseRequestOptions): Promise<void> {
    await this.postTrustedProgression({ action: 'back-pay-seen', upTo }, options);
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
        earnings: input.earnings,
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

  async chooseFirstGameTrusted(gameId: string, options?: SupabaseRequestOptions) {
    return this.postTrustedProgression<{
      starter: string;
      unlockedGames: string[];
      unlockedTiers: number[];
      balance: number;
    }>({ action: 'choose-first-game', gameId }, options);
  }

  async unlockTierTrusted(tier: number, options?: UnlockRequestOptions) {
    return this.postTrustedProgression<{
      balance: number;
      unlockedGames: string[];
      unlockedTiers: number[];
      achievementIds?: string[];
    }>(
      {
        action: 'unlock-tier',
        tier,
        expectedCost: options?.expectedCost,
      },
      options
    );
  }

  async unlockGameTrusted(gameId: string, options?: UnlockRequestOptions) {
    return this.postTrustedProgression<{
      balance: number;
      unlockedGames: string[];
      unlockedTiers: number[];
      achievementIds?: string[];
    }>(
      {
        action: 'unlock-game',
        gameId,
        expectedCost: options?.expectedCost,
      },
      options
    );
  }
}
