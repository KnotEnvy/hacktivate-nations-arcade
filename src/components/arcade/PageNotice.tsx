'use client';

// Something the hub has to tell the player once. It sits in the page, so it
// never lies over a button the way a pop-up can.

import { Icon } from '@/components/ui/Icon';

export function PageNotice({
  title,
  children,
  good,
  testId,
  onDismiss,
}: {
  title: string;
  children: string;
  /** Something arrived, rather than something to know. */
  good?: boolean;
  testId: string;
  onDismiss: () => void;
}) {
  return (
    <div
      role="status"
      data-testid={testId}
      className={`flex items-start gap-2 rounded-control border px-4 py-3 text-sm leading-relaxed ${
        good ? 'border-good/30 bg-good-dim' : 'border-line bg-surface'
      }`}
    >
      <p className="min-w-0 flex-1 text-ink-muted">
        <span className="font-semibold text-ink">{title}</span> {children}
      </p>
      <button
        type="button"
        aria-label="Dismiss"
        onClick={onDismiss}
        className="-my-1 -mr-2 rounded-lg p-2 text-ink-faint transition-colors hover:text-ink"
      >
        <Icon name="close" size={14} />
      </button>
    </div>
  );
}
