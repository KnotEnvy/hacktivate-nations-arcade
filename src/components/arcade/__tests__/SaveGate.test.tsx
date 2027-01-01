import { act, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { useSaveGate } from '@/hooks/useSaveGate';
import type { ChoiceResult, PrepareResult, SaveConflict } from '@/services/GameSaveSync';
import { SaveGate } from '../SaveGate';

const conflict: SaveConflict = {
  gameId: 'dungeon-crawl',
  title: 'Dungeon Crawl',
  here: { label: 'In this browser', savedAt: '2026-05-01T10:00:00.000Z', progress: 'Fighter level 9' },
  other: { label: 'In your account', savedAt: null, progress: 'Fighter level 2' },
};

function Harness(props: Omit<Parameters<typeof useSaveGate>[0], 'ownerId'>) {
  const gate = useSaveGate({ ownerId: 'u1', ...props });
  return (
    <>
      <button onClick={() => void gate.check('dungeon-crawl')}>Open game</button>
      {gate.gate && (
        <SaveGate
          gate={gate.gate}
          onClose={gate.close}
          onRetry={gate.retry}
          onPlayHere={gate.playHere}
          onAnswerOffer={gate.answerOffer}
          onPick={side => void gate.pick(side)}
        />
      )}
    </>
  );
}

const setup = (answers: PrepareResult[], choices: ChoiceResult[] = []) => {
  const props = {
    prepareGameSave: jest.fn(async () => answers.shift() ?? { state: 'ready' as const }),
    resolveSaveConflict: jest.fn(async () => choices.shift() ?? ('done' as const)),
    resolveGuestSaveOffer: jest.fn(),
    onReady: jest.fn(),
  };
  render(<Harness {...props} />);
  return props;
};
const press = (name: string | RegExp) =>
  act(async () => {
    fireEvent.click(screen.getByRole('button', { name }));
  });

describe('SaveGate', () => {
  test('a failed read is explained, and the game waits for the player', async () => {
    const { onReady } = setup([{ state: 'unreachable' }, { state: 'unreachable' }]);
    await press('Open game');
    expect(screen.getByText('Your saved game could not be checked')).toBeInTheDocument();
    expect(onReady).not.toHaveBeenCalled();
    await press('Retry');
    await press('Play in this browser');
    expect(onReady).toHaveBeenCalledWith('dungeon-crawl');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  test('two copies: shows the date and progress of each, then opens the pick', async () => {
    const { onReady, resolveSaveConflict } = setup([{ state: 'conflict', conflict }]);
    await press('Open game');
    expect(screen.getByText('Fighter level 9')).toBeInTheDocument();
    expect(screen.getByText('Fighter level 2')).toBeInTheDocument();
    expect(screen.getByText(/2026/)).toBeInTheDocument();
    expect(screen.getByText('Date not known')).toBeInTheDocument();
    await press('Use this one: In your account');
    expect(resolveSaveConflict).toHaveBeenCalledWith('dungeon-crawl', 'other');
    expect(onReady).toHaveBeenCalledTimes(1);
  });

  test('a save that changed while the player was choosing is shown again', async () => {
    const { onReady } = setup(
      [
        { state: 'conflict', conflict },
        { state: 'conflict', conflict },
      ],
      ['changed-again', 'no-space']
    );
    await press('Open game');
    await press('Use this one: In this browser');
    expect(screen.getByRole('alert')).toHaveTextContent('changed again');
    await press('Use this one: In this browser');
    expect(screen.getByRole('alert')).toHaveTextContent('no room left');
    expect(onReady).not.toHaveBeenCalled();
  });

  test('an answer that comes after an account switch opens nothing', async () => {
    let answer: (result: PrepareResult) => void = () => {};
    const props = {
      prepareGameSave: () => new Promise<PrepareResult>(resolve => (answer = resolve)),
      resolveSaveConflict: jest.fn(),
      resolveGuestSaveOffer: jest.fn(),
      onReady: jest.fn(),
    };
    const hook = renderHook(({ ownerId }) => useSaveGate({ ownerId, ...props }), {
      initialProps: { ownerId: 'a' },
    });
    act(() => void hook.result.current.check('dungeon-crawl'));
    hook.rerender({ ownerId: 'b' });
    await act(async () => answer({ state: 'ready' }));
    expect(props.onReady).not.toHaveBeenCalled();
    expect(hook.result.current.gate).toBeNull();
  });
});
