// Versioned, account-scoped progress for one game. Games with `save: true` in
// their definition are mirrored to the player's cloud saves by GameSaveSync.
// Saves hold game state only: coins and unlocks always come from the server.

const OWNER_KEY = 'hacktivate-session-owner';
/** Same ceiling as the upsert_game_save database function. */
const MAX_BYTES = 65536;

export const gameSaveKey = (gameId: string, owner: string): string =>
  `hna-save:${gameId}:${owner}`;

export function currentSaveOwner(): string {
  try {
    return localStorage.getItem(OWNER_KEY)?.trim() || 'guest';
  } catch {
    return 'guest';
  }
}

export class GameSave<T extends object> {
  /**
   * `parse` receives untrusted JSON of any older or damaged shape and must
   * return a complete valid state, filling defaults for anything missing.
   */
  constructor(
    private readonly gameId: string,
    private readonly parse: (raw: unknown) => T
  ) {}

  load(): T {
    try {
      const raw = localStorage.getItem(
        gameSaveKey(this.gameId, currentSaveOwner())
      );
      return this.parse(raw ? JSON.parse(raw) : null);
    } catch {
      return this.parse(null);
    }
  }

  /** False when the save could not be written. */
  store(state: T): boolean {
    try {
      const json = JSON.stringify(state);
      // Blob counts UTF-8 bytes and, unlike TextEncoder, exists under jsdom.
      if (new Blob([json]).size > MAX_BYTES) {
        console.warn(
          `Save for ${this.gameId} is too large and was not written.`
        );
        return false;
      }
      localStorage.setItem(gameSaveKey(this.gameId, currentSaveOwner()), json);
      return true;
    } catch {
      return false;
    }
  }
}
