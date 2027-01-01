import { BUFFER_SECONDS, InputBuffer } from '../systems/InputBuffer';

it('owes a press for a moment, once', () => {
  const buffer = new InputBuffer();
  expect(buffer.want('attack', false, 0.016)).toBe(false);
  expect(buffer.want('attack', true, 0.016)).toBe(true);
  expect(buffer.want('attack', false, BUFFER_SECONDS / 2)).toBe(true);
  buffer.spend('attack');
  expect(buffer.want('attack', false, 0.016)).toBe(false);
});

it('forgets a stale press, but not while the world is frozen', () => {
  const buffer = new InputBuffer();
  buffer.want('dash', true, 0.016);
  expect(buffer.want('dash', false, 0)).toBe(true);
  expect(buffer.want('dash', false, BUFFER_SECONDS)).toBe(false);
});
