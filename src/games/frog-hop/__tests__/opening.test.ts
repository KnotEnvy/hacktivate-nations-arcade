import { createRng } from '@/games/shared/fx/juice';
import { Crossing, TIME_LIMIT } from '../sim/crossing';

describe('the opening', () => {
  it('starts the clock with the first hop', () => {
    const sim = new Crossing(createRng(4));
    for (let i = 0; i < 600; i++) sim.step(1 / 60, null);
    expect(sim.timer).toBe(TIME_LIMIT);
    expect(sim.lives).toBeGreaterThan(0);
    sim.step(1 / 60, 'left');
    for (let i = 0; i < 60; i++) sim.step(1 / 60, null);
    expect(sim.timer).toBeLessThan(TIME_LIMIT - 0.9);
  });
});
