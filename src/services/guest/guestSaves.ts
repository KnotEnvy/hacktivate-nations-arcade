// Saves made as a guest, after an account has accepted them.
//
// They leave the guest's slots and are held under that account's id, so nobody
// else on a shared browser is offered them. A held save waits while the account
// does not own the game, and never replaces the account's own save unless the
// player picks it. A save that is only best figures loses nothing when put
// together with another, and is asked about only when it holds a better one.

import { deviceKeys, isOnlyInMemory, readDevice, removeDevice, writeDevice } from '@/lib/deviceStorage';
import { gameSaveKey } from '@/games/shared/save/GameSave';
import { peekSlot, replaceSlot, slotTime } from '@/games/shared/save/saveSlot';
import { PLAYABLE_GAME_CATALOG } from '@/lib/gameCatalog';
import { hasBetterBest, isBestOnly, mergeBests } from '@/services/bestSaves';
import { describeSave } from '@/services/saveProgress';

const HELD_PREFIX = 'hna-guest-held:';
const GUEST = 'guest';

export interface HeldSave {
  key: string;
  gameId: string;
  raw: string;
  /** A new account's: goes in by itself once the game is there and the slot is empty. */
  auto: boolean;
  savedAt: string | null;
  heldAt: number;
}

export type HeldStatus = 'locked' | 'ready' | 'clash';

/** Where a game keeps one owner's save in this browser. */
export const accountSlot = (gameId: string, owner: string): string =>
  gameId === 'dungeon-crawl' ? `dungeon-crawl-save:${owner}` : gameSaveKey(gameId, owner);

const newId = (): string =>
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;

/** The games with a save made as a guest. */
export const guestSaveIds = (): string[] =>
  PLAYABLE_GAME_CATALOG.map(game => game.id).filter(
    id => peekSlot(accountSlot(id, GUEST)) !== null
  );

/** Copy the guest's saves to an account's hold. The guest's slots stay. */
export const copyGuestSaves = (
  userId: string,
  auto: boolean
): { gameIds: string[]; keys: string[]; failed: boolean } => {
  const gameIds: string[] = [];
  const keys: string[] = [];
  for (const gameId of guestSaveIds()) {
    const slot = accountSlot(gameId, GUEST);
    const key = `${HELD_PREFIX}${userId}:${gameId}:${newId()}`;
    const held: Omit<HeldSave, 'key'> = {
      gameId,
      raw: peekSlot(slot)!,
      auto,
      savedAt: slotTime(slot),
      heldAt: Date.now(),
    };
    // A save this browser never stored can be held in the page as it was.
    if (!writeDevice(key, JSON.stringify(held)) && !isOnlyInMemory(slot)) {
      removeDevice(key);
      discardHeld(keys);
      return { gameIds: [], keys: [], failed: true };
    }
    gameIds.push(gameId);
    keys.push(key);
  }
  return { gameIds, keys, failed: false };
};

export const clearGuestSlots = (gameIds: string[]): void =>
  gameIds.forEach(id => removeDevice(accountSlot(id, GUEST)));

export const discardHeld = (keys: string[]): void => keys.forEach(removeDevice);

/** Accept the guest's saves for an account: held for it, gone from the guest. */
export const holdGuestSaves = (userId: string, auto: boolean): string[] => {
  const { gameIds } = copyGuestSaves(userId, auto);
  clearGuestSlots(gameIds);
  return gameIds;
};

const parseHeld = (key: string): HeldSave[] => {
  try {
    const value = JSON.parse(readDevice(key) ?? 'null') as Partial<HeldSave> | null;
    if (!value || typeof value.gameId !== 'string' || typeof value.raw !== 'string') return [];
    return [
      {
        key,
        gameId: value.gameId,
        raw: value.raw,
        auto: value.auto === true,
        savedAt: value.savedAt ?? null,
        heldAt: value.heldAt ?? 0,
      },
    ];
  } catch {
    return [];
  }
};

/** What is held for this account, the newest first. */
export const heldSaves = (userId: string): HeldSave[] =>
  deviceKeys(`${HELD_PREFIX}${userId}:`)
    .flatMap(parseHeld)
    .sort((a, b) => b.heldAt - a.heldAt);

const settled = (userId: string, gameId: string, raw: string): boolean => {
  const own = peekSlot(accountSlot(gameId, userId));
  return own !== null && isBestOnly(gameId) && !hasBetterBest(gameId, raw, own);
};

/** The account already has every best in the guest's save: nothing to ask. */
export const isGuestSaveSettled = (userId: string, gameId: string): boolean => {
  const raw = peekSlot(accountSlot(gameId, GUEST));
  return raw !== null && settled(userId, gameId, raw);
};

/** The same for a held save. A new account's goes in by itself either way. */
export const isHeldSettled = (userId: string, held: HeldSave): boolean =>
  !held.auto && settled(userId, held.gameId, held.raw);

/** Let go of the held saves there is nothing to ask about. */
export const dropSettled = (userId: string): boolean => {
  const done = heldSaves(userId).filter(held => isHeldSettled(userId, held));
  discardHeld(done.map(held => held.key));
  return done.length > 0;
};

export const heldStatus = (userId: string, held: HeldSave, owned: string[]): HeldStatus => {
  if (!owned.includes(held.gameId)) return 'locked';
  const own = peekSlot(accountSlot(held.gameId, userId));
  if (own === null || own === held.raw) return 'ready';
  return held.auto && isBestOnly(held.gameId) ? 'ready' : 'clash';
};

/**
 * Put the held save in the account's slot. Only for an empty slot, or when the
 * player picked it over their own, which is then kept beside it. Bests are put
 * together with the account's, so a better one of theirs stays.
 */
export const takeHeldSave = (userId: string, gameId: string): boolean => {
  const held = heldSaves(userId).find(save => save.gameId === gameId);
  if (!held) return false;
  const slot = accountSlot(gameId, userId);
  const own = peekSlot(slot);
  const next = own !== null && isBestOnly(gameId) ? mergeBests(gameId, own, held.raw) : held.raw;
  if (own !== null && own !== next) {
    if (!writeDevice(`hna-save-replaced:${gameId}:${userId}`, own)) return false;
  }
  if (!replaceSlot(slot, next, held.savedAt) && !isOnlyInMemory(held.key)) return false;
  removeDevice(held.key);
  return true;
};

/** The player keeps the account's own save: the browser's copies are let go. */
export const keepAccountSave = (userId: string, gameId: string): void =>
  discardHeld(heldSaves(userId).filter(save => save.gameId === gameId).map(save => save.key));

/** Put a new account's saves in as its games arrive. Returns the games. */
export const placeAutomatic = (userId: string, owned: string[]): string[] =>
  heldSaves(userId)
    .filter(held => held.auto && heldStatus(userId, held, owned) === 'ready')
    .flatMap(held => (takeHeldSave(userId, held.gameId) ? [held.gameId] : []));

/** A new account takes the library's "best score" figures with it. */
export const moveGuestBests = (userId: string): void => {
  for (const { id } of PLAYABLE_GAME_CATALOG) {
    const from = `hacktivate-best:${GUEST}:${id}`;
    const value = readDevice(from);
    if (value === null) continue;
    const to = `hacktivate-best:${userId}:${id}`;
    if (Number(value) > (Number(readDevice(to)) || 0) && !writeDevice(to, value)) continue;
    removeDevice(from);
  }
};

const number = (value: unknown) => Number(value) || 0;

const BESTS: Record<string, (entries: [string, string][]) => string[]> = {
  snake: entries => entries.map(([, v]) => `Best score ${number(v)}`),
  breakout: entries => entries.map(([, v]) => `Best score ${number(v)}`),
  tapdodge: entries => entries.map(([, v]) => `Best score ${number(v)}`),
  minesweeper: entries =>
    entries.map(([key, v]) => {
      const level = key.replace('minesweeper_best_', '');
      return `${level.charAt(0).toUpperCase()}${level.slice(1)} cleared in ${number(v)} s`;
    }),
  memory: entries =>
    entries.map(([key, v]) => {
      const [, size, mode] = /memory_bests_(\d+x\d+)_(\w+)/.exec(key) ?? [];
      let best: { leastMoves?: number; bestTime?: number } = {};
      try {
        best = JSON.parse(v) as typeof best;
      } catch {
        // Described without its figures.
      }
      const figure =
        mode === 'timed' ? `${number(best.bestTime)} s` : `${number(best.leastMoves)} moves`;
      return `${(size ?? '').replace('x', '×')} ${mode}: ${figure}`;
    }),
};

/** What a save holds, in words, for choosing between two. */
export const describeGuestSave = (gameId: string, raw: string): string => {
  try {
    const payload = JSON.parse(raw) as Record<string, string>;
    const bests = BESTS[gameId]?.(Object.entries(payload));
    return bests?.length ? bests.join(', ') : describeSave(gameId, payload);
  } catch {
    return 'Saved progress';
  }
};
