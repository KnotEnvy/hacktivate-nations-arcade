'use client';

import { useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { useMovingPreviews } from './GamePreview';

/** One pause button for a page of loops: moving pictures must be stoppable. */
export function usePreviewMotion() {
  const moving = useMovingPreviews();
  const [paused, setPaused] = useState(false);
  return {
    motion: !moving ? ('still' as const) : paused ? ('hold' as const) : ('play' as const),
    toggle: moving ? (
      <button
        type="button"
        onClick={() => setPaused(value => !value)}
        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-semibold text-ink-muted underline-offset-4 hover:text-ink hover:underline"
      >
        <Icon name={paused ? 'play' : 'pause'} size={12} />
        {paused ? 'Play previews' : 'Pause previews'}
      </button>
    ) : null,
  };
}
