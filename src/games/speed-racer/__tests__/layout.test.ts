import { initGame, step } from '@/games/shared/gameTestHarness';
import { STAGES } from '../content/stages';
import { definition } from '../definition';
import { Camera } from '../render/camera';
import { dashTop, tallRecap, wrap } from '../render/tallHud';
import { FOCAL, HORIZON, PLAYER_DZ, viewFor, WIDE } from '../render/view';
import { SpeedRacerGame } from '../SpeedRacerGame';
import type { Race } from '../sim/race';

/** Every height the shell can give a game that has a touch pad. */
const HEIGHTS = Array.from({ length: 43 }, (_, i) => 800 + i * 20);

describe('the upright picture', () => {
  it('is asked for', () => {
    expect(definition.upright).toBe(true);
  });

  it('leaves the 4:3 picture where it was', () => {
    expect(viewFor(600)).toBe(WIDE);
    const camera = new Camera();
    const track = { segments: Array.from({ length: 400 }, () => ({ curve: 0, y1: 0, y2: 0, stage: 0, gate: false, props: [] })) };
    camera.update(track as never, 100, 0);
    const car = camera.project(100, 0)!;
    expect(car.y).toBeCloseTo(HORIZON + (5 * FOCAL) / PLAYER_DZ, 6);
    expect(car.scale).toBeCloseTo(FOCAL / PLAYER_DZ, 6);
  });

  it('fills the height with road, no smaller and no shorter than on a desktop', () => {
    for (const height of HEIGHTS) {
      const view = viewFor(height);
      expect(view.tall).toBe(true);
      // Nothing is drawn smaller, so nothing reads later.
      expect(view.zoom).toBeGreaterThanOrEqual(1);
      expect(view.foot).toBeGreaterThan(height - 200);
      // Distance separates things at least nearly as much as on a desktop.
      expect(view.foot - view.horizon).toBeGreaterThanOrEqual(0.9 * (WIDE.foot - WIDE.horizon));
      expect(view.horizon).toBeLessThan(view.foot);
    }
  });

  it('keeps a car in the next lane on screen beside the player', () => {
    for (const height of HEIGHTS) {
      const { zoom } = viewFor(height);
      const beside = (0.72 * 7 * FOCAL * zoom) / PLAYER_DZ;
      expect(400 + beside).toBeLessThan(800);
    }
  });

  it('keeps the banners above where the road starts', () => {
    const boss = { rival: {}, chopper: null } as unknown as Race;
    for (const height of HEIGHTS) expect(dashTop(boss) + 104).toBeLessThanOrEqual(viewFor(height).horizon);
  });

  it('wraps a long tip without breaking a word', () => {
    const lines = wrap('Shoot rammers early, or brake when they flash.', 30);
    expect(lines.length).toBeGreaterThan(1);
    for (const line of lines) expect(line.length).toBeLessThanOrEqual(30);
    expect(lines.join(' ')).toBe('Shoot rammers early, or brake when they flash.');
  });
});

// ------------------------------------------------------- through the game ---

function start(height: number) {
  const h = initGame(new SpeedRacerGame({ seed: 11 }));
  const held = new Set<string>();
  (h.services.input.isKeyPressed as jest.Mock).mockImplementation((code: string) => held.has(code));
  h.game.resize?.(800, height);
  const inner = h.game as unknown as { race: Race };
  return { h, held, inner };
}

describe('the same race on every screen', () => {
  /** A scripted drive: guns going, weaving, drifting and boosting. */
  const drive = (height: number, turn = false) => {
    const { h, held, inner } = start(height);
    held.add('Space');
    for (let i = 0; i < 160; i++) {
      held.delete('ArrowLeft');
      held.delete('ArrowRight');
      held.delete('KeyC');
      held.delete('KeyX');
      held.add(i % 8 < 4 ? 'ArrowLeft' : 'ArrowRight');
      if (i % 16 === 6) held.add('KeyC');
      if (i % 40 === 20) held.add('KeyX');
      if (turn && i === 60) h.game.resize?.(800, height > 600 ? 600 : 1300);
      // Drawn now and then, not every frame: the mock canvas remembers every call.
      for (let frame = 0; frame < 15; frame++) h.game.update(1 / 60);
      if (i % 10 === 0) {
        h.game.render(h.ctx);
        jest.clearAllMocks();
      }
    }
    const race = inner.race;
    return { race, all: JSON.stringify([h.game.getScore?.(), race.stats, race.player, race.cars, race.hazards, race.lives]) };
  };

  it('drives, scores and pays the same upright as on a desktop, turned or not', () => {
    const { race, all: wide } = drive(600);
    // The script did get somewhere worth comparing.
    expect(race.stats.distance).toBeGreaterThan(1000);
    expect(race.stats.shots_fired).toBeGreaterThan(50);
    expect(race.score).toBeGreaterThan(0);
    expect(drive(1300).all).toBe(wide);
    expect(drive(880).all).toBe(wide);
    expect(drive(600, true).all).toBe(wide);
    expect(drive(1300, true).all).toBe(wide);
  });
});

// ------------------------------------------------------------- lettering ----

describe('lettering on a phone', () => {
  /** The section's name on the arch over the road is scenery, not a readout. */
  const SCENERY = STAGES.map(stage => stage.name);

  /** The smallest type any written word uses while `draw` runs. */
  const smallest = (ctx: CanvasRenderingContext2D, draw: () => void): number => {
    const seen: number[] = [];
    let font = '';
    Object.defineProperty(ctx, 'font', {
      configurable: true,
      get: () => font,
      set: (next: string) => {
        font = next;
      },
    });
    (ctx.fillText as jest.Mock).mockImplementation((words: string) => {
      if (!SCENERY.includes(words)) seen.push(Number(/([\d.]+)px/.exec(font)?.[1]));
    });
    draw();
    Object.defineProperty(ctx, 'font', { configurable: true, writable: true, value: '' });
    expect(seen.length).toBeGreaterThan(0);
    return Math.min(...seen);
  };

  it.each([880, 1300])('is 28 units or more while racing at %i', height => {
    const { h, held, inner } = start(height);
    const race = inner.race;
    // The race's own ways of putting something on the road.
    const road = inner.race as unknown as {
      addCar(kind: string, dz: number, x: number, speed: number, rival?: string): unknown;
      callChopper(): void;
    };
    const check = () => {
      expect(smallest(h.ctx, () => h.game.render(h.ctx))).toBeGreaterThanOrEqual(28);
    };
    check();
    held.add('ArrowUp');
    step(h, 300);
    race.player.invuln = 99;
    race.combo = 3;
    race.weapon = 'oil';
    race.ammo = 4;
    check();
    race.weapon = null;
    road.addCar('van', 30, 0.48, 200);
    road.addCar('rival', 40, -0.48, 300, 'brutus');
    step(h, 2);
    check();
    race.cars = [];
    road.callChopper();
    step(h, 30);
    check();
    race.phase = 'wreck';
    race.phaseT = 0.5;
    check();
  });

  it('is 42 units or more on the card a finished run is shrunk down to', () => {
    const { h, inner } = start(880);
    step(h, 200);
    const race = inner.race;
    for (const cause of ['ram', 'bullet', 'bomb', 'barrier', 'mine', 'civilians'] as const) {
      race.phase = 'over';
      race.wreckCause = cause;
      expect(smallest(h.ctx, () => tallRecap(h.ctx, race, 880))).toBeGreaterThanOrEqual(42);
    }
  });
});
