import {
  getPlayerSettings,
  onPlayerSettingsChange,
  resetPlayerSettingsCache,
  updatePlayerSettings,
} from '../playerSettings';

const stored = () =>
  JSON.parse(localStorage.getItem('hacktivate-player-settings') ?? '{}');
const preferReducedMotion = (matches: boolean) => {
  window.matchMedia = jest.fn(() => ({ matches })) as unknown as
    typeof window.matchMedia;
  resetPlayerSettingsCache();
};

beforeEach(() => preferReducedMotion(false));

test('only choices are remembered, so the system preference still applies', () => {
  updatePlayerSettings({ highContrast: true });
  expect(stored()).toEqual({ highContrast: true });
  preferReducedMotion(true);
  expect(getPlayerSettings()).toMatchObject({
    highContrast: true,
    reducedMotion: true,
    flashes: false,
    screenShake: 0,
  });
});

test('reduced motion silences shake without forgetting the choice', () => {
  updatePlayerSettings({ screenShake: 0.5 });
  updatePlayerSettings({ reducedMotion: true });
  expect(getPlayerSettings().screenShake).toBe(0);
  updatePlayerSettings({ reducedMotion: false });
  expect(getPlayerSettings().screenShake).toBe(0.5);
});

test('damaged storage falls back to defaults, and listeners hear changes', () => {
  localStorage.setItem('hacktivate-player-settings', '{oops');
  resetPlayerSettingsCache();
  expect(getPlayerSettings().flashes).toBe(true);
  const heard = jest.fn();
  const off = onPlayerSettingsChange(heard);
  updatePlayerSettings({ flashes: false });
  off();
  updatePlayerSettings({ flashes: true });
  expect(heard).toHaveBeenCalledTimes(1);
});
