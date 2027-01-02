import { createRng } from '@/games/shared/fx/juice';
import { initGame, step, type Harness } from '@/games/shared/gameTestHarness';
import { UPGRADES } from '../data/upgrades';
import { definition } from '../definition';
import { drawCard, drawHint, drawHud, TALL_TEXT } from '../render/hud';
import { DECK_MIN, layoutFor, MAX_STRETCH, toField } from '../render/layout';
import { drawDebrief, drawEnd, drawHangar } from '../render/screens';
import { World } from '../sim/world';
import { SpaceShooterGame } from '../SpaceShooterGame';
import { Input } from '../ui/input';
import { cardAt, debriefButtonFor, hangarRectsFor, LAUNCH } from '../ui/menu';

/** Every canvas height the shell hands out under a touch pad. */
const TALL = Array.from({ length: 86 }, (_, i) => 800 + i * 10);

describe('the tall layout', () => {
  it('is asked for', () => {
    expect(definition.upright).toBe(true);
  });

  it('leaves the 4:3 picture as it was', () => {
    expect(layoutFor(600)).toMatchObject({
      tall: false,
      top: 0,
      fieldH: 600,
      k: 1,
    });
    expect(toField(layoutFor(600), 123, 456)).toEqual({ x: 123, y: 456 });
  });

  it('fits the field between the panels, spread no more than half again', () => {
    let last = 1;
    for (const height of TALL) {
      const { tall, top, fieldH, k } = layoutFor(height);
      expect(tall).toBe(true);
      expect(top).toBeGreaterThanOrEqual(104);
      expect(top + fieldH + DECK_MIN).toBeLessThanOrEqual(height);
      expect(k).toBeGreaterThanOrEqual(last);
      expect(k).toBeLessThanOrEqual(MAX_STRETCH);
      last = k;
    }
    // a 390x844 phone gets the whole spread: 800x900 where it had 800x600
    expect(layoutFor(1320).fieldH).toBe(900);
  });
});

describe('the rules on a tall canvas', () => {
  const play = (height: number) => {
    const h = initGame(new SpaceShooterGame({ seed: 11 }));
    h.game.resize?.(800, height);
    (h.services.input.isKeyPressed as jest.Mock).mockImplementation(
      (key: string) => key === 'Space' || key === 'ArrowLeft'
    );
    return h;
  };
  const inside = (h: Harness) => (h.game as unknown as { world: World }).world;
  const picture = (w: World) => ({
    score: w.score,
    coins: w.coins,
    wave: w.wave,
    ship: [w.player.x, w.player.y, w.player.hull],
    enemies: w.enemies.map(e => [e.x, e.y]),
    shots: w.shots.map(s => [s.x, s.y]),
    foeShots: w.foeShots.map(s => [s.x, s.y]),
  });

  it('plays the same run, so everything gives the same time to react', () => {
    const wide = play(600);
    const tall = play(1320);
    step(wide, 900);
    step(tall, 900);
    expect(inside(wide).enemies.length).toBeGreaterThan(0);
    expect(picture(inside(tall))).toEqual(picture(inside(wide)));
    expect(tall.game.getScore?.()).toEqual(wide.game.getScore?.());
  });

  it('keeps the run when the phone turns', () => {
    const still = play(600);
    const turned = play(1320);
    step(still, 900);
    step(turned, 300);
    turned.game.resize?.(800, 600);
    step(turned, 300);
    turned.game.resize?.(800, 880);
    step(turned, 300);
    expect(picture(inside(turned))).toEqual(picture(inside(still)));
  });
});

describe('a finger on a tall canvas', () => {
  const source = (x: number, y: number) => ({
    isKeyPressed: () => false,
    isMousePressed: () => false,
    getMousePosition: () => ({ x: 0, y: 0 }),
    getTouches: () => [{ id: 1, x, y }],
  });

  it('is followed as far down the screen as it is across', () => {
    const input = new Input();
    const { k } = layoutFor(1320);
    input.read(source(100, 1200), 1 / 60, k);
    const { dragX, dragY } = input.read(source(130, 1230), 1 / 60, k).play;
    // field units down are drawn k times longer, so fewer of them are moved
    expect(dragY * k).toBeCloseTo(dragX);
  });

  it('does not jump the ship when the canvas changes shape', () => {
    const input = new Input();
    input.read(source(100, 1200), 1 / 60, 1.5);
    input.liftFinger();
    const { dragX, dragY } = input.read(source(100, 500), 1 / 60).play;
    expect([dragX, dragY]).toEqual([0, 0]);
  });
});

/** The sizes of everything a drawing letters. */
function lettered(draw: (ctx: CanvasRenderingContext2D) => void): number[] {
  const sizes: number[] = [];
  const state: Record<string, unknown> = {};
  const px = () => Number(/(\d+(\.\d+)?)px/.exec(String(state.font))![1]);
  const ctx = new Proxy(state, {
    get: (target, key: string) => {
      if (key in target) return target[key];
      if (key === 'fillText') return () => sizes.push(px());
      // wide display faces run about three quarters of an em a letter
      if (key === 'measureText')
        return (text: string) => ({ width: text.length * px() * 0.75 });
      if (key.startsWith('create')) return () => ({ addColorStop: () => {} });
      return () => {};
    },
  }) as unknown as CanvasRenderingContext2D;
  draw(ctx);
  return sizes;
}

const busy = (): World => {
  const w = new World(createRng(1));
  w.startWave(0);
  w.score = 1_234_567;
  w.coins = 999;
  w.wallet = 480;
  w.combo = 24;
  w.comboClock = 2;
  w.player.shield = w.player.rapid = w.player.speed = 8;
  return w;
};

describe('what a phone reads', () => {
  const untaught = { moved: false, fired: false, bombed: false };
  const heights = [880, 1320, 1650];

  it('letters the readouts, cards and screens at 11 px or more', () => {
    for (const height of heights) {
      const layout = layoutFor(height);
      const w = busy();
      const sizes = lettered(ctx => {
        drawHud(ctx, w, true, layout);
        drawHint(ctx, true, untaught, 1, layout);
        for (const kind of ['stage', 'wave', 'boss', 'phase'] as const) {
          drawCard(ctx, w, { kind, t: 1, seconds: 2 }, layout);
        }
        drawDebrief(ctx, w, 'S', 3, true, height);
        drawHangar(ctx, w, LAUNCH, true, height);
      });
      expect(sizes.length).toBeGreaterThan(30);
      expect(Math.min(...sizes)).toBeGreaterThanOrEqual(TALL_TEXT);
    }
  });

  it('letters the finished run at 42 units, as the shell shrinks it', () => {
    for (const height of heights) {
      const sizes = lettered(ctx => drawEnd(ctx, busy(), height));
      expect(Math.min(...sizes)).toBeGreaterThanOrEqual(42);
    }
  });

  it('gives a thumb 44 px on every card and button', () => {
    for (const height of TALL) {
      const rects = hangarRectsFor(height);
      expect(rects).toHaveLength(UPGRADES.length + 1);
      for (const r of [...rects, debriefButtonFor(height)]) {
        expect(r.h).toBeGreaterThanOrEqual(110);
        expect(r.x).toBeGreaterThanOrEqual(0);
        expect(r.x + r.w).toBeLessThanOrEqual(800);
        expect(r.y + r.h).toBeLessThanOrEqual(height);
      }
      rects.forEach((a, i) => {
        expect(cardAt(a.x + a.w / 2, a.y + a.h / 2, height)).toBe(i);
        for (const b of rects.slice(i + 1)) {
          const apart =
            a.x + a.w <= b.x ||
            b.x + b.w <= a.x ||
            a.y + a.h <= b.y ||
            b.y + b.h <= a.y;
          expect(apart).toBe(true);
        }
      });
    }
  });

  it('buys the refit tapped on a tall hangar', () => {
    const h = initGame(new SpaceShooterGame({ seed: 5 }));
    h.game.resize?.(800, 1320);
    const { world } = h.game as unknown as { world: World };
    step(h, 2);
    world.phase = 'hangar';
    world.wallet = 999;
    step(h, 60);
    const card = hangarRectsFor(1320)[5];
    const input = h.services.input;
    (input.getMousePosition as jest.Mock).mockReturnValue({
      x: card.x + card.w / 2,
      y: card.y + card.h / 2,
    });
    (input.isMousePressed as jest.Mock).mockImplementation(b => !b);
    step(h, 2);
    (input.isMousePressed as jest.Mock).mockReturnValue(false);
    step(h, 2);
    expect(world.upgrades[UPGRADES[5].id]).toBe(1);
  });
});
