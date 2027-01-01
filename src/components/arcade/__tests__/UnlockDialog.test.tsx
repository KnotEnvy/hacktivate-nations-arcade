import { fireEvent, render, screen } from '@testing-library/react';
import { UnlockDialog } from '../UnlockDialog';
import { getTierUnlockCost } from '@/lib/unlocks';

describe('UnlockDialog', () => {
  const price = getTierUnlockCost(2);

  it('takes the coins only when asked to, and says what the shelf costs', () => {
    const onConfirm = jest.fn();
    render(
      <UnlockDialog
        request={{ kind: 'tier', tier: 2 }}
        coins={price}
        onConfirm={onConfirm}
        onClose={() => {}}
      />
    );

    expect(screen.getByRole('dialog')).toHaveTextContent(`${price.toLocaleString()} coins`);
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('unlock-confirm'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it('will not confirm with too few coins, and says how many there are', () => {
    const onConfirm = jest.fn();
    const onClose = jest.fn();
    render(
      <UnlockDialog
        request={{ kind: 'tier', tier: 2 }}
        coins={price - 1}
        onConfirm={onConfirm}
        onClose={onClose}
      />
    );

    expect(screen.getByTestId('unlock-confirm')).toBeDisabled();
    expect(screen.getByRole('dialog')).toHaveTextContent(
      `You have ${(price - 1).toLocaleString()} coins.`
    );
    fireEvent.click(screen.getByTestId('unlock-confirm'));
    expect(onConfirm).not.toHaveBeenCalled();
    // The way out still works, and is where focus starts.
    expect(screen.getByRole('button', { name: 'Not now' })).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
