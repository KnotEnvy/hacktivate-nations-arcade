import { renderHook } from '@testing-library/react';
import { useRunControls, type RunState } from '../useRunControls';

jest.mock('@/games/definitions', () => ({
  getGameDefinition: () => null,
}));

const shell = document.createElement('div');
const canvas = document.createElement('canvas');
const button = document.createElement('button');
const outside = document.createElement('button');
shell.append(canvas, button);
document.body.append(shell, outside);

/** What a game listening for keys would receive. */
let heard: string[] = [];
const listen = (e: KeyboardEvent) => heard.push(`${e.type}:${e.code}`);

const key = (
  target: EventTarget,
  type: 'keydown' | 'keyup',
  code: string,
  repeat = false
) => {
  const event = new KeyboardEvent(type, {
    code,
    repeat,
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(event);
  return event;
};

const mount = (state: RunState) => {
  const handlers = {
    onStart: jest.fn(),
    onPause: jest.fn(),
    onAutoPause: jest.fn(),
    onResume: jest.fn(),
  };
  const view = renderHook(
    (props: { state: RunState }) =>
      useRunControls({
        shellRef: { current: shell },
        gameId: 'any',
        ...handlers,
        state: props.state,
      }),
    { initialProps: { state } }
  );
  return { ...view, ...handlers };
};

beforeEach(() => {
  heard = [];
  window.addEventListener('keydown', listen);
  window.addEventListener('keyup', listen);
});
afterEach(() => {
  window.removeEventListener('keydown', listen);
  window.removeEventListener('keyup', listen);
});

it('keeps games deaf between runs', () => {
  const { unmount } = mount('ready');
  expect(key(canvas, 'keydown', 'Space').defaultPrevented).toBe(true);
  expect(heard).toEqual([]);
  unmount();
});

it('ignores a key held since before the run', () => {
  const { unmount } = mount('playing');
  key(canvas, 'keydown', 'Enter', true);
  expect(heard).toEqual([]);
  key(canvas, 'keydown', 'ArrowUp');
  key(canvas, 'keydown', 'ArrowUp', true);
  expect(heard).toEqual(['keydown:ArrowUp', 'keydown:ArrowUp']);
  unmount();
});

it('takes pause keys for itself', () => {
  const view = mount('playing');
  key(canvas, 'keydown', 'KeyP');
  expect(view.onPause).toHaveBeenCalledTimes(1);
  view.rerender({ state: 'paused' });
  key(button, 'keydown', 'Escape');
  expect(view.onResume).toHaveBeenCalledTimes(1);
  expect(heard).toEqual([]);
  view.unmount();
});

it('leaves keys pressed on the page’s own controls alone', () => {
  const view = mount('paused');
  key(outside, 'keydown', 'Escape');
  expect(view.onResume).not.toHaveBeenCalled();
  view.unmount();
});

it('lets a focused button act without the game hearing it', () => {
  const { unmount } = mount('playing');
  expect(key(button, 'keydown', 'Space').defaultPrevented).toBe(false);
  expect(key(button, 'keydown', 'Enter', true).defaultPrevented).toBe(true);
  expect(heard).toEqual([]);
  unmount();
});

it('releases held keys when the run stops', () => {
  const view = mount('playing');
  key(canvas, 'keydown', 'ArrowLeft');
  heard = [];
  view.rerender({ state: 'paused' });
  expect(heard).toEqual(['keyup:ArrowLeft']);
  view.unmount();
});

it('pauses on blur and on reaching for a control outside', () => {
  const view = mount('playing');
  window.dispatchEvent(new Event('blur'));
  outside.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  expect(view.onAutoPause).toHaveBeenCalledTimes(2);
  button.dispatchEvent(new Event('pointerdown', { bubbles: true }));
  expect(view.onAutoPause).toHaveBeenCalledTimes(2);
  expect(view.onPause).not.toHaveBeenCalled();
  view.unmount();
});

describe('at the results', () => {
  let now = 1000;
  beforeEach(() => {
    now = 1000;
    jest.spyOn(performance, 'now').mockImplementation(() => now);
  });
  afterEach(() => jest.restoreAllMocks());

  it('ignores a mashed Space until it has paused', () => {
    const view = mount('ended');
    for (let i = 0; i < 10; i++) {
      now += 150;
      expect(key(button, 'keydown', 'Space').defaultPrevented).toBe(true);
      expect(key(button, 'keyup', 'Space').defaultPrevented).toBe(true);
    }
    now += 600;
    expect(key(button, 'keydown', 'Space').defaultPrevented).toBe(false);
    expect(key(button, 'keyup', 'Space').defaultPrevented).toBe(false);
    view.unmount();
  });

  it('does not let a key held through the ending click anything', () => {
    const view = mount('ended');
    now += 2000;
    expect(key(button, 'keydown', 'Enter', true).defaultPrevented).toBe(true);
    now += 10;
    expect(key(button, 'keyup', 'Space').defaultPrevented).toBe(true);
    view.unmount();
  });

  it('swallows a mashed tap on the results, not a considered one', () => {
    const results = document.createElement('div');
    results.className = 'run-results';
    const again = document.createElement('button');
    results.append(again);
    shell.append(results);
    const view = mount('ended');
    const clicked = jest.fn();
    again.addEventListener('click', clicked);
    const tap = () => {
      again.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      again.dispatchEvent(
        new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1 })
      );
    };

    now += 100;
    tap();
    expect(clicked).not.toHaveBeenCalled();
    now += 600;
    tap();
    expect(clicked).toHaveBeenCalledTimes(1);
    view.unmount();
    results.remove();
  });
});
