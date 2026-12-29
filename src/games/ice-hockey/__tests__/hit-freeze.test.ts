/** A hit freezes the play for a few frames; a press made then still counts. */
import { makeCanvas, makeCtx } from '@/games/shared/gameTestHarness';
import { stepMatch } from '../sim/match';
import type { Command } from '../sim/types';
import { Driver } from '../testing/driver';
import { quietCanvases } from '../testing/quiet';
import { startSeason } from '../testing/runs';

jest.mock('../sim/match', () => {
  const actual = jest.requireActual('../sim/match');
  return { ...actual, stepMatch: jest.fn(actual.stepMatch) };
});

quietCanvases();

it('hands a pass pressed during the freeze to the next step, once', () => {
  localStorage.clear();
  const canvas = makeCanvas();
  makeCtx(canvas);
  const d = new Driver(canvas, 7);
  startSeason(d);
  d.click('play');
  d.frames(30);

  const stepped = jest.mocked(stepMatch);
  const passes = () =>
    stepped.mock.calls.filter(([, , c]) => (c as Command).passPressed).length;
  stepped.mockClear();

  (
    d.screen as unknown as { hitStop: { trigger(s: number): void } }
  ).hitStop.trigger(0.1);
  d.keys.add('KeyX');
  d.frames(1);
  d.keys.clear();
  d.frames(2);
  expect(stepped).not.toHaveBeenCalled();

  d.frames(10);
  expect(passes()).toBe(1);
});
