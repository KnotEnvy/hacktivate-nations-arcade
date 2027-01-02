import { fireEvent, render, screen } from '@testing-library/react';
import { AccessibleDialog } from '../AccessibleDialog';

describe('AccessibleDialog', () => {
  it('exposes modal semantics, closes with Escape, and restores focus', () => {
    const onClose = jest.fn();
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    trigger.focus();

    const { unmount } = render(
      <AccessibleDialog titleId="dialog-title" onClose={onClose}>
        <h2 id="dialog-title">Settings</h2>
        <button type="button">First action</button>
      </AccessibleDialog>
    );

    const dialog = screen.getByRole('dialog', { name: 'Settings' });
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    expect(screen.getByRole('button', { name: 'First action' })).toHaveFocus();

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    unmount();
    expect(trigger).toHaveFocus();
    trigger.remove();
  });

  it('closes on a press outside, and the press does not take focus for itself', () => {
    const onClose = jest.fn();
    render(
      <AccessibleDialog titleId="dialog-title" testId="shade" onClose={onClose}>
        <h2 id="dialog-title">Settings</h2>
      </AccessibleDialog>
    );

    // False: the press was stopped from doing what a press does.
    expect(fireEvent.mouseDown(screen.getByTestId('shade'))).toBe(false);
    expect(onClose).toHaveBeenCalledTimes(1);
    // A press inside is left alone.
    expect(fireEvent.mouseDown(screen.getByRole('dialog'))).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('restores focus even when a field inside asked for it first', () => {
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    trigger.focus();

    const { unmount } = render(
      <AccessibleDialog titleId="dialog-title" onClose={() => {}}>
        <h2 id="dialog-title">Sign in</h2>
        <input autoFocus aria-label="Email" />
      </AccessibleDialog>
    );

    unmount();
    expect(trigger).toHaveFocus();
    trigger.remove();
  });
});
