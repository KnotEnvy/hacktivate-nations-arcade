import { createRng } from '@/games/shared/fx/juice';
import { initGame, step } from '@/games/shared/gameTestHarness';
import { AsteroidsGame } from '../AsteroidsGame';
import { threatFor } from '../data/threat';
import { definition } from '../definition';
import type { Beam } from '../render/beam';
import { drawBanner, hintLines } from '../render/hud';
import { underHud, warp } from '../sim/ship';
import { World } from '../sim/world';

const world = (seed = 3): World => {
  const w = new World(createRng(seed));
  w.reset();
  return w;
};

/** Where each line of text landed. */
function banner(w: World): number[] {
  const ys: number[] = [];
  drawBanner(
    {
      text: (_: string, __: number, y: number) => ys.push(y),
      line: () => {},
    } as unknown as Beam,
    w
  );
  return ys;
}

describe('the opening', () => {
  it('lifts the title out of the middle well before anything arrives', () => {
    const w = world();
    const total = threatFor(1).briefing;
    expect(banner(w)).toContain(166);
    w.briefing = total - 1.9;
    expect(banner(w)).toEqual([]);
    expect(w.briefing).toBeGreaterThan(2);
  });

  it('drops each hint once it has been done', () => {
    const none = { turned: false, thrust: false, fired: false, warped: false };
    expect(hintLines(false, false, none)).toHaveLength(3);
    expect(
      hintLines(false, false, { ...none, turned: true, thrust: true })
    ).toEqual(['SPACE FIRES.']);
    expect(hintLines(false, false, { ...none, warped: true })).not.toContain(
      'NO BRAKES. SHIFT WARPS OUT.'
    );
    expect(
      hintLines(false, false, {
        turned: true,
        thrust: true,
        fired: true,
        warped: true,
      })
    ).toEqual([]);
    // Nothing to teach about a trigger that pulls itself
    expect(hintLines(true, true, none)).toHaveLength(2);
  });
});

describe('the warp drive', () => {
  it('never puts the ship under a corner readout', () => {
    const w = world(11);
    for (let i = 0; i < 2000; i++) {
      w.ship.warpClock = 0;
      warp(w);
      expect(underHud(w.ship.x, w.ship.y)).toBe(false);
    }
  });
});

describe('auto-fire', () => {
  const press = (
    h: ReturnType<typeof initGame>,
    down: Set<string>,
    code: string
  ) => {
    down.add(code);
    step(h, 2);
    down.delete(code);
    step(h, 2);
  };

  it('is switched by its own button, and fires with nothing held', () => {
    const game = new AsteroidsGame({ seed: 5 });
    const h = initGame(game);
    const down = new Set<string>();
    (h.services.input.isKeyPressed as jest.Mock).mockImplementation(
      (code: string) => down.has(code)
    );
    const shots = () =>
      (game as unknown as { world: World }).world.shots.length;
    step(h, 30);
    expect(shots()).toBe(0);
    press(h, down, 'KeyF');
    step(h, 20);
    expect(shots()).toBeGreaterThan(0);
    press(h, down, 'KeyF');
    step(h, 120);
    expect(shots()).toBe(0);
  });

  it('keeps Warp and Fire at opposite ends of the phone pad', () => {
    const pad = definition.touch;
    expect(pad !== 'native' && pad?.buttons.map(b => b.code)).toEqual([
      'ShiftLeft',
      'KeyF',
      'Space',
    ]);
  });
});
