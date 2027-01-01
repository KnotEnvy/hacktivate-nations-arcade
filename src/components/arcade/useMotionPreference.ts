'use client';

import { useEffect } from 'react';
import { getPlayerSettings, onPlayerSettingsChange } from '@/lib/playerSettings';

/** Carries the in-game "Reduce motion" choice over to the page's own CSS. */
export function useMotionPreference(): void {
  useEffect(() => {
    const apply = () => {
      document.documentElement.toggleAttribute(
        'data-reduce-motion',
        getPlayerSettings().reducedMotion
      );
    };
    apply();
    return onPlayerSettingsChange(apply);
  }, []);
}
