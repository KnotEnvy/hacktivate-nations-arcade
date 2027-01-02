'use client';

// A free game pressed on the front page: guest play starts, then that game does.

import { useEffect, useRef, useState } from 'react';

export function useFrontPick({
  isGuest,
  opening,
  start,
  open,
}: {
  isGuest: boolean;
  /** A game is loading, or failed to and is offering another try. */
  opening: boolean;
  /** Start guest play. */
  start: () => void;
  /** Open the game as this guest. */
  open: (gameId: string) => Promise<unknown>;
}) {
  const [pick, setPick] = useState<{ gameId: string; asked: boolean } | null>(null);
  const [settled, setSettled] = useState(false);
  const openRef = useRef(open);
  openRef.current = open;

  useEffect(() => {
    // Only once the guest's saves and coins are the ones in use.
    if (!pick || pick.asked || !isGuest) return;
    setPick({ ...pick, asked: true });
    void openRef.current(pick.gameId).finally(() => setSettled(true));
  }, [pick, isGuest]);

  useEffect(() => {
    // The game is on screen, was called off, or was never theirs to open.
    if (!settled || opening) return;
    setSettled(false);
    setPick(null);
  }, [settled, opening]);

  return {
    /** The game on its way, for as long as the front page should stay up. */
    gameId: pick?.gameId ?? null,
    play: (gameId: string) => {
      if (pick) return;
      setPick({ gameId, asked: false });
      start();
    },
  };
}
