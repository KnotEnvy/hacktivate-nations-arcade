'use client';

// A first game is chosen once. A tab that was still asking when another one got
// there is told which game was kept.

import { useEffect, useRef, useState } from 'react';
import { AVAILABLE_GAMES } from '@/data/Games';
import { PageNotice } from './PageNotice';

export function useKeptFirstGame({
  player,
  guestAsking,
  pickedElsewhere,
}: {
  /** The account's id, or 'guest'. */
  player: string;
  /** A guest is looking at the choice right now. */
  guestAsking: boolean;
  /** A guest's other tab changes this one by itself, taking the question away. */
  pickedElsewhere: string | null;
}) {
  const [kept, setKept] = useState<{ player: string; gameId: string } | null>(
    null
  );
  const askedGuest = useRef(false);
  useEffect(() => {
    if (guestAsking) askedGuest.current = true;
  }, [guestAsking]);
  useEffect(() => {
    if (pickedElsewhere && askedGuest.current) {
      setKept({ player: 'guest', gameId: pickedElsewhere });
    }
  }, [pickedElsewhere]);

  const title = AVAILABLE_GAMES.find(game => game.id === kept?.gameId)?.title;
  return {
    /** This tab's choice came second. */
    say: (gameId: string) => setKept({ player, gameId }),
    notice: kept?.player === player && (
      <PageNotice
        testId="first-game-kept"
        title={`${title} was kept.`}
        onDismiss={() => setKept(null)}
      >
        It had already been chosen as your first game.
      </PageNotice>
    ),
  };
}
