// ===== src/components/arcade/SaveGate.tsx =====
'use client';

import type { ReactNode } from 'react';
import { AccessibleDialog } from '@/components/ui/AccessibleDialog';
import { Button } from '@/components/ui/Button';
import type { SaveGateState } from '@/hooks/useSaveGate';
import { formatSaveTime } from '@/lib/saveTime';
import type { SaveCopy } from '@/services/GameSaveSync';

interface SaveGateProps {
  gate: SaveGateState;
  onClose: () => void;
  onRetry: () => void;
  onPlayHere: () => void;
  onAnswerOffer: (adopt: boolean) => void;
  onPick: (side: 'here' | 'other') => void;
}

const NOTES = {
  'changed-again': 'The save changed again just now. Please look at both copies once more.',
  unreachable: 'Your account could not be reached. Nothing was changed.',
  'no-space':
    'This browser has no room left to keep the other copy, so nothing was changed. Free some space and try again.',
};

function CopyCard({ copy, onPick }: { copy: SaveCopy; onPick: () => void }) {
  return (
    <div className="flex flex-1 flex-col rounded-control border border-line bg-surface-2 p-4">
      <div className="text-sm font-semibold text-ink">{copy.label}</div>
      <div className="mt-1 text-xs text-ink-faint">{formatSaveTime(copy.savedAt)}</div>
      <p className="mb-4 mt-2 text-sm leading-relaxed text-ink-muted">{copy.progress}</p>
      <Button
        block
        variant="secondary"
        className="mt-auto"
        aria-label={`Use this one: ${copy.label}`}
        onClick={onPick}
      >
        Use this one
      </Button>
    </div>
  );
}

/** Asks what to do about a save before the game reads it. */
export function SaveGate({
  gate,
  onClose,
  onRetry,
  onPlayHere,
  onAnswerOffer,
  onPick,
}: SaveGateProps) {
  let title: string;
  let body: ReactNode;

  if (gate.step === 'checking') {
    title = 'Checking your save';
    body = (
      <>
        <div className="mt-4 flex items-center gap-3 text-sm text-ink-muted" role="status">
          <span className="loading-spinner h-5 w-5" />
          Getting the latest copy from your account.
        </div>
        <Button className="mt-6" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
      </>
    );
  } else if (gate.step === 'unreachable') {
    title = 'Your saved game could not be checked';
    body = (
      <>
        <p className="mt-2 text-sm leading-relaxed text-ink-muted">
          Your account did not answer, so there may be newer progress in it than on this
          device. You can try again, or play with what is on this device. If the two turn
          out to differ, both are kept and you choose.
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button onClick={onRetry}>Retry</Button>
          {gate.play && (
            <Button variant="secondary" onClick={onPlayHere}>
              Play on this device
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            Back
          </Button>
        </div>
      </>
    );
  } else if (gate.step === 'offer') {
    title = `${gate.title} progress found in this browser`;
    body = (
      <>
        <p className="mt-2 text-sm leading-relaxed text-ink-muted">
          It was saved without an account. Bring it into yours, or start fresh and leave it
          where it is?
        </p>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => onAnswerOffer(true)}>
            Bring it with me
          </Button>
          <Button variant="secondary" onClick={() => onAnswerOffer(false)}>
            Leave it
          </Button>
        </div>
      </>
    );
  } else {
    const { conflict, note } = gate;
    title = `Two copies of your ${conflict.title} save`;
    body = (
      <>
        <p className="mt-2 text-sm leading-relaxed text-ink-muted">
          Both have progress the other does not. Pick the one to go on with. The other is
          kept, and you can bring it back from the save status at the top.
        </p>
        {note && (
          <p role="alert" className="mt-3 rounded-control bg-bad-dim px-3 py-2 text-sm text-bad">
            {NOTES[note]}
          </p>
        )}
        <div className="mt-5 flex flex-col gap-3 sm:flex-row">
          <CopyCard copy={conflict.here} onPick={() => onPick('here')} />
          <CopyCard copy={conflict.other} onPick={() => onPick('other')} />
        </div>
        <Button className="mt-4" variant="ghost" onClick={onClose}>
          Decide later
        </Button>
      </>
    );
  }

  return (
    <AccessibleDialog
      key={gate.step}
      titleId="save-gate-title"
      testId="save-gate"
      onClose={onClose}
      // Most checks are over before this would be worth showing.
      overlayClassName={gate.step === 'checking' ? 'appear-late' : ''}
      className={`max-h-full w-full overflow-y-auto rounded-panel border border-line bg-surface p-6 shadow-pop ${
        gate.step === 'conflict' ? 'max-w-2xl' : 'max-w-md'
      }`}
    >
      <h2 id="save-gate-title" className="text-xl font-bold text-ink">
        {title}
      </h2>
      {body}
    </AccessibleDialog>
  );
}
