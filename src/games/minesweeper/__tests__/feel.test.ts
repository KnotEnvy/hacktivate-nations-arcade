// The weight added to opening a field: a flood's ticks climb in pitch, and
// the effects are sized to the tile they come off.

import { ParticleSystem } from '../systems/ParticleSystem';
import { SoundBoard } from '../systems/SoundBoard';

describe('sound and effects sized to the field', () => {
  it('hands a pitch through to the sound, and still limits a buzz', () => {
    const sink = jest.fn();
    const board = new SoundBoard(sink);
    expect(board.play('open', { gap: 0.04, volume: 0.55, rate: 1.5 })).toBe(
      true
    );
    expect(sink).toHaveBeenLastCalledWith('open', 0.55, 1.5);
    // Inside the gap: nothing, however it is pitched.
    expect(board.play('open', { gap: 0.04, rate: 2 })).toBe(false);
    board.tick(0.05);
    expect(board.play('open', { gap: 0.04 })).toBe(true);
    expect(sink).toHaveBeenLastCalledWith('open', undefined, undefined);
    expect(sink).toHaveBeenCalledTimes(2);
  });

  it('throws chips further off a larger tile, and never past the cap', () => {
    const reach = (cell: number): number => {
      const p = new ParticleSystem();
      p.setTile(cell);
      p.plant(0, 0);
      p.update(0.1);
      const inner = p as unknown as { particles: { x: number; y: number }[] };
      return Math.max(...inner.particles.map(q => Math.hypot(q.x, q.y)));
    };
    expect(reach(60)).toBeGreaterThan(reach(36) * 1.4);
    // A tile smaller than the desk's never shrinks the effects to nothing,
    // and a huge one does not throw them across the screen.
    expect(reach(20)).toBeCloseTo(reach(36), 5);
    expect(reach(400)).toBeCloseTo(reach(36 * 2.4), 5);
  });
});
