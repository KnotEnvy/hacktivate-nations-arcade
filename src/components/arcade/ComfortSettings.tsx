'use client';

import { useEffect, useState } from 'react';
import {
  getPlayerSettings,
  onPlayerSettingsChange,
  updatePlayerSettings,
} from '@/lib/playerSettings';

/** Motion, shake, flash and contrast choices. Applies to every game. */
export function ComfortSettings() {
  const [settings, setSettings] = useState(getPlayerSettings);
  useEffect(
    () => onPlayerSettingsChange(() => setSettings({ ...getPlayerSettings() })),
    []
  );

  const rows = [
    [
      'Reduce motion',
      settings.reducedMotion,
      // Shake reads as off while this is on, and the player's own shake choice
      // is still there when it is turned off again.
      (on: boolean) => ({ reducedMotion: on }),
    ],
    [
      'Screen shake',
      settings.screenShake > 0,
      (on: boolean) => ({ screenShake: on ? 1 : 0 }),
    ],
    ['Bright flashes', settings.flashes, (on: boolean) => ({ flashes: on })],
    [
      'High contrast',
      settings.highContrast,
      (on: boolean) => ({ highContrast: on }),
    ],
  ] as const;

  return (
    <fieldset className="grid grid-cols-2 gap-x-4 gap-y-1 text-left text-xs text-ink-muted">
      <legend className="sr-only">Comfort settings</legend>
      {rows.map(([label, checked, patch]) => (
        <label
          key={label}
          className="flex min-h-8 cursor-pointer items-center gap-2"
        >
          <input
            type="checkbox"
            className="h-4 w-4 accent-brand"
            checked={checked}
            disabled={label === 'Screen shake' && settings.reducedMotion}
            onChange={e => updatePlayerSettings(patch(e.target.checked))}
          />
          {label}
        </label>
      ))}
    </fieldset>
  );
}
