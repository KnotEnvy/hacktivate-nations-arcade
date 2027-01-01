import { NextResponse } from 'next/server';
import { AVAILABLE_GAMES } from '@/data/Games';
import { ACHIEVEMENTS } from '@/data/Achievements';
import { createSupabaseServerClient } from '@/lib/supabase';
import type { Json } from '@/lib/supabase.types';
import { payEarnings, toRanges, type PaidEarning } from '@/lib/earnings';
import { getChallengeTemplate, getDayKey } from '@/lib/challenges';
import {
  hasImplementedGamesInTier,
  isGameImplemented,
  sanitizeUnlockedGameIds,
} from '@/lib/gameCatalog';
import {
  getAchievementDefinition,
  getUnlockTotals,
  isPlainObject,
  TrustedProgressionValidationError,
  type TrustedGameSessionInput,
  type ValidatedChallengeSync,
} from '@/lib/trustedProgression';
import {
  getNextGameUnlockCost,
  getPaidUnlockedCountInTier,
  getTierUnlockCost,
  isStarterChoice,
  ownedGameIds,
  starterGameOf,
} from '@/lib/unlocks';
import { markBackPaySeen, payOwedAchievements, unseenBackPay, type BackPay } from './backPay';
import { ensureDailyChallenges } from './dailySet';
import {
  isMissingFunction,
  isMissingTable,
  reportMissingMigration,
  type DbError,
} from './database';
import {
  addHeldRewards,
  heldAchievementIds,
  isEmpty,
  readHeldRewards,
  releaseHeldRewards,
} from './heldRewards';
import { parseProgressionRequest, type Arrival } from './request';
import { challengePayout, planSessionCommit, type AccountSnapshot } from './sessionPlan';

export const dynamic = 'force-dynamic';

const MAX_BODY_BYTES = 32 * 1024;
const COMMIT_ATTEMPTS = 4;

type Client = ReturnType<typeof createSupabaseServerClient>;
type User = {
  id: string;
  email?: string;
  user_metadata?: { preferred_username?: string; username?: string; avatar?: string };
};

const jsonError = (message: string, status: number) =>
  NextResponse.json({ error: message }, { status });

/** The unlock costs something else now: the player has to agree to that. */
const priceChanged = (cost: number) =>
  NextResponse.json(
    { error: 'The price has changed.', code: 'price_changed', cost },
    { status: 409 }
  );

/** A database step failed. The detail is logged, never sent to the browser. */
const fail = (step: string, error: DbError): never => {
  throw new Error(`${step}: ${error.code ?? ''} ${error.message}`);
};

const firstRow = <TRow>(data: TRow | TRow[] | null): TRow | null =>
  Array.isArray(data) ? (data[0] ?? null) : data;

/** The database has the last word: it turns an offensive name into "Player". */
const getDisplayName = ({ id, user_metadata: given }: User) => {
  const name = [given?.preferred_username, given?.username]
    .map(value => (typeof value === 'string' ? value.trim() : ''))
    .find(Boolean);
  // By character: half an emoji cannot be stored.
  return name ? Array.from(name).slice(0, 32).join('') : `Player-${id.slice(0, 6)}`;
};

const parseBearerToken = (request: Request): string | null => {
  const header = request.headers.get('authorization');
  if (!header) {
    return null;
  }

  const [scheme, token] = header.split(' ');
  if (scheme?.toLowerCase() !== 'bearer' || !token) {
    return null;
  }

  return token;
};

// The ensure*Row helpers only ever create a missing row. They must never write
// over one: a failed or raced read would otherwise reset a wallet to zero.
const readOrCreate = async <TResult extends { data: unknown; error: DbError | null }>(
  label: string,
  read: () => PromiseLike<TResult>,
  create: () => PromiseLike<{ error: DbError | null }>
): Promise<NonNullable<TResult['data']>> => {
  const first = await read();
  if (first.error) fail(`read ${label}`, first.error);
  if (first.data) return first.data as NonNullable<TResult['data']>;

  const created = await create();
  if (created.error) fail(`create ${label}`, created.error);

  const second = await read();
  if (second.error) fail(`read ${label}`, second.error);
  if (!second.data) throw new Error(`${label} row is missing after create`);
  return second.data as NonNullable<TResult['data']>;
};

const ensureWalletRow = (client: Client, userId: string) =>
  readOrCreate(
    'wallet',
    () => client.from('wallets').select('*').eq('user_id', userId).maybeSingle(),
    () =>
      client.from('wallets').upsert(
        { user_id: userId, balance: 0, lifetime_earned: 0 },
        { onConflict: 'user_id', ignoreDuplicates: true }
      )
  );

const ensurePlayerStateRow = (client: Client, userId: string) =>
  readOrCreate(
    'player state',
    () => client.from('player_state').select('*').eq('user_id', userId).maybeSingle(),
    () =>
      client.from('player_state').upsert(
        {
          user_id: userId,
          level: 1,
          experience: 0,
          total_play_time: 0,
          games_played: 0,
          unlocked_tiers: [0],
          // A new account owns nothing until it picks its free game.
          unlocked_games: [],
          stats: {},
          settings: {},
        },
        { onConflict: 'user_id', ignoreDuplicates: true }
      )
  );

const ensureUserRows = async (client: Client, user: User) => {
  await readOrCreate(
    'profile',
    () => client.from('profiles').select('*').eq('id', user.id).maybeSingle(),
    () =>
      client.from('profiles').upsert(
        {
          id: user.id,
          username: getDisplayName(user),
          avatar: user.user_metadata?.avatar?.slice(0, 512) ?? null,
        },
        { onConflict: 'id', ignoreDuplicates: true }
      )
  );
  const [playerState, wallet] = await Promise.all([
    ensurePlayerStateRow(client, user.id),
    ensureWalletRow(client, user.id),
  ]);

  return { playerState, wallet };
};

type Rows = Awaited<ReturnType<typeof ensureUserRows>>;

/** The account's free game and everything it may play. */
const ownership = ({ playerState, wallet }: Rows) => {
  const starter = starterGameOf(playerState, wallet);
  return { starter, owned: ownedGameIds(starter, playerState.unlocked_games) };
};

/** The commit function answers with JSON. */
const readCommitResult = (data: unknown) => {
  if (!isPlainObject(data) || typeof data.status !== 'string') {
    throw new Error('Session commit returned no result.');
  }
  return data as {
    status: 'committed' | 'duplicate' | 'conflict' | 'rate_limited';
    balance: number;
    level: number;
    experience: number;
    achievementIds?: string[];
    challengeRewards?: Array<{ challengeId: string; reward: number }>;
    bonusCoins?: number;
  };
};

/** `since` reaches back to a late run's day, whose tasks set its coin bonus. */
const loadSnapshot = async (client: Client, userId: string, rows: Rows, since: Date) => {
  const [challenges, achievements] = await Promise.all([
    client
      .from('challenge_assignments')
      .select('*')
      .eq('user_id', userId)
      .gte('expires_at', since.toISOString()),
    client.from('achievements').select('achievement_id').eq('user_id', userId),
  ]);
  if (challenges.error) fail('load challenges', challenges.error);
  if (achievements.error) fail('load achievements', achievements.error);

  const { playerState, wallet } = rows;
  return {
    level: playerState.level,
    experience: playerState.experience,
    gamesPlayed: playerState.games_played,
    totalPlayTime: playerState.total_play_time,
    stats: playerState.stats,
    settings: playerState.settings,
    unlockedGames: ownership(rows).owned,
    starter: ownership(rows).starter,
    balance: wallet.balance,
    lifetimeEarned: wallet.lifetime_earned,
    achievementIds: (achievements.data ?? []).map(row => row.achievement_id),
    challenges: challenges.data ?? [],
  };
};

/**
 * What was already paid of the earnings this run brings, or null before 008.
 * Read after the player's state: a run recorded in between is then a conflict.
 */
const loadPaidEarnings = async (
  client: Client,
  userId: string,
  { gameId, earnings = [] }: TrustedGameSessionInput
): Promise<PaidEarning[] | null> => {
  const { data, error } = await client
    .from('paid_earnings')
    .select('claim_id, score_paid, pickups_paid')
    .eq('user_id', userId)
    .eq('game_id', gameId)
    .in('claim_id', earnings.map(([id]) => id));
  if (isMissingTable(error)) return null;
  if (error) fail('load paid earnings', error);
  return (data ?? []).map(row => ({
    claim_id: row.claim_id,
    score_paid: toRanges(row.score_paid),
    pickups_paid: toRanges(row.pickups_paid),
  }));
};

/**
 * Before 005: save the run the way the previous release did. That function pays
 * no XP and no achievement or challenge coins, so they are held in the player's
 * settings, with this run, for the first run after 005 to pay.
 */
const commitWithoutMigration = async (
  client: Client,
  userId: string,
  session: TrustedGameSessionInput & { clientMutationId: string },
  account: AccountSnapshot,
  plan: ReturnType<typeof planSessionCommit>
) => {
  const { settings } = account;
  const changed = plan.challengeUpdates.filter(update => update.changed);
  const achievementIds = plan.unpaidAchievementIds();
  const unpaid = {
    coins: achievementIds.reduce(
      (total, id) => total + (getAchievementDefinition(id)?.reward ?? 0),
      0
    ),
    experience: Math.max(0, plan.experience - account.experience),
    challenges: changed
      .filter(update => update.completed)
      .map(({ challengeId }) => ({
        challengeId,
        reward: challengePayout(challengeId, account.level),
      })),
  };
  const { data, error } = await client.rpc('commit_trusted_game_session', {
    _user_id: userId,
    _game_id: session.gameId,
    _score: session.score,
    _reward_awarded: plan.reward,
    _achievement_ids: achievementIds,
    _next_games_played: plan.state.gamesPlayed,
    _next_total_play_time: plan.state.totalPlayTime,
    _next_stats: plan.state.stats as unknown as Json,
    _next_settings: {
      ...(isPlainObject(settings) ? settings : {}),
      ...plan.settings,
      processedSessionMutationIds: plan.state.settings.processedSessionMutationIds,
      heldRewards: addHeldRewards(readHeldRewards(settings), unpaid),
      ...heldAchievementIds(settings, achievementIds),
    } as unknown as Json,
    _challenge_progress_payload: changed.map(update => ({
      challengeId: update.challengeId,
      title: update.title,
      description: update.description,
      type: update.type,
      gameId: update.gameId,
      target: update.target,
      progress: update.progress,
      reward: update.reward,
      expiresAt: update.expiresAt,
    })) as unknown as Json,
    _client_mutation_id: session.clientMutationId,
  });
  if (error) fail('commit session', error);
  const result = firstRow(data);
  if (!result) throw new Error('Session commit returned no result.');
  reportMissingMigration('XP, achievement and challenge rewards are being held.');

  return NextResponse.json({
    balance: result.balance,
    rewardAwarded: result.reward_awarded,
    ...(!result.duplicate && !isEmpty(unpaid) && { rewardsHeld: true }),
    ...(!result.duplicate && plan.challengesClosed && { challengesClosed: true }),
    duplicate: result.duplicate,
    achievementIds: result.achievement_ids ?? [],
    diagnostics: {
      challengeUpdatesApplied: result.duplicate ? 0 : changed.length,
      mutationId: session.clientMutationId,
    },
  });
};

const recordSession = async (
  client: Client,
  user: User,
  sent: TrustedGameSessionInput & { clientMutationId: string },
  { arrival, queuedMs }: { arrival: Arrival | null; queuedMs: number },
  rows: Rows,
  backPay: BackPay | null
) => {
  const playedAt = new Date(Date.now() - queuedMs);
  // A day's first contact can be a run (a tab left open over midnight, or an
  // older page): its tasks must exist before the run is counted toward them.
  await ensureDailyChallenges(client, user.id, ownership(rows).owned);
  let current = rows;
  for (let attempt = 0; attempt < COMMIT_ATTEMPTS; attempt += 1) {
    if (attempt > 0) current = await ensureUserRows(client, user);
    const now = new Date();
    const since = playedAt < now ? playedAt : now;
    const snapshot = await loadSnapshot(client, user.id, current, since);
    // Earnings that waited in a save may have been paid from another copy of it.
    const known = sent.earnings ? await loadPaidEarnings(client, user.id, sent) : null;
    const due = known && payEarnings(sent, sent.earnings ?? [], known);
    const session = due ? { ...sent, score: due.score, pickups: due.pickups } : sent;
    const plan = planSessionCommit(session, snapshot, now, playedAt);
    const held = readHeldRewards(snapshot.settings);
    const pay = releaseHeldRewards(held, plan, now);

    const args = {
      _user_id: user.id,
      _mutation_id: session.clientMutationId,
      _expected_games_played: snapshot.gamesPlayed,
      _game_id: session.gameId,
      _score: session.score,
      _reward: plan.reward,
      _bonus_coins: pay.bonusCoins,
      _play_seconds: plan.state.totalPlayTime - snapshot.totalPlayTime,
      _level: pay.level,
      _experience: pay.experience,
      _stats: plan.state.stats as unknown as Json,
      _settings: {
        ...plan.settings,
        ...(!isEmpty(held) && { heldRewards: null }),
      } as unknown as Json,
      _achievements: plan.achievements,
      _challenges: plan.challengeUpdates.map(update => ({
        challengeId: update.challengeId,
        progress: update.progress,
        payout: challengePayout(update.challengeId, snapshot.level),
      })),
    };
    // 008 records what this pays of the save's earnings, in the same transaction.
    let response = due
      ? await client.rpc('commit_arcade_session_paid', {
          ...args,
          _arrival: arrival,
          _paid: due.paid as unknown as Json,
        })
      : null;
    if (sent.earnings && (!response || isMissingFunction(response.error))) {
      reportMissingMigration('A restored save can be paid twice.', '008');
      response = null;
    }
    // 007 labels the run's leaderboard rows; without it the run saves the same.
    if (!response && arrival) {
      response = await client.rpc('commit_arcade_session_checked', { ...args, _arrival: arrival });
    }
    if (response && isMissingFunction(response.error)) {
      reportMissingMigration('New scores are not labelled live or late.', '007');
    }
    if (!response || isMissingFunction(response.error)) {
      response = await client.rpc('commit_arcade_session', args);
    }
    const { data, error } = response;
    if (isMissingFunction(error)) {
      return commitWithoutMigration(client, user.id, session, snapshot, plan);
    }
    if (error) fail('commit session', error);

    const result = readCommitResult(data);
    // Another run landed since the snapshot: recompute from the new state.
    if (result.status === 'conflict') continue;
    if (result.status === 'rate_limited') {
      return jsonError('Runs are arriving too fast. This one will be saved shortly.', 429);
    }

    const duplicate = result.status === 'duplicate';
    const changed = plan.challengeUpdates.filter(update => update.changed);
    return NextResponse.json({
      balance: result.balance,
      rewardAwarded: duplicate ? 0 : plan.reward,
      duplicate,
      achievementIds: result.achievementIds ?? [],
      level: result.level,
      experience: result.experience,
      bonusCoins: result.bonusCoins ?? 0,
      ...(backPay && { backPay }),
      ...(!duplicate && plan.challengesClosed && { challengesClosed: true }),
      ...(!duplicate &&
        (session.score < sent.score || session.pickups < sent.pickups) && { alreadyPaid: true }),
      challenges: duplicate
        ? []
        : plan.challengeUpdates.map(({ challengeId, progress, completed }) => ({
            challengeId,
            progress,
            completed,
          })),
      challengeRewards: (result.challengeRewards ?? []).map(paid => ({
        ...paid,
        title: getChallengeTemplate(paid.challengeId)?.title ?? 'Daily challenge',
      })),
      diagnostics: {
        challengeUpdatesApplied: duplicate ? 0 : changed.length,
        mutationId: session.clientMutationId,
      },
    });
  }

  return jsonError('Your account is busy. This run will be retried.', 503);
};

const claimChallenge = async (
  client: Client,
  userId: string,
  challenge: ValidatedChallengeSync,
  level: number
) => {
  const notMet = () => jsonError('Challenge progress has not met the target yet.', 409);
  const { data: row, error } = await client
    .from('challenge_assignments')
    .select('*')
    .eq('user_id', userId)
    .eq('challenge_id', challenge.challengeId)
    .maybeSingle();
  if (error) fail('load challenge', error);
  if (!row || row.progress < challenge.target) return notMet();

  const { data, error: claimError } = await client.rpc('claim_trusted_challenge', {
    _user_id: userId,
    _challenge_id: challenge.challengeId,
    _reward: challengePayout(challenge.challengeId, level),
  });
  if (claimError) fail('claim challenge', claimError);
  const result = firstRow(data);
  if (!result) throw new Error('Challenge claim returned no result.');

  return NextResponse.json({
    alreadyClaimed: result.already_claimed,
    balance: result.balance,
    rewardAwarded: result.reward_awarded,
  });
};

/**
 * Pay the achievements an unlock reaches. The purchase has already happened, so
 * a failure here only delays them to the next recorded run.
 */
const grantUnlockAchievements = async (
  client: Client,
  userId: string,
  ownedGames: string[],
  starter: string | null
) => {
  const totals = getUnlockTotals(ownedGames, starter);
  const earned = ACHIEVEMENTS.filter(({ requirement: { type, value } }) =>
    type === 'games_unlocked' || type === 'all_games_unlocked'
      ? (totals[type] ?? 0) >= value
      : false
  );
  if (earned.length === 0) return null;

  const { data, error } = await client.rpc('grant_arcade_achievements', {
    _user_id: userId,
    _achievements: earned.map(({ id, reward }) => ({ id, reward })),
  });
  if (error) {
    if (isMissingFunction(error)) {
      reportMissingMigration('An unlock achievement waits for the next run after it.');
    } else {
      console.error('[progression] grant unlock achievements:', error.message);
    }
    return null;
  }
  return data as { achievementIds: string[]; balance: number };
};

const purchase = async (
  client: Client,
  userId: string,
  cost: number,
  unlockedTiers: number[],
  unlockedGames: string[],
  starter: string | null
) => {
  const { data, error } = await client.rpc('apply_trusted_unlock_purchase', {
    _user_id: userId,
    _cost: cost,
    _unlocked_tiers: unlockedTiers,
    _unlocked_games: unlockedGames,
  });
  if (error) {
    if (error.message.includes('Insufficient balance')) {
      return jsonError('Not enough coins for this unlock.', 409);
    }
    if (error.message.includes('changed concurrently')) {
      return jsonError('Your unlocks just changed. Please try again.', 503);
    }
    // 42702 is the pre-005 function, which can never succeed: answer with a
    // permanent refusal so a queued purchase does not block later saves.
    if (error.code === '42702') {
      reportMissingMigration('Every unlock is being refused.');
      return jsonError('Unlocks are temporarily unavailable.', 409);
    }
    fail('unlock purchase', error);
  }
  const result = firstRow(data);
  if (!result) throw new Error('Purchase returned no result.');

  const granted = await grantUnlockAchievements(
    client,
    userId,
    ownedGameIds(starter, result.unlocked_games),
    starter
  );
  return NextResponse.json({
    balance: granted?.balance ?? result.balance,
    unlockedGames: result.unlocked_games,
    unlockedTiers: result.unlocked_tiers,
    achievementIds: granted?.achievementIds ?? [],
  });
};

/**
 * Grant the free game a new player picked. The write only lands on an account
 * that still owns nothing, so of two requests at once exactly one succeeds, and
 * asking again for the same game after a lost reply just succeeds.
 */
const chooseFirstGame = async (
  client: Client,
  userId: string,
  gameId: string,
  rows: Rows
) => {
  let { playerState } = rows;
  const { wallet } = rows;
  if (starterGameOf(playerState, wallet) === null) {
    const settings = isPlainObject(playerState.settings) ? playerState.settings : {};
    const { data, error } = await client
      .from('player_state')
      .update({
        unlocked_games: [gameId],
        settings: { ...settings, firstGame: gameId } as unknown as Json,
        updated_at: new Date().toISOString(),
      })
      .eq('user_id', userId)
      // Still owning nothing: the condition that makes this happen only once.
      .filter('unlocked_games', 'eq', '{}')
      .eq('games_played', 0)
      .select('*');
    if (error) fail('choose first game', error);
    // Nothing changed: another request got there first. See what it chose.
    playerState = data?.[0] ?? (await ensurePlayerStateRow(client, userId));
  }

  const starter = starterGameOf(playerState, wallet);
  if (starter !== gameId) {
    return NextResponse.json(
      { error: 'Your first game has already been chosen.', code: 'already_chosen', starter },
      { status: 409 }
    );
  }
  return NextResponse.json({
    starter,
    unlockedGames: ownedGameIds(starter, playerState.unlocked_games),
    unlockedTiers: playerState.unlocked_tiers ?? [0],
    balance: wallet.balance,
  });
};

const readJson = async (request: Request): Promise<unknown> => {
  const tooLarge = () => new RangeError('Request body is too large.');
  if (Number(request.headers.get('content-length') ?? 0) > MAX_BODY_BYTES) {
    throw tooLarge();
  }
  const text = await request.text();
  if (Buffer.byteLength(text, 'utf8') > MAX_BODY_BYTES) {
    throw tooLarge();
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new TrustedProgressionValidationError('Request body must be valid JSON.');
  }
};

export async function POST(request: Request) {
  try {
    const accessToken = parseBearerToken(request);
    if (!accessToken) {
      return jsonError('Missing bearer token.', 401);
    }

    const authClient = createSupabaseServerClient({ accessToken });
    const { data: authData, error: authError } = await authClient.auth.getUser(accessToken);
    if (authError || !authData.user) {
      return jsonError('Authentication failed.', 401);
    }

    // Everything about the request is checked before anything is written.
    const action = parseProgressionRequest(await readJson(request));
    if (action.action === 'claim-achievements') {
      return jsonError(
        'Achievement eligibility must be established by a recorded game session.',
        409
      );
    }

    const client = createSupabaseServerClient({ useServiceRole: true });
    const user: User = authData.user;
    const rows = await ensureUserRows(client, user);
    const { playerState, wallet } = rows;

    switch (action.action) {
      case 'bootstrap':
        return NextResponse.json({ playerState, wallet });
      case 'choose-first-game':
        return isStarterChoice(action.gameId)
          ? await chooseFirstGame(client, user.id, action.gameId, rows)
          : jsonError('Choose one of the free games.', 400);
      case 'record-session': {
        const { gameId } = action.session;
        // 409, not 400: the browser keeps the run queued behind an unlock it
        // has not yet delivered, and drops it only if that changes nothing.
        if (!ownership(rows).owned.includes(gameId)) {
          const title = AVAILABLE_GAMES.find(entry => entry.id === gameId)?.title ?? gameId;
          return NextResponse.json(
            { error: `${title} is not unlocked on this account.`, code: 'not_unlocked' },
            { status: 409 }
          );
        }
        // Paid before the run, so the balance it answers with has both.
        const owed = await payOwedAchievements(client, user.id);
        return await recordSession(client, user, action.session, action, rows, owed);
      }
      case 'back-pay': {
        await payOwedAchievements(client, user.id);
        const backPay = await unseenBackPay(client, user.id);
        // Another device may have been paid since these rows were read.
        const { balance } = backPay ? await ensureWalletRow(client, user.id) : wallet;
        return NextResponse.json({ balance, backPay });
      }
      case 'back-pay-seen':
        await markBackPaySeen(client, user.id, action.upTo);
        return NextResponse.json({});
      case 'daily-challenges': {
        const now = new Date();
        return NextResponse.json({
          day: getDayKey(now),
          challenges: await ensureDailyChallenges(client, user.id, ownership(rows).owned, now),
        });
      }
      case 'sync-challenges':
        return NextResponse.json({ synced: 0 });
      case 'claim-challenge':
        return await claimChallenge(client, user.id, action.challenge, playerState.level);
      case 'unlock-tier': {
        const { tier } = action;
        if (!hasImplementedGamesInTier(tier)) {
          return jsonError('Tier has no registered games to unlock.', 400);
        }

        const unlockedTiers = Array.from(
          new Set([0, ...(playerState.unlocked_tiers ?? [])])
        ).sort((left, right) => left - right);
        const unlockedGames = sanitizeUnlockedGameIds(playerState.unlocked_games ?? []);
        const { starter } = ownership(rows);

        if (unlockedTiers.includes(tier)) {
          return NextResponse.json({ balance: wallet.balance, unlockedGames, unlockedTiers });
        }

        const cost = getTierUnlockCost(tier);
        if (action.expectedCost !== undefined && action.expectedCost !== cost) {
          return priceChanged(cost);
        }
        if (wallet.balance < cost) {
          return jsonError('Not enough coins to unlock this tier.', 409);
        }

        return await purchase(
          client,
          user.id,
          cost,
          [...unlockedTiers, tier].sort((left, right) => left - right),
          unlockedGames,
          starter
        );
      }
      case 'unlock-game': {
        const game = AVAILABLE_GAMES.find(entry => entry.id === action.gameId);
        if (!game || !isGameImplemented(game.id)) {
          return jsonError('Game is not registered for unlock purchases.', 400);
        }
        const unlockedTiers = Array.from(
          new Set([0, ...(playerState.unlocked_tiers ?? [])])
        ).sort((left, right) => left - right);
        if (!unlockedTiers.includes(game.tier)) {
          return jsonError('Unlock the tier before purchasing this game.', 409);
        }

        const unlockedGames = sanitizeUnlockedGameIds(playerState.unlocked_games ?? []);
        const { starter, owned } = ownership(rows);
        if (owned.includes(game.id)) {
          return NextResponse.json({ balance: wallet.balance, unlockedGames, unlockedTiers });
        }

        const cost = getNextGameUnlockCost(
          game.tier,
          getPaidUnlockedCountInTier(game.tier, owned, starter)
        );
        if (action.expectedCost !== undefined && action.expectedCost !== cost) {
          return priceChanged(cost);
        }
        if (wallet.balance < cost) {
          return jsonError('Not enough coins to unlock this game.', 409);
        }

        return await purchase(
          client,
          user.id,
          cost,
          unlockedTiers,
          sanitizeUnlockedGameIds([...unlockedGames, game.id]),
          starter
        );
      }
    }
  } catch (error) {
    // Payload rejections are permanent: answer 400 so the client outbox discards
    // the operation instead of retrying a poisoned entry forever.
    if (error instanceof TrustedProgressionValidationError) {
      return jsonError(error.message, 400);
    }
    if (error instanceof RangeError && error.message.startsWith('Request body')) {
      return jsonError(error.message, 413);
    }
    console.error('[progression]', error instanceof Error ? error.message : error);
    return jsonError('Progression is temporarily unavailable. Please try again.', 500);
  }
}
