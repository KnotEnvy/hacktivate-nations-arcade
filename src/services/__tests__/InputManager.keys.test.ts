// Which key and touch events reach a game.

import { InputManager } from '../InputManager';

const key = (
  target: Element,
  code: string,
  init: KeyboardEventInit = {},
  type = 'keydown'
) => {
  const event = new KeyboardEvent(type, {
    code,
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
};

let canvas: HTMLCanvasElement;
let button: HTMLButtonElement;
let input: InputManager;

beforeEach(() => {
  canvas = document.createElement('canvas');
  button = document.createElement('button');
  document.body.append(canvas, button);
  input = new InputManager();
  input.init(canvas);
});
afterEach(() => {
  input.destroy();
  document.body.innerHTML = '';
});

test('Space on a focused button is left to the button', () => {
  const heard = jest.fn();
  window.addEventListener('keydown', heard);
  const event = key(button, 'Space');
  window.removeEventListener('keydown', heard);
  expect(input.isKeyPressed('Space')).toBe(false);
  expect(event.defaultPrevented).toBe(false);
  expect(heard).not.toHaveBeenCalled();
});

test('arrows still steer while a button has focus', () => {
  key(button, 'ArrowLeft');
  expect(input.isLeftPressed()).toBe(true);
});

test('auto-repeat of a key held before the run is not a press', () => {
  input.setActive(false);
  key(canvas, 'Enter');
  input.setActive(true);
  const repeat = key(canvas, 'Enter', { repeat: true });
  expect(input.isKeyPressed('Enter')).toBe(false);
  expect(repeat.defaultPrevented).toBe(true);
  key(canvas, 'Enter', {}, 'keyup');
  key(canvas, 'Enter');
  expect(input.isKeyPressed('Enter')).toBe(true);
});

test('only fingers that began on the canvas count', () => {
  const touch = { identifier: 1, clientX: 5, clientY: 6 };
  const event = new Event('touchstart', { cancelable: true });
  Object.assign(event, {
    touches: [{ identifier: 0, clientX: 900, clientY: 900 }, touch],
    targetTouches: [touch],
  });
  canvas.dispatchEvent(event);
  expect(input.getTouches().map(t => t.id)).toEqual([1]);
});

test('a click lands where it happened without a move first', () => {
  canvas.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 400, height: 300 }) as DOMRect;
  canvas.width = 800;
  canvas.height = 600;
  canvas.dispatchEvent(
    new MouseEvent('mousedown', { clientX: 100, clientY: 150, button: 0 })
  );
  expect(input.getMousePosition()).toEqual({ x: 200, y: 300 });
});
