// A press shorter than a frame still reaches the game, exactly once.

import { PressTracker } from '@/games/shared/input/PressTracker';
import { pressKey, releaseAllKeys, releaseKey } from '@/services/virtualKeys';
import { InputManager } from '../InputManager';

let canvas: HTMLCanvasElement;
let input: InputManager;
let tracker: PressTracker;

beforeEach(() => {
  canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 600;
  canvas.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 400, height: 300 }) as DOMRect;
  document.body.append(canvas);
  input = new InputManager();
  input.init(canvas);
  tracker = new PressTracker();
});
afterEach(() => {
  releaseAllKeys();
  input.destroy();
  document.body.innerHTML = '';
});

const key = (type: string, code = 'Space', init: KeyboardEventInit = {}) =>
  document.body.dispatchEvent(
    new KeyboardEvent(type, { code, bubbles: true, cancelable: true, ...init })
  );
const tapKey = (code = 'Space') => {
  key('keydown', code);
  key('keyup', code);
};
const mouse = (type: string, x: number, y: number, target: Node = canvas) =>
  target.dispatchEvent(
    new MouseEvent(type, { clientX: x, clientY: y, bubbles: true, button: 0 })
  );
const click = (x: number, y: number) => {
  mouse('mousedown', x, y);
  mouse('mouseup', x, y);
};

type Finger = [id: number, x: number, y: number];
const touchList = (fingers: Finger[]) =>
  fingers.map(([identifier, clientX, clientY]) => ({
    identifier,
    clientX,
    clientY,
  }));
const touch = (type: string, changed: Finger[], on: Finger[] = []) => {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.assign(event, {
    changedTouches: touchList(changed),
    targetTouches: touchList(
      type === 'touchstart' ? [...on, ...changed] : on
    ),
  });
  canvas.dispatchEvent(event);
};
const tap = (id: number, x: number, y: number) => {
  touch('touchstart', [[id, x, y]]);
  touch('touchend', [[id, x, y]]);
};

/** One game update, as the run loop does it. */
function frame(dt = 1 / 60) {
  tracker.update(input, ['Space', 'ArrowLeft'], dt);
  const seen = {
    key: tracker.justPressed('Space'),
    down: tracker.pointerJustPressed(),
    tapped: tracker.tapped(),
    at: tracker.pointerPosition(),
    fingers: input.getTouches().length,
  };
  input.endFrame();
  return seen;
}
const frames = (count: number, dt?: number) =>
  Array.from({ length: count }, () => frame(dt));
const count = (seen: ReturnType<typeof frame>[], what: 'key' | 'down' | 'tapped') =>
  seen.filter(s => s[what]).length;

describe.each([30, 60])('at %i Hz', hz => {
  const dt = 1 / hz;

  test('a key pressed and released between frames is one press', () => {
    frame(dt);
    tapKey();
    const seen = frames(4, dt);
    expect(seen.map(s => s.key)).toEqual([true, false, false, false]);
    expect(input.isKeyPressed('Space')).toBe(false);
  });

  test('a 0 ms click and a 0 ms tap each register once, where they happened', () => {
    frame(dt);
    click(100, 50);
    mouse('mousemove', 300, 200);
    const clicked = frames(4, dt);
    expect(count(clicked, 'down')).toBe(1);
    expect(count(clicked, 'tapped')).toBe(1);
    expect(clicked[0].at).toEqual({ x: 200, y: 100 });
    expect(clicked[1]).toMatchObject({ tapped: true, at: { x: 200, y: 100 } });

    tap(1, 20, 30);
    const tapped = frames(4, dt);
    expect(count(tapped, 'tapped')).toBe(1);
    expect(tapped[0].at).toEqual({ x: 40, y: 60 });
  });

  test('two presses inside one frame read as two, one after the other', () => {
    frame(dt);
    tapKey();
    tapKey();
    expect(frames(5, dt).map(s => s.key)).toEqual([
      true,
      false,
      true,
      false,
      false,
    ]);
    click(10, 10);
    click(90, 90);
    const seen = frames(5, dt);
    expect(seen.filter(s => s.tapped).map(s => s.at)).toEqual([
      { x: 20, y: 20 },
      { x: 180, y: 180 },
    ]);
    tap(1, 10, 10);
    tap(2, 90, 90);
    expect(count(frames(5, dt), 'tapped')).toBe(2);
  });

  test('release and press again within a frame is a new press', () => {
    key('keydown');
    expect(frame(dt).key).toBe(true);
    key('keyup');
    key('keydown');
    expect(frames(3, dt).map(s => s.key)).toEqual([false, true, false]);
  });
});

test('a held key stays down, and its repeat does not press again', () => {
  key('keydown');
  const seen = [frame()];
  key('keydown', 'Space', { repeat: true });
  seen.push(frame(), frame());
  expect(count(seen, 'key')).toBe(1);
  expect(input.isKeyPressed('Space')).toBe(true);
});

test('two fingers at once are both seen, and lifting one leaves the other', () => {
  touch('touchstart', [[1, 10, 10]]);
  touch('touchstart', [[2, 50, 50]], [[1, 10, 10]]);
  expect(frame().fingers).toBe(2);
  touch('touchend', [[2, 50, 50]], [[1, 10, 10]]);
  expect(input.getTouches().map(t => t.id)).toEqual([1]);
  // A quick second finger shows beside the one still down.
  touch('touchstart', [[3, 70, 70]], [[1, 10, 10]]);
  touch('touchend', [[3, 70, 70]], [[1, 10, 10]]);
  expect(input.getTouches().map(t => t.id)).toEqual([1, 3]);
  input.endFrame();
  expect(input.getTouches().map(t => t.id)).toEqual([1]);
});

test('a drag that leaves the canvas is followed and then released', () => {
  mouse('mousedown', 100, 100);
  frame();
  mouse('mousemove', 450, 100, document.body);
  expect(input.getMousePosition()).toEqual({ x: 900, y: 200 });
  mouse('mouseup', 460, 100, document.body);
  expect(frame()).toMatchObject({ tapped: false });
  expect(input.isMousePressed()).toBe(false);

  touch('touchstart', [[1, 100, 100]]);
  frame();
  touch('touchmove', [[1, -40, 100]], [[1, -40, 100]]);
  expect(input.getTouches()[0]).toEqual({ id: 1, x: -80, y: 200 });
  touch('touchend', [[1, -40, 100]]);
  expect(input.getTouches()).toEqual([]);
});

test('a cancelled touch does not fire', () => {
  frame();
  touch('touchstart', [[1, 10, 10]]);
  touch('touchcancel', [[1, 10, 10]]);
  expect(count(frames(3), 'down')).toBe(0);

  touch('touchstart', [[2, 10, 10]]);
  frame();
  touch('touchcancel', [[2, 10, 10]]);
  expect(input.getTouches()).toEqual([]);
});

test.each([
  ['focus is lost', () => window.dispatchEvent(new Event('blur'))],
  ['the run stops', () => input.setActive(false)],
  ['releaseAll is called', () => input.releaseAll()],
])('%s: held and held-over presses are gone at once', (_, stop) => {
  key('keydown', 'ArrowLeft');
  mouse('mousedown', 10, 10);
  tapKey();
  tap(1, 20, 20);
  stop();
  expect(input.isKeyPressed('ArrowLeft')).toBe(false);
  expect(input.isKeyPressed('Space')).toBe(false);
  expect(input.isMousePressed()).toBe(false);
  expect(input.getTouches()).toEqual([]);
  input.setActive(true);
  expect(count(frames(3), 'down')).toBe(0);
});

test('nothing pressed while a run is stopped reaches the next one', () => {
  input.setActive(false);
  tapKey();
  click(10, 10);
  tap(1, 10, 10);
  // Still held as the next run starts: its repeats are not a fresh press.
  key('keydown', 'Space');
  input.setActive(true);
  key('keydown', 'Space', { repeat: true });
  const seen = frames(3);
  expect(count(seen, 'key')).toBe(0);
  expect(count(seen, 'down')).toBe(0);
});

test('the touch pad gets the same promise', () => {
  pressKey('Space');
  releaseKey('Space');
  pressKey('Space');
  releaseKey('Space');
  expect(frames(4).map(s => s.key)).toEqual([true, false, true, false]);
});

test('a game with its own event queue is not held over for', () => {
  input.setLatching(false);
  tapKey();
  click(10, 10);
  tap(1, 10, 10);
  expect(input.isKeyPressed('Space')).toBe(false);
  expect(input.isMousePressed()).toBe(false);
  expect(input.getTouches()).toEqual([]);
});
