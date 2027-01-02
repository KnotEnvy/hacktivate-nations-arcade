'use client';

import { useCallback, useRef, type MouseEvent, type RefObject } from 'react';
import type { SoundName } from '@/services/AudioManager';

/**
 * The menus' sounds, through the player's own audio manager and so at their
 * own sound settings. `play` is one click for one press, however many handlers
 * the press passes through. `onPress` goes on the page's root so that every
 * button is heard. It is `quiet` in a run, which has its game's sounds, and in
 * the sound panel, which plays its own.
 */
export function usePressSound(
  manager: RefObject<{
    playSound: (name: SoundName) => void;
    isReady?: () => boolean;
  } | null>,
  quiet: boolean
) {
  const last = useRef(0);
  const play = useCallback(
    (name: SoundName) => {
      // A press before there is any audio is silent, so it must not use up the
      // one click that follows when the audio starts.
      if (!manager.current || manager.current.isReady?.() === false) return;
      if (name === 'click') {
        const now = Date.now();
        if (now - last.current < 120) return;
        last.current = now;
      }
      manager.current.playSound(name);
    },
    [manager]
  );
  const onPress = useCallback(
    (event: MouseEvent<HTMLElement>) => {
      if (quiet) return;
      const pressed = (event.target as HTMLElement).closest?.(
        'button, a[href], [role="menuitem"], summary'
      );
      if (pressed && !(pressed as HTMLButtonElement).disabled) play('click');
    },
    [play, quiet]
  );
  return { play, onPress };
}
