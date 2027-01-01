import { createRng } from '@/games/shared/fx/juice';
import type { Beam } from '../render/beam';
import { Effects } from '../render/effects';
import { drawHints } from '../render/hud';
import { World } from '../sim/world';

/** Every line a drawing letters, with where it went and how strongly. */
function lettering() {
  const written: Array<{ text: string; y: number; size: number; a: number }> =
    [];
  const beam = {
    text: (
      text: string,
      _x: number,
      y: number,
      size: number,
      _color: string,
      _align?: string,
      a = 1
    ) => written.push({ text, y, size, a }),
    line: () => {},
  } as unknown as Beam;
  return { beam, written };
}

describe('pickup names', () => {
  it('says what was taken, and never over another name', () => {
    const fx = new Effects();
    fx.handle({ type: 'collect', x: 400, y: 300, kind: 'shield' });
    fx.handle({ type: 'collect', x: 400, y: 300, kind: 'rapid' });
    const { beam, written } = lettering();
    fx.drawPopups(beam);
    expect(written.map(w => w.text)).toEqual(['SHIELD', 'RAPID FIRE']);
    const [first, second] = written;
    expect(first.y - second.y).toBeGreaterThan(first.size);
    // they rise together, so they stay apart
    fx.update(0.5);
    const later = lettering();
    fx.drawPopups(later.beam);
    expect(later.written[0].y - later.written[1].y).toBeCloseTo(
      first.y - second.y
    );
  });

  it('says EXTRA SHIP once for a collected ship', () => {
    const fx = new Effects();
    fx.handle({ type: 'collect', x: 400, y: 300, kind: 'life' });
    fx.handle({ type: 'extraShip' });
    const { beam, written } = lettering();
    fx.drawPopups(beam);
    expect(written.map(w => w.text)).toEqual(['EXTRA SHIP']);
  });
});

describe('the start hints', () => {
  const hints = (clock: number, thrust = false) => {
    const w = new World(createRng(3));
    w.reset();
    w.waveClock = clock;
    const { beam, written } = lettering();
    drawHints(beam, w, false, false, {
      turned: false,
      thrust,
      fired: false,
      warped: false,
    });
    return written.map(l => l.text);
  };

  it('are gone after about four seconds', () => {
    expect(hints(3)).toContain('NO BRAKES. SHIFT WARPS OUT.');
    expect(hints(4.6)).toEqual([]);
  });

  it('drop the warning at the first thrust', () => {
    expect(hints(1, true)).not.toContain('NO BRAKES. SHIFT WARPS OUT.');
  });
});
