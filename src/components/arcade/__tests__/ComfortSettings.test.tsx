import { fireEvent, render, screen } from '@testing-library/react';
import {
  getPlayerSettings,
  resetPlayerSettingsCache,
} from '@/lib/playerSettings';
import { ComfortSettings } from '../ComfortSettings';

beforeEach(() => {
  localStorage.clear();
  resetPlayerSettingsCache();
});

const box = (name: string) => screen.getByRole('checkbox', { name });

it('keeps the shake choice when Reduce motion is turned on and off', () => {
  render(<ComfortSettings />);

  fireEvent.click(box('Reduce motion'));
  expect(box('Screen shake')).not.toBeChecked();
  expect(box('Screen shake')).toBeDisabled();

  fireEvent.click(box('Reduce motion'));
  expect(box('Screen shake')).toBeChecked();
  expect(getPlayerSettings().screenShake).toBe(1);
});

it('remembers every choice after a reload', () => {
  const { unmount } = render(<ComfortSettings />);
  for (const name of ['Screen shake', 'Bright flashes', 'High contrast']) {
    fireEvent.click(box(name));
  }
  unmount();
  resetPlayerSettingsCache();

  render(<ComfortSettings />);
  expect(box('Screen shake')).not.toBeChecked();
  expect(box('Bright flashes')).not.toBeChecked();
  expect(box('High contrast')).toBeChecked();
});
