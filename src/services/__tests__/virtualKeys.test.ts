// Gamepads and on-screen buttons send real key events; games must not be able
// to tell them from a keyboard.

import {
  DEFAULT_GAMEPAD,
  GamepadKeys,
  keyFor,
  pressKey,
  releaseAllKeys,
  releaseKey,
} from '../virtualKeys';

const seen: string[] = [];
const record = (e: KeyboardEvent) => seen.push(`${e.type}:${e.code}:${e.key}`);

beforeAll(() => {
  window.addEventListener('keydown', record);
  window.addEventListener('keyup', record);
});
beforeEach(() => {
  releaseAllKeys();
  seen.length = 0;
});

test('key names match what a keyboard sends', () => {
  expect(
    [
      'Space',
      'KeyX',
      'Digit3',
      'Numpad8',
      'ArrowUp',
      'Enter',
      'ShiftLeft',
      'ControlRight',
      'Comma',
      'Slash',
      'NumpadEnter',
    ].map(keyFor)
  ).toEqual([
    ' ',
    'x',
    '3',
    '8',
    'ArrowUp',
    'Enter',
    'Shift',
    'Control',
    ',',
    '/',
    'Enter',
  ]);
});

test('a key held by two sources releases once, with the last of them', () => {
  pressKey('Space');
  pressKey('Space');
  releaseKey('Space');
  expect(seen).toEqual(['keydown:Space: ']);
  releaseKey('Space');
  releaseKey('Space');
  expect(seen).toEqual(['keydown:Space: ', 'keyup:Space: ']);
});

test('a button already held when polling starts does not act', () => {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false }));
  Object.defineProperty(navigator, 'getGamepads', {
    configurable: true,
    value: () => [{ connected: true, buttons, axes: [0, 0] }],
  });
  const pad = new GamepadKeys();
  buttons[0].pressed = true;
  pad.poll();
  pad.poll();
  expect(seen).toEqual([]);
  buttons[0].pressed = false;
  pad.poll();
  buttons[0].pressed = true;
  pad.poll();
  pad.release();
  expect(seen).toEqual(['keydown:Space: ', 'keyup:Space: ']);
});

test('Start belongs to the shell, not to the game', () => {
  expect(DEFAULT_GAMEPAD[9]).toBeUndefined();
});
