import { AVAILABLE_GAMES } from '@/data/Games';
import {
  PLAYABLE_GAME_CATALOG,
  isGameImplemented,
  sanitizeUnlockedGameIds,
} from '@/lib/gameCatalog';
import { TIER_GAME_COST_INCREMENTS, TIER_UNLOCK_COSTS } from './constants';

/** The free game every account had before players chose their own. */
export const LEGACY_STARTER_GAME_ID = 'runner';

/** The games a new player picks their one free game from. */
export const STARTER_GAMES = PLAYABLE_GAME_CATALOG.filter(game => game.tier === 0);

export const isStarterChoice = (gameId: string) =>
  STARTER_GAMES.some(game => game.id === gameId);

/**
 * The account's free game. `null`: a new account that has not chosen one.
 * `undefined`: the account has not loaded, so nobody can say.
 */
export type Starter = string | null | undefined;

/** What the server keeps about an account, as far as ownership needs it. */
interface AccountRecord {
  unlocked_games?: string[] | null;
  unlocked_tiers?: number[] | null;
  games_played?: number | null;
  total_play_time?: number | null;
  experience?: number | null;
  level?: number | null;
  settings?: unknown;
}

interface WalletRecord {
  balance?: number | null;
  lifetime_earned?: number | null;
}

/** Nothing has ever been owned, earned or played on this account. */
const isUntouched = (player: AccountRecord, wallet: WalletRecord) =>
  !player.unlocked_games?.length &&
  (player.unlocked_tiers ?? []).every(tier => tier === 0) &&
  !player.games_played &&
  !player.total_play_time &&
  !player.experience &&
  (player.level ?? 1) <= 1 &&
  !wallet.balance &&
  !wallet.lifetime_earned;

/**
 * The server and the browser both decide this from what the account holds. Only
 * an untouched account is asked to choose; every other one without a recorded
 * choice keeps Runner, so nobody can lose a game.
 */
export const starterGameOf = (
  player: AccountRecord,
  wallet: WalletRecord
): string | null => {
  const chosen = (player.settings as { firstGame?: unknown } | null | undefined)?.firstGame;
  if (typeof chosen === 'string' && isStarterChoice(chosen)) return chosen;
  return isUntouched(player, wallet) ? null : LEGACY_STARTER_GAME_ID;
};

/** The games an account may play, its free one included. */
export const ownedGameIds = (
  starter: Starter,
  unlockedGames: string[] | null | undefined
): string[] =>
  sanitizeUnlockedGameIds([...(starter ? [starter] : []), ...(unlockedGames ?? [])]);

export const getTierUnlockCost = (tier: number): number =>
  (TIER_UNLOCK_COSTS as Record<number, number>)[tier] ?? 0;

export const getTierGameIncrement = (tier: number): number =>
  (TIER_GAME_COST_INCREMENTS as Record<number, number>)[tier] ?? 0;

export const getNextGameUnlockCost = (tier: number, unlockedPaidInTier: number): number => {
  const increment = getTierGameIncrement(tier);
  return Math.max(0, increment * (unlockedPaidInTier + 1));
};

/** Games bought in a tier. The free game never counts, so prices do not move. */
export const getPaidUnlockedCountInTier = (
  tier: number,
  ownedIds: string[],
  starter: Starter
): number => {
  const byId = new Set(ownedIds);
  return PLAYABLE_GAME_CATALOG.filter(
    g => g.tier === tier && g.id !== starter && byId.has(g.id)
  ).length;
};

export const isTierUnlocked = (tier: number, unlockedTiers: number[]): boolean =>
  tier === 0 || unlockedTiers.includes(tier);

export const isGameUnlocked = (
  gameId: string,
  unlockedTiers: number[],
  ownedIds: string[]
): boolean => {
  if (!isGameImplemented(gameId)) return false;
  const game = AVAILABLE_GAMES.find(g => g.id === gameId);
  if (!game) return false;
  return isTierUnlocked(game.tier, unlockedTiers) && ownedIds.includes(gameId);
};
