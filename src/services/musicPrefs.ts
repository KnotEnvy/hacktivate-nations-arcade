// What the player picked in the Music Lab: saved favourites, a track per game
// and how many tracks they have generated. Shared by the settings dialog and
// the audio engine, so the storage keys live in one place.

export interface MusicConfig {
  seed: number;
  bpm: number;
  mood: string;
  scale: string;
  rootNote: string;
  intensity: number;
}

export interface MusicFavorite extends MusicConfig {
  id: string;
  name: string;
  createdAt: number;
}

export interface GameMusicPreference {
  gameId: string;
  type: 'track' | 'favorite' | 'custom';
  trackName?: string;
  favoriteId?: string;
  customConfig?: MusicConfig;
}

const FAVORITES_KEY = 'hacktivate_music_lab_favorites';
const GAME_PREFS_KEY = 'hacktivate_game_music_prefs';
const GENERATED_KEY = 'hacktivate_music_lab_generated';
export const MAX_FAVORITES = 20;

function read<T>(key: string, fallback: T): T {
  try {
    const stored = localStorage.getItem(key);
    return stored ? (JSON.parse(stored) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or blocked; the choice just will not be remembered.
  }
}

export const loadFavorites = (): MusicFavorite[] => {
  const stored = read<unknown>(FAVORITES_KEY, []);
  return Array.isArray(stored) ? (stored as MusicFavorite[]) : [];
};

export const saveFavorites = (favorites: MusicFavorite[]): void =>
  write(FAVORITES_KEY, favorites.slice(0, MAX_FAVORITES));

export const loadGameMusicPrefs = (): Record<string, GameMusicPreference> =>
  read<Record<string, GameMusicPreference> | null>(GAME_PREFS_KEY, null) ?? {};

export const saveGameMusicPrefs = (
  prefs: Record<string, GameMusicPreference>
): void => write(GAME_PREFS_KEY, prefs);

/** Count one more generated track and return the lifetime total. */
export function countGeneratedTrack(): number {
  const total = (Number(read<unknown>(GENERATED_KEY, 0)) || 0) + 1;
  write(GENERATED_KEY, total);
  return total;
}

/** The music the player chose for a game, or null for the game's own. */
export function preferredMusic(
  gameId: string
): { track: string } | { custom: MusicConfig } | null {
  const pref = loadGameMusicPrefs()[gameId];
  if (!pref) return null;
  if (pref.type === 'track') {
    return pref.trackName ? { track: pref.trackName } : null;
  }
  const config =
    pref.type === 'favorite'
      ? loadFavorites().find(favorite => favorite.id === pref.favoriteId)
      : pref.customConfig;
  if (!config || !Number.isFinite(config.seed)) return null;
  const { seed, bpm, mood, scale, rootNote, intensity } = config;
  return { custom: { seed, bpm, mood, scale, rootNote, intensity } };
}
