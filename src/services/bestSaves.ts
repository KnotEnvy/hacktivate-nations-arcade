// The games whose save is nothing but best figures, and which way each is
// better. Two such saves can be put together without losing anything, and an
// account's best scores can follow it into a new browser.

import { gameSaveKey } from '@/games/shared/save/GameSave';
import { claimKey } from '@/games/shared/save/ownedBests';
import { peekSlot, replaceSlot } from '@/games/shared/save/saveSlot';
import { readDevice, writeDevice } from '@/lib/deviceStorage';
import { STARTER_GAMES } from '@/lib/unlocks';

/** Best scores the server keeps too, under the key each game saves them as. */
export const SCORE_BEST_KEYS: Record<string, string> = {
  snake: 'snake_best',
  breakout: 'breakout_high_score',
  tapdodge: 'tapdodge_best',
};

/** Minesweeper and Memory keep times and moves, where lower is better. */
export const isBestOnly = (gameId: string): boolean =>
  gameId in SCORE_BEST_KEYS || gameId === 'minesweeper' || gameId === 'memory';

export type BestPayload = Record<string, string>;

export const parseBests = (raw: string | null): BestPayload => {
  try {
    const value = JSON.parse(raw ?? 'null') as unknown;
    if (!value || typeof value !== 'object') return {};
    return Object.fromEntries(
      Object.entries(value).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string'
      )
    );
  } catch {
    return {};
  }
};

/** Memory's two figures, lower being better for both. */
const memoryFigures = (raw: string): { leastMoves?: number; bestTime?: number } => {
  try {
    const value = JSON.parse(raw) as { leastMoves?: unknown; bestTime?: unknown };
    return {
      ...(typeof value.leastMoves === 'number' && { leastMoves: value.leastMoves }),
      ...(typeof value.bestTime === 'number' && { bestTime: value.bestTime }),
    };
  } catch {
    return {};
  }
};

const lower = (a?: number, b?: number) =>
  a === undefined ? b : b === undefined ? a : Math.min(a, b);

/** Whether `mine` beats `theirs` on the figure this key is judged by. */
const beats = (gameId: string, key: string, mine: string, theirs: string): boolean => {
  if (gameId === 'memory') {
    const figure = key.endsWith('_timed') ? 'bestTime' : 'leastMoves';
    const a = memoryFigures(mine)[figure];
    const b = memoryFigures(theirs)[figure];
    return a !== undefined && (b === undefined || a < b);
  }
  const a = Number(mine) || 0;
  const b = Number(theirs) || 0;
  return gameId === 'minesweeper' ? a > 0 && (b === 0 || a < b) : a > b;
};

/** True when this browser's copy holds a best the account's copy does not. */
export const hasBetterBest = (gameId: string, browser: string, account: string): boolean => {
  const theirs = parseBests(account);
  return Object.entries(parseBests(browser)).some(
    ([key, value]) => !(key in theirs) || beats(gameId, key, value, theirs[key])
  );
};

/** The better of the two for every figure. Nothing the account has is lost. */
export const mergeBests = (gameId: string, account: string, browser: string): string => {
  const merged = parseBests(account);
  for (const [key, value] of Object.entries(parseBests(browser))) {
    if (!(key in merged)) merged[key] = value;
    else if (gameId === 'memory') {
      const a = memoryFigures(merged[key]);
      const b = memoryFigures(value);
      merged[key] = JSON.stringify({
        leastMoves: lower(a.leastMoves, b.leastMoves) ?? null,
        bestTime: lower(a.bestTime, b.bestTime) ?? null,
      });
    } else if (beats(gameId, key, value, merged[key])) merged[key] = value;
  }
  return JSON.stringify(merged);
};

const raiseSlot = (gameId: string, owner: string, key: string, score: number): void => {
  const slot = gameSaveKey(gameId, owner);
  const saved = parseBests(peekSlot(slot));
  const claimedBy = readDevice(claimKey(key));
  // What the game would show now: this account's, or an old device-wide value it
  // may still take over, which must not be hidden by a lower one.
  const shown =
    saved[key] ?? (claimedBy === null || claimedBy === owner ? readDevice(key) : null);
  if (score <= (Number(shown) || 0)) return;
  replaceSlot(slot, JSON.stringify({ ...saved, [key]: String(score) }), new Date().toISOString());
};

/**
 * Raise this browser's bests in the free games to the ones the server holds for
 * the account. Only ever upwards, and only in that account's own places.
 */
export const raiseAccountBests = (owner: string, scores: Record<string, number>): void => {
  for (const { id } of STARTER_GAMES) {
    const score = Number(scores[id]) || 0;
    if (score <= 0) continue;
    // The results panel's own best, then the one the game draws.
    const panel = `hacktivate-best:${owner}:${id}`;
    if (score > (Number(readDevice(panel)) || 0)) writeDevice(panel, String(score));
    if (id in SCORE_BEST_KEYS) raiseSlot(id, owner, SCORE_BEST_KEYS[id], score);
  }
};
