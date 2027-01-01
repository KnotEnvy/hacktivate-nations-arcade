// Versioned, account-scoped progress for one game. Games with `save: true` in
// their definition are mirrored to the player's cloud saves by GameSaveSync.
// Saves hold game state only: coins and unlocks always come from the server.

import { readDevice } from '@/lib/deviceStorage';
import { openSlot, saveSlot } from './saveSlot';

const OWNER_KEY = 'hacktivate-session-owner';
/** The most the cloud save accepts. A larger save stays on this device. */
export const MAX_SAVE_BYTES = 65536;

/** Set by the hub, so storage that cannot be written never mixes up accounts. */
let signedInOwner: string | null = null;
export const setSaveOwner = (owner: string | null): void => {
  signedInOwner = owner;
};

export const gameSaveKey = (gameId: string, owner: string): string =>
  `hna-save:${gameId}:${owner}`;

export const currentSaveOwner = (): string =>
  signedInOwner ?? (readDevice(OWNER_KEY)?.trim() || 'guest');

export class GameSave<T extends object> {
  /** The slot last loaded: progress goes back to the account it came from. */
  private slot: string | null = null;

  /**
   * `parse` receives untrusted JSON of any older or damaged shape and must
   * return a complete valid state, filling defaults for anything missing.
   */
  constructor(
    private readonly gameId: string,
    private readonly parse: (raw: unknown) => T
  ) {}

  load(): T {
    this.slot = gameSaveKey(this.gameId, currentSaveOwner());
    try {
      const raw = openSlot(this.slot);
      return this.parse(raw ? JSON.parse(raw) : null);
    } catch {
      return this.parse(null);
    }
  }

  /**
   * False when the save is not safely stored: the device refused it, or it is
   * too large for the account. The sync status tells the player.
   */
  store(state: T): boolean {
    try {
      const json = JSON.stringify(state);
      const slot = this.slot ?? gameSaveKey(this.gameId, currentSaveOwner());
      // Blob counts UTF-8 bytes and, unlike TextEncoder, exists under jsdom.
      return saveSlot(slot, json) && new Blob([json]).size <= MAX_SAVE_BYTES;
    } catch {
      return false;
    }
  }
}
