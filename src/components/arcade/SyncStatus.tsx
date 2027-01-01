// ===== src/components/arcade/SyncStatus.tsx =====
'use client';

import { Button } from '@/components/ui/Button';
import { Icon, type IconName } from '@/components/ui/Icon';
import { Menu } from '@/components/ui/Menu';
import { formatSaveTime } from '@/lib/saveTime';
import type { SaveProblem, SaveStatus } from '@/services/GameSaveSync';
import type { SyncOutboxDiagnostics } from '@/services/SupabaseSyncOutbox';

interface SyncStatusProps {
  isOffline: boolean;
  /** Runs and purchases on their way to the account. */
  diagnostics: SyncOutboxDiagnostics;
  saves: SaveStatus;
  /** Saves cannot be swapped while a game may be using one. */
  inGame: boolean;
  onRetry: () => void;
  onChoose: (gameId: string) => void;
  onRestore: (gameId: string, keptAt: string) => void;
}

export type SaveLevel = 'saved' | 'saving' | 'unsaved';

const LEVELS: Record<SaveLevel, { label: string; icon: IconName; style: string }> = {
  saved: { label: 'Saved', icon: 'check', style: 'border-line bg-surface-2 text-ink-muted' },
  saving: { label: 'Saving', icon: 'cloud', style: 'border-line bg-surface-2 text-ink-muted' },
  unsaved: { label: 'Not saved yet', icon: 'alert', style: 'border-bad/40 bg-bad-dim text-bad' },
};

const PROBLEMS: Record<SaveProblem, string> = {
  unreachable: 'has not reached your account yet.',
  'too-large': 'is too big for your account, so it stays in this browser only.',
  unreadable: 'is damaged and cannot be sent.',
};

/** The one place that says whether progress has reached the account. */
export function SyncStatus({
  isOffline,
  diagnostics,
  saves,
  inGame,
  onRetry,
  onChoose,
  onRestore,
}: SyncStatusProps) {
  const { pendingCount, failedCount, onlyInMemory } = diagnostics;
  const waiting = pendingCount > 0 || saves.saving;
  const pageOnly = onlyInMemory || saves.problems.some(({ onDevice }) => !onDevice);
  const stuck =
    failedCount > 0 || pageOnly || saves.problems.length > 0 || saves.conflicts.length > 0;
  const level: SaveLevel =
    stuck || (isOffline && waiting) ? 'unsaved' : waiting ? 'saving' : 'saved';
  const { label, icon, style } = LEVELS[level];

  const lines: string[] = [];
  if (level === 'saved') lines.push('Your progress is in your account.');
  if (level === 'saving') {
    lines.push('Sending your latest progress to your account. You can keep playing.');
  }
  if (level === 'unsaved') {
    if (pageOnly) {
      lines.push(
        'This browser has no room to store your progress. Keep this page open until it says Saved.'
      );
    }
    if (isOffline) {
      lines.push('You are offline. This will be sent when you are connected again.');
    }
    if (pendingCount > 0) {
      lines.push(
        `${pendingCount} ${pendingCount === 1 ? 'update has' : 'updates have'} not reached your account yet.${
          onlyInMemory ? '' : ' Your runs and purchases are kept in this browser until then.'
        }`
      );
    }
    saves.problems.forEach(({ title, problem }) =>
      lines.push(`Your ${title} save ${PROBLEMS[problem]}`)
    );
  }

  return (
    <Menu
      ariaLabel={`Progress: ${label}`}
      testId="sync-status"
      triggerClassName={`h-9 px-2.5 text-xs ${style}`}
      label={
        <>
          <Icon name={icon} size={14} className={level === 'saving' ? 'animate-pulse' : undefined} />
          <span className="hidden sm:inline">{label}</span>
        </>
      }
    >
      {close => (
        <div className="max-h-[70vh] w-72 max-w-[calc(100vw-3rem)] space-y-3 overflow-y-auto p-2">
          <div className="text-sm font-semibold text-ink">{label}</div>
          {lines.map(line => (
            <p key={line} className="text-xs leading-relaxed text-ink-muted">
              {line}
            </p>
          ))}

          {saves.conflicts.map(({ gameId, title }) => (
            <div key={gameId} className="rounded-lg bg-surface-3 p-2.5">
              <p className="text-xs leading-relaxed text-ink">
                There are two copies of your {title} save.
                {inGame && ' You can choose between them back in the hub.'}
              </p>
              {!inGame && (
                <Button
                  block
                  size="sm"
                  variant="secondary"
                  className="mt-2"
                  onClick={() => {
                    close();
                    onChoose(gameId);
                  }}
                >
                  Choose
                </Button>
              )}
            </div>
          ))}

          {level === 'unsaved' && (
            <Button
              block
              size="sm"
              variant="secondary"
              disabled={isOffline}
              onClick={() => {
                close();
                onRetry();
              }}
            >
              Retry
            </Button>
          )}

          {!inGame && saves.copies.length > 0 && (
            <div className="border-t border-line pt-3">
              <div className="text-xs font-semibold text-ink">Copies kept in this browser</div>
              {saves.copies.map(copy => (
                <div key={`${copy.gameId}:${copy.keptAt}`} className="mt-2 rounded-lg bg-surface-3 p-2.5">
                  <div className="text-xs font-semibold text-ink">{copy.title}</div>
                  <p className="mt-0.5 text-xs leading-relaxed text-ink-muted">
                    {copy.label}, {formatSaveTime(copy.savedAt)}. {copy.progress}
                  </p>
                  <Button
                    block
                    size="sm"
                    variant="ghost"
                    className="mt-1"
                    aria-label={`Bring back this ${copy.title} save`}
                    onClick={() => {
                      close();
                      onRestore(copy.gameId, copy.keptAt);
                    }}
                  >
                    Bring it back
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </Menu>
  );
}
