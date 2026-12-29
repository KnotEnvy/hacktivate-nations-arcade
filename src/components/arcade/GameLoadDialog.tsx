// ===== src/components/arcade/GameLoadDialog.tsx =====
'use client';

// Between pressing Play and the game appearing: say it is loading, and if it
// will not load, offer another go.

import { useEffect, useState } from 'react';
import { AccessibleDialog } from '@/components/ui/AccessibleDialog';
import { Button } from '@/components/ui/Button';

/** A game already on hand appears before this, so nothing flashes. */
const APPEAR_AFTER_MS = 250;

export function GameLoadDialog({
  title,
  failed,
  onRetry,
  onCancel,
}: {
  title: string;
  failed: boolean;
  onRetry: () => void;
  onCancel: () => void;
}) {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setShown(true), APPEAR_AFTER_MS);
    return () => window.clearTimeout(timer);
  }, []);
  if (!shown && !failed) return null;

  return (
    <AccessibleDialog
      // A new dialog, so that focus lands on Try again when loading fails.
      key={failed ? 'failed' : 'loading'}
      titleId="game-load-title"
      testId="game-load"
      onClose={onCancel}
      className="w-full max-w-sm rounded-panel border border-line bg-surface p-6 text-center shadow-pop"
    >
      {failed ? (
        <div role="alert">
          <h2 id="game-load-title" className="text-lg font-bold text-ink">
            {title} didn&rsquo;t load
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-ink-muted">
            Check your connection and try again. Nothing was lost.
          </p>
          <div className="mt-5 flex justify-center gap-2">
            <Button onClick={onRetry}>Try again</Button>
            <Button variant="ghost" onClick={onCancel}>
              Back
            </Button>
          </div>
        </div>
      ) : (
        <div role="status">
          <div className="loading-spinner mx-auto mb-4 h-10 w-10" />
          <h2 id="game-load-title" className="text-base font-bold text-ink">
            Loading {title}…
          </h2>
          <Button className="mt-4" variant="ghost" size="sm" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      )}
    </AccessibleDialog>
  );
}
