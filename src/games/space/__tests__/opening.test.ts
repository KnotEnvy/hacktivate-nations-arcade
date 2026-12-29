import { createRng } from '@/games/shared/fx/juice';
import { drawCard, hintLines } from '../render/hud';
import { TITLE_HOLD } from '../sim/director';
import { World } from '../sim/world';

/** A context that only notes how opaque the card was drawn and how high. */
function probe() {
  const ys: number[] = [];
  const ctx = new Proxy(
    {},
    {
      get: (target: Record<string, unknown>, key: string) => {
        if (key in target) return target[key];
        if (key === 'createLinearGradient')
          return () => ({ addColorStop: () => {} });
        if (key === 'measureText') return () => ({ width: 100 });
        if (key === 'fillRect')
          return (_: number, y: number, w: number) =>
            w === 800 && ys.push(y + 68);
        return () => {};
      },
    }
  ) as unknown as CanvasRenderingContext2D;
  return { ctx, ys };
}

describe('the opening', () => {
  const card = (t: number) => {
    const world = new World(createRng(1));
    world.startWave(0);
    const { ctx, ys } = probe();
    drawCard(ctx, world, { kind: 'stage', t, seconds: TITLE_HOLD });
    return ys[0];
  };

  it('has the title out of the middle before the first squadron', () => {
    expect(card(1)).toBe(262);
    expect(card(1.6)).toBeLessThan(180);
    expect(card(1.9)).toBeUndefined();
    expect(TITLE_HOLD).toBeGreaterThan(1.9);
  });

  it('drops each hint once it has been done', () => {
    const none = { moved: false, fired: false, bombed: false };
    expect(hintLines(false, none)).toHaveLength(4);
    expect(hintLines(false, { ...none, moved: true })).not.toContain(
      'ARROWS FLY'
    );
    expect(
      hintLines(false, { moved: true, fired: true, bombed: true })
    ).toEqual(['ONLY THE CORE CAN BE HIT']);
  });
});
