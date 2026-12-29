// A drag works every bed it crosses, wherever it began and however far apart
// the pointer's samples fall, and no bed it did not cross.

import { initGame, step } from '@/games/shared/gameTestHarness';
import { SimFarmGame } from '../SimFarmGame';
import { fieldRect, tileRect } from '../render/layout';
import { ownedTiles } from '../sim/rules';
import type { View } from '../ui/app';
import type { Session } from '../ui/session';

type Point = [number, number];

function open(touch = false) {
  const h = initGame(new SimFarmGame());
  const at = { x: 0, y: 0, down: false, keys: new Set<string>() };
  const input = h.services.input as unknown as Record<string, unknown>;
  if (touch) {
    input.getTouches = () => (at.down ? [{ id: 1, x: at.x, y: at.y }] : []);
  } else {
    input.getMousePosition = () => ({ x: at.x, y: at.y });
    input.isMousePressed = (button = 0) => button === 0 && at.down;
  }
  input.isKeyPressed = (code: string) => at.keys.has(code);
  step(h, 3);
  const internals = h.game as unknown as { session: Session; view: View };
  const session = internals.session;
  const press = ([x, y]: Point) => {
    Object.assign(at, { x, y, down: true });
    step(h, 2);
  };
  /** One sample, as far from the last as the pointer cared to jump. */
  const jump = ([x, y]: Point) => {
    Object.assign(at, { x, y });
    step(h, 1);
  };
  const lift = () => {
    at.down = false;
    step(h, 2);
  };
  const tap = (point: Point) => {
    press(point);
    lift();
  };
  const widget = (id: string) => {
    const w = internals.view.widgets.find(entry => entry.id === id)!;
    tap([w.x + w.w / 2, w.y + w.h / 2]);
  };
  const key = (code: string) => {
    at.keys.add(code);
    step(h, 2);
    at.keys.delete(code);
    step(h, 2);
  };
  widget('new');
  session.save.taught = true;
  const beds = ownedTiles(session.farm);
  const rect = (n: number) => tileRect(beds[n], session.farm.land);
  const bed = (n: number): Point => [rect(n).x + rect(n).w / 2, rect(n).y + rect(n).h / 2];
  const field = fieldRect(session.farm.land);
  /** Grass left of the field, level with the first row. */
  const outside: Point = [field.x - 40, bed(0)[1]];
  const past: Point = [field.x + field.w + 40, bed(0)[1]];
  const sown = () => beds.map(i => !!session.farm.tiles[i].crop);
  const tilled = () => beds.map(i => session.farm.tiles[i].tilled);
  const seeds = () => {
    widget('tool-seed');
    widget('seed-radish');
  };
  return { session, at, press, jump, lift, tap, widget, key, bed, outside, past, sown, tilled, seeds };
}

const firstRow = (flags: boolean[]) => flags.slice(0, 4);
const rest = (flags: boolean[]) => flags.slice(4);

it('sows the whole row when one jump crosses grass and dug beds from outside the field', () => {
  const t = open();
  t.tap(t.bed(1)); // one dug bed among the grass
  t.tap(t.bed(3));
  t.seeds();
  t.press(t.outside);
  t.jump(t.past);
  t.lift();
  expect(firstRow(t.sown())).toEqual([true, true, true, true]);
  expect(rest(t.sown()).some(Boolean)).toBe(false);
});

it('sows on past a bed that is already sown when the drag starts on it', () => {
  const t = open();
  t.seeds();
  t.tap(t.bed(0));
  t.press(t.bed(0));
  t.jump(t.bed(3));
  t.lift();
  expect(firstRow(t.sown())).toEqual([true, true, true, true]);
});

it('works the beds between the last sample and the release', () => {
  const t = open();
  t.seeds();
  t.press(t.bed(0));
  Object.assign(t.at, { x: t.bed(3)[0], down: false });
  t.jump([t.bed(3)[0], t.bed(3)[1]]);
  expect(firstRow(t.sown())).toEqual([true, true, true, true]);
});

it('leaves alone the beds between one tap and the next', () => {
  const t = open(true);
  t.seeds();
  t.tap(t.bed(0));
  t.tap(t.bed(3));
  expect(firstRow(t.sown())).toEqual([true, false, false, true]);
});

it('digs from a start outside the field with the hand', () => {
  const t = open();
  t.press(t.outside);
  t.jump(t.past);
  t.lift();
  expect(firstRow(t.tilled())).toEqual([true, true, true, true]);
});

it('does not sweep from a button on the shelf', () => {
  const t = open();
  t.seeds();
  t.press([45, 550]); // the hand button
  t.jump(t.bed(0));
  t.lift();
  expect(t.sown().some(Boolean)).toBe(false);
});

it('forgets a sweep that found no bed, so re-entering needs a new press', () => {
  const t = open();
  t.seeds();
  t.press(t.outside);
  t.lift();
  t.at.x = t.past[0];
  t.jump(t.past);
  expect(t.sown().some(Boolean)).toBe(false);
});

it('carries the keyboard cursor on from a sown bed while the key is held', () => {
  const t = open();
  t.seeds();
  t.tap(t.bed(0));
  t.at.keys.add('Space');
  t.jump([t.at.x, t.at.y]);
  t.key('ArrowRight');
  t.key('ArrowRight');
  t.at.keys.delete('Space');
  t.jump([t.at.x, t.at.y]);
  expect(firstRow(t.sown())).toEqual([true, true, true, false]);
});
