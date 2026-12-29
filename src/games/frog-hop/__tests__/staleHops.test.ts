// A hop belongs to the moment it was asked for. Nothing asked for before a
// pause, a death or a new round may move the frog afterwards.

import { FrogHopGame } from '@/games/frog-hop/FrogHopGame';
import { START_ROW } from '@/games/frog-hop/content/layout';
import type { Crossing } from '@/games/frog-hop/sim/crossing';
import { initGame } from '@/games/shared/gameTestHarness';

function rig() {
  const h = initGame(new FrogHopGame({ seed: 7 }));
  const sim = (h.game as unknown as { sim: Crossing }).sim;
  const held = new Set<string>();
  let mouse = false;
  const input = h.services.input as unknown as Record<string, jest.Mock>;
  input.isKeyPressed.mockImplementation((code: string) => held.has(code));
  input.isMousePressed.mockImplementation((button = 0) => mouse && button === 0);
  input.getMousePosition.mockImplementation(() => ({ x: 400, y: 200 }));

  const frames = (n: number) => {
    for (let i = 0; i < n; i++) h.game.update(1 / 60);
  };
  return {
    h,
    sim,
    frames,
    held,
    mouse: (down: boolean) => (mouse = down),
    /** What the shell does: it releases the input, then stops the game. */
    pause: () => {
      held.clear();
      mouse = false;
      h.game.pause?.();
      frames(30);
      h.game.resume?.();
    },
  };
}

it('drops a hop queued behind the one in the air when the run pauses', () => {
  const t = rig();
  t.frames(2);
  t.held.add('ArrowUp');
  t.frames(1); // leaves the bank
  t.held.clear();
  t.frames(1);
  t.held.add('ArrowUp');
  t.frames(1); // queued while the frog is still in the air
  t.pause();
  t.frames(40);
  expect(t.sim.frog.row).toBe(START_ROW - 1);
});

it('still buffers a hop pressed just before landing', () => {
  const t = rig();
  t.frames(2);
  for (let i = 0; i < 2; i++) {
    t.held.add('ArrowUp');
    t.frames(1);
    t.held.clear();
    t.frames(2);
  }
  t.frames(30);
  expect(t.sim.frog.row).toBe(START_ROW - 2);
});

it('does not hop on resume for a button that was held when the run paused', () => {
  const t = rig();
  t.frames(2);
  t.mouse(true);
  t.frames(3);
  t.pause();
  t.frames(30);
  expect(t.sim.frog.row).toBe(START_ROW);
  // The next click is an ordinary one.
  t.mouse(true);
  t.frames(3);
  t.mouse(false);
  t.frames(30);
  expect(t.sim.frog.row).toBe(START_ROW - 1);
});

it('does not move the new frog with a click that began before it appeared', () => {
  const t = rig();
  t.frames(2);
  (t.sim as unknown as { die(kind: string): void }).die('splat');
  t.frames(1);
  t.mouse(true); // pressed while the last frog is still dying
  t.frames(90);
  expect(t.sim.phase).toBe('play');
  t.mouse(false);
  t.frames(30);
  expect(t.sim.frog.row).toBe(START_ROW);
});

it('does not move the frog in a new round with a click that began in the last', () => {
  const t = rig();
  t.frames(2);
  t.sim.phase = 'cleared';
  t.sim.phaseT = 0;
  t.mouse(true);
  t.frames(360); // the next round starts under the held button
  expect(t.sim.round).toBe(2);
  t.mouse(false);
  t.frames(30);
  expect(t.sim.frog.row).toBe(START_ROW);
});
