// The first bout's checklist: ticked moves fold away and the list goes with the last.

import { makeCanvas, makeCtx } from '@/games/shared/gameTestHarness';
import { Coach } from '../flow/coach';
import { setView } from '../render/view';
import type { Intent, SimEvent } from '../sim/types';

const idle = { mx: 0, my: 0, heavy: false, parry: false } as Intent;
const steps = (coach: Coach, n: number, intent: Intent = idle) => {
  for (let i = 0; i < n; i++) coach.watch(intent);
};
const event = (t: string, extra: object = {}) =>
  ({ t, player: true, ...extra }) as unknown as SimEvent;

const words = (coach: Coach, touch = false) => {
  const ctx = makeCtx(makeCanvas());
  jest.mocked(ctx.fillText).mockClear();
  coach.draw(ctx, touch);
  return jest.mocked(ctx.fillText).mock.calls.map(c => String(c[0]));
};

beforeAll(() => setView(600));

describe('the checklist', () => {
  it('folds a ticked move away and counts the signature only when it starts', () => {
    const coach = new Coach();
    expect(words(coach)).toEqual([
      'WASD',
      'J x3',
      'K heavy',
      'Space',
      'L parry',
      'E sig',
    ]);
    expect(words(coach, true)).toContain('Sig');
    coach.see(event('dodge'));
    coach.see(event('script', { player: false }));
    steps(coach, 10);
    expect(words(coach)).toContain('Space');
    steps(coach, 60);
    expect(words(coach)).not.toContain('Space');
    expect(words(coach)).toContain('E sig');
    coach.see(event('script'));
    steps(coach, 60);
    expect(words(coach)).not.toContain('E sig');
  });

  it('goes altogether once every move is done', () => {
    const coach = new Coach();
    steps(coach, 24, { ...idle, mx: 1 });
    for (let i = 0; i < 3; i++) coach.see(event('swing', { heavy: false }));
    steps(coach, 1, { ...idle, heavy: true, parry: true });
    coach.see(event('dodge'));
    expect(coach.complete).toBe(false);
    coach.see(event('script'));
    expect(coach.complete).toBe(true);
    // The last ticks are seen before they leave.
    expect(coach.visible).toBe(true);
    steps(coach, 60);
    expect(coach.visible).toBe(false);
    expect(words(coach)).toEqual([]);
  });
});
