// How a game tells the hub a run is decided, before anything it earned is
// cleared. Without a hub (dev pages, tests) nobody listens and nothing happens.

import type { GameScore } from '@/lib/types';

type Listener = (gameId: string, score: GameScore) => void;

let listener: Listener | null = null;

export const onRunDecided = (next: Listener): (() => void) => {
  listener = next;
  return () => {
    if (listener === next) listener = null;
  };
};

/** Call again when the same run's figures are complete; it is still one run. */
export const announceRun = (gameId: string, score: GameScore): void => {
  try {
    listener?.(gameId, score);
  } catch (error) {
    // A game must always be able to end.
    console.error('Could not keep a receipt for the run:', error);
  }
};
