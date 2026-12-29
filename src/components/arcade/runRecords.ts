import { currentSaveOwner } from '@/games/shared/save/GameSave';

const bestKey = (gameId: string): string =>
  `hacktivate-best:${currentSaveOwner()}:${gameId}`;

/** This device's best score for a game, 0 when none. Not synced or trusted. */
export function readBestScore(gameId: string): number {
  try {
    return Number(localStorage.getItem(bestKey(gameId))) || 0;
  } catch {
    return 0;
  }
}

/** Remember a finished run. Returns the best it had to beat. */
export function recordScore(gameId: string, score: number): number {
  const previous = readBestScore(gameId);
  if (score > previous) {
    try {
      localStorage.setItem(bestKey(gameId), String(score));
    } catch {
      // Storage can be full or blocked; the run still counts.
    }
  }
  return previous;
}
