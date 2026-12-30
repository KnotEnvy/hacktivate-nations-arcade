import { fireEvent, render, screen } from '@testing-library/react';
import { EMPTY_SAVE_STATUS, type SaveStatus } from '@/services/GameSaveSync';
import type { SyncOutboxDiagnostics } from '@/services/SupabaseSyncOutbox';
import { SyncStatus } from '../SyncStatus';

const idle: SyncOutboxDiagnostics = {
  pendingCount: 0,
  failedCount: 0,
  highestRetryCount: 0,
  lastError: null,
  lastErrorAt: null,
  onlyInMemory: false,
};

const show = (
  diagnostics: Partial<SyncOutboxDiagnostics> = {},
  saves: Partial<SaveStatus> = {},
  extra: { isOffline?: boolean; inGame?: boolean } = {}
) => {
  const handlers = { onRetry: jest.fn(), onChoose: jest.fn(), onRestore: jest.fn() };
  render(
    <SyncStatus
      isOffline={false}
      inGame={false}
      diagnostics={{ ...idle, ...diagnostics }}
      saves={{ ...EMPTY_SAVE_STATUS, ...saves }}
      {...extra}
      {...handlers}
    />
  );
  fireEvent.click(screen.getByTestId('sync-status'));
  return handlers;
};
const label = () => screen.getByTestId('sync-status').getAttribute('aria-label');
const problem = { gameId: 'bubble', title: 'Bubble Pop', problem: 'unreachable' as const };

describe('SyncStatus', () => {
  test('saved, and saving', () => {
    show();
    expect(label()).toBe('Progress: Saved');
    expect(screen.queryByText('Retry')).toBeNull();
  });

  test('saving while something is on its way', () => {
    show({ pendingCount: 1 });
    expect(label()).toBe('Progress: Saving');
  });

  test('not saved yet: offers Retry and never the raw error', () => {
    const { onRetry } = show({
      pendingCount: 1,
      failedCount: 1,
      lastError: 'PGRST202: function not found',
    });
    expect(label()).toBe('Progress: Not saved yet');
    expect(screen.queryByText(/PGRST202/)).toBeNull();
    fireEvent.click(screen.getByText('Retry'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  test('offline with something waiting is not "saving"', () => {
    show({ pendingCount: 1 }, {}, { isOffline: true });
    expect(label()).toBe('Progress: Not saved yet');
  });

  test('warns when only the open page has the progress', () => {
    show({}, { problems: [{ ...problem, onDevice: false }] });
    expect(screen.getByText(/Keep this page open/)).toBeInTheDocument();
    expect(screen.getByText(/Bubble Pop save has not reached your account/)).toBeInTheDocument();
  });

  test('two copies and kept copies can be reached from the hub, not from a game', () => {
    const copy = { label: 'In this browser', savedAt: null, progress: 'Level 3' };
    const saves = {
      conflicts: [{ gameId: 'bubble', title: 'Bubble Pop', here: copy, other: copy }],
      copies: [{ ...copy, gameId: 'space', title: 'Space', keptAt: 'k1' }],
    };
    const { onChoose } = show({}, saves);
    fireEvent.click(screen.getByText('Choose'));
    expect(onChoose).toHaveBeenCalledWith('bubble');
    fireEvent.click(screen.getByTestId('sync-status'));
    expect(screen.getByText('Bring it back')).toBeInTheDocument();
  });

  test('in a game nothing is swapped', () => {
    const copy = { label: 'x', savedAt: null, progress: 'Level 3' };
    show(
      {},
      {
        conflicts: [{ gameId: 'bubble', title: 'Bubble Pop', here: copy, other: copy }],
        copies: [{ ...copy, gameId: 'space', title: 'Space', keptAt: 'k1' }],
      },
      { inGame: true }
    );
    expect(screen.queryByText('Choose')).toBeNull();
    expect(screen.queryByText('Bring it back')).toBeNull();
  });
});
