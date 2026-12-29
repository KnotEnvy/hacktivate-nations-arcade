'use client';

// Between choosing a game and its first read of the save: fetch the account's
// copy, and let the player decide when that fails or the two copies differ.

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ChoiceResult, PrepareResult, SaveConflict } from '@/services/GameSaveSync';

export type SaveGateStep =
  | { step: 'checking' }
  | { step: 'unreachable' }
  | { step: 'offer'; title: string }
  | { step: 'conflict'; conflict: SaveConflict; note?: Exclude<ChoiceResult, 'done'> };

/** `play` is false when the player only came to settle two copies. */
export type SaveGateState = SaveGateStep & { gameId: string; play: boolean };

interface SaveGateOptions {
  ownerId: string | undefined;
  prepareGameSave: (gameId: string) => Promise<PrepareResult>;
  resolveSaveConflict: (gameId: string, pick: 'here' | 'other') => Promise<ChoiceResult>;
  resolveGuestSaveOffer: (gameId: string, adopt: boolean) => void;
  onReady: (gameId: string) => void;
}

export function useSaveGate({
  ownerId,
  prepareGameSave,
  resolveSaveConflict,
  resolveGuestSaveOffer,
  onReady,
}: SaveGateOptions) {
  const [gate, setGate] = useState<SaveGateState | null>(null);
  /** An answer that arrives after the player moved on is dropped. */
  const turn = useRef(0);

  const close = useCallback(() => {
    turn.current += 1;
    setGate(null);
  }, []);
  // Another account's save is another question.
  useEffect(() => close, [close, ownerId]);

  const finish = useCallback(
    (gameId: string, play: boolean) => {
      close();
      if (play) onReady(gameId);
    },
    [close, onReady]
  );

  const check = useCallback(
    async (gameId: string, play = true, note?: Exclude<ChoiceResult, 'done'>) => {
      const mine = ++turn.current;
      setGate({ gameId, play, step: 'checking' });
      const result = await prepareGameSave(gameId);
      if (turn.current !== mine) return;
      if (result.state === 'ready') finish(gameId, play);
      else if (result.state === 'unreachable') setGate({ gameId, play, step: 'unreachable' });
      else if (result.state === 'offer') {
        setGate({ gameId, play, step: 'offer', title: result.offer.title });
      } else setGate({ gameId, play, step: 'conflict', conflict: result.conflict, note });
    },
    [finish, prepareGameSave]
  );

  const pick = useCallback(
    async (side: 'here' | 'other') => {
      if (gate?.step !== 'conflict') return;
      const { gameId, play } = gate;
      const mine = ++turn.current;
      setGate({ gameId, play, step: 'checking' });
      const result = await resolveSaveConflict(gameId, side);
      if (turn.current !== mine) return;
      if (result === 'done') void check(gameId, play);
      else if (result === 'changed-again') void check(gameId, play, result);
      else setGate({ ...gate, note: result });
    },
    [check, gate, resolveSaveConflict]
  );

  const answerOffer = useCallback(
    (adopt: boolean) => {
      if (gate?.step !== 'offer') return;
      resolveGuestSaveOffer(gate.gameId, adopt);
      void check(gate.gameId, gate.play);
    },
    [check, gate, resolveGuestSaveOffer]
  );

  return {
    gate,
    check,
    close,
    pick,
    answerOffer,
    retry: () => gate && void check(gate.gameId, gate.play),
    playHere: () => gate && finish(gate.gameId, gate.play),
  };
}
