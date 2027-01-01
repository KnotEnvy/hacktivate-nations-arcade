import { createRng } from '@/games/shared/fx/juice';
import { initGame, step } from '@/games/shared/gameTestHarness';
import { AsteroidsGame } from '../AsteroidsGame';
import { ROCKS, SHIP } from '../data/constants';
import { UPGRADES } from '../data/upgrades';
import { threatFor } from '../data/threat';
import { CYCLE } from '../data/waves';
import { definition } from '../definition';
import { damageRock, makeRock } from '../sim/rocks';
import type { Controls } from '../sim/types';
import { World } from '../sim/world';
import { createPilot, pickRefit, SKILLS } from '../testing/bot';

const IDLE: Controls = {
  left: false,
  right: false,
  thrust: false,
  brake: false,
  fire: false,
  warp: false,
};

/** A run with the first field already on screen. */
function newWorld(seed = 1337): World {
  const world = new World(createRng(seed));
  world.reset();
  world.deploy();
  world.events.length = 0;
  return world;
}

/** Flies the world with the pilot's keys, a warp only on a fresh press. */
function fly(
  world: World,
  pilot: ReturnType<typeof createPilot>,
  seconds: number,
  each: () => boolean
): void {
  let warped = false;
  for (let frame = 0; frame < seconds * 60 && each(); frame++) {
    if (world.phase === 'upgrade') world.chooseUpgrade(pickRefit(world));
    const keys = pilot(world, 1 / 60);
    const warp = keys.includes('ShiftLeft');
    world.step(1 / 60, {
      left: keys.includes('ArrowLeft'),
      right: keys.includes('ArrowRight'),
      thrust: keys.includes('ArrowUp'),
      brake: keys.includes('ArrowDown'),
      fire: keys.includes('Space'),
      warp: warp && !warped,
    });
    warped = warp;
    world.events.length = 0;
  }
}

const run = (
  world: World,
  seconds: number,
  controls: Partial<Controls> = {}
) => {
  for (let i = 0; i < seconds * 60; i++) {
    world.step(1 / 60, { ...IDLE, ...controls });
  }
};

describe('asteroids rules', () => {
  test('nothing slows the ship once it is moving', () => {
    const world = newWorld();
    world.rocks.length = 0;
    world.ship.invulnerable = 60;
    run(world, 0.5, { thrust: true });
    const speed = Math.hypot(world.ship.vx, world.ship.vy);
    world.ship.invulnerable = 60;
    run(world, 2);
    expect(Math.hypot(world.ship.vx, world.ship.vy)).toBeCloseTo(speed, 5);
  });

  test('a rock splits large, medium, small, then is gone', () => {
    const world = newWorld();
    world.rocks.length = 0;
    const rock = makeRock(world, 'large', 100, 100);
    damageRock(world, rock, rock.hp);
    expect(world.rocks.map(r => r.size)).toEqual(['medium', 'medium']);
    damageRock(world, world.rocks[0], 9);
    expect(world.rocks.filter(r => r.size === 'small')).toHaveLength(2);
    damageRock(world, world.rocks.find(r => r.size === 'small')!, 9);
    expect(world.totals.rocks).toBe(3);
    expect(world.score).toBeGreaterThan(ROCKS.large.score + ROCKS.medium.score);
  });

  test('the last ship lost ends the run and freezes the score', () => {
    const world = newWorld();
    world.lives = 1;
    world.ship.invulnerable = 0;
    world.hit('ROCK');
    expect(world.phase).toBe('dying');
    const score = world.score;
    world.addScore(500);
    run(world, 4);
    expect(world.phase).toBe('over');
    expect(world.score).toBe(score);
  });

  test('a lost ship comes back, shielded for a moment', () => {
    const world = newWorld();
    world.ship.invulnerable = 0;
    world.hit('ROCK');
    expect(world.lives).toBe(SHIP.lives - 1);
    world.rocks.length = 0;
    world.rocks.push(makeRock(world, 'large', 20, 20));
    world.rocks[0].vx = world.rocks[0].vy = 0;
    run(world, 2);
    expect(world.ship.alive).toBe(true);
    expect(world.ship.invulnerable).toBeGreaterThan(1);
  });

  test('clearing a sector offers three different refits, then the next one', () => {
    const world = newWorld();
    world.rocks.length = 0;
    run(world, 3);
    expect(world.phase).toBe('upgrade');
    expect(new Set(world.offers).size).toBe(3);
    const id = world.offers[2];
    expect(world.chooseUpgrade(2)).toBe(true);
    expect(world.upgrades[id]).toBe(1);
    expect(world.wave).toBe(2);
    expect(world.rocks).toHaveLength(0);
    run(world, 2);
    expect(world.rocks.length).toBeGreaterThan(0);
  });

  test('a fully fitted ship flies straight on instead of waiting for a card', () => {
    const world = newWorld();
    for (const u of UPGRADES) world.upgrades[u.id] = u.max;
    world.lives = SHIP.maxLives;
    world.rocks.length = 0;
    run(world, 3);
    expect(world.phase).toBe('wave');
    expect(world.wave).toBe(2);
  });

  test('every kind of sector can be finished', () => {
    const world = newWorld();
    const last = CYCLE.length + 1;
    fly(world, createPilot(SKILLS.strong), 900, () => {
      // spares are topped up so tuning cannot strand the test
      world.lives = 3;
      return world.wave < last;
    });
    expect(world.wave).toBe(last);
    expect(world.totals.monoliths).toBe(1);
    expect(world.totals.motherships).toBe(1);
  });
});

describe('asteroids pressure', () => {
  test('nothing hostile is on the field while a sector is announced', () => {
    const world = new World(createRng(3));
    world.reset();
    for (const wave of [1, 7, 8, 10, 27]) {
      world.startWave(wave);
      run(world, world.briefing - 0.1);
      expect([
        world.rocks.length,
        world.saucers.length,
        world.mines.length,
        world.mothership,
        world.well,
      ]).toEqual([0, 0, 0, null, null]);
      run(world, 0.2);
      expect(
        world.rocks.length + world.mines.length + Number(!!world.mothership)
      ).toBeGreaterThan(0);
    }
  });

  test('a loitering ship is found, but never in the first three sectors', () => {
    const stalked = (wave: number) => {
      const world = newWorld();
      world.startWave(wave);
      world.deploy();
      world.rocks.length = 0;
      makeRock(world, 'large', 40, 40).vx = 0;
      world.rocks[0].vy = 0;
      let found = false;
      for (let i = 0; i < 60 * 12; i++) {
        world.ship.invulnerable = 1;
        world.step(1 / 60, IDLE);
        found ||= world.events.some(e => e.type === 'camper');
        world.events.length = 0;
      }
      return found;
    };
    expect(stalked(3)).toBe(false);
    expect(stalked(5)).toBe(true);
  });

  test('circling with a turn key held is noticed and jams the guns', () => {
    const world = newWorld();
    world.startWave(5);
    world.deploy();
    world.rocks.length = 0;
    const rock = makeRock(world, 'large', 40, 40);
    rock.vx = rock.vy = 0;
    let found = false;
    const fly = (seconds: number, right: boolean, fire: boolean) => {
      for (let i = 0; i < 60 * seconds; i++) {
        world.ship.invulnerable = 1;
        world.step(1 / 60, { ...IDLE, right, fire, thrust: true });
        found ||= world.events.some(e => e.type === 'camper');
        world.events.length = 0;
      }
    };
    fly(3, true, false);
    // a short tap off the key does not unwind the spin
    fly(0.1, false, false);
    fly(2, true, false);
    expect([found, world.jammed]).toEqual([true, true]);
    world.shots.length = 0;
    fly(1, true, true);
    expect(world.shots).toHaveLength(0);
    fly(2.5, false, false);
    expect(world.jammed).toBe(false);
    fly(0.5, false, true);
    expect(world.shots.length).toBeGreaterThan(0);
    // swapping direction is still spinning
    fly(2, false, false);
    for (let i = 0; i < 60 * 6; i++) {
      const right = i % 120 < 60;
      world.ship.invulnerable = 1;
      world.step(1 / 60, { ...IDLE, right, left: !right });
    }
    expect(world.jammed).toBe(true);
  });

  test('quick aiming left and right never jams the guns', () => {
    const world = newWorld();
    world.startWave(5);
    world.deploy();
    for (let i = 0; i < 60 * 20; i++) {
      const right = i % 36 < 18;
      world.ship.invulnerable = 1;
      world.step(1 / 60, { ...IDLE, right, left: !right, fire: true });
      expect(world.jammed).toBe(false);
    }
  });

  test('a deflector save costs the chain and recharges slower later', () => {
    const recharge = (wave: number) => {
      const world = newWorld();
      world.wave = wave;
      world.upgrades.deflector = 1;
      world.combo = 9;
      world.ship.invulnerable = 0;
      world.hit('ROCK');
      expect([world.lives, world.combo]).toEqual([SHIP.lives, 0]);
      return world.ship.deflectorClock;
    };
    expect(recharge(1)).toBe(threatFor(1).deflector[0]);
    expect(recharge(31)).toBeGreaterThan(recharge(1) * 1.5);
  });

  test('a run must end, even fully fitted and flown well', () => {
    const world = newWorld();
    for (const u of UPGRADES) world.upgrades[u.id] = u.max;
    world.lives = SHIP.maxLives;
    world.startWave(91);
    // One seed's luck spans roughly 2.5 to 10 minutes here; the median is 5
    fly(world, createPilot(SKILLS.strong), 600, () => world.phase !== 'over');
    expect(world.phase).toBe('over');
  });
});

describe('asteroids in the shell', () => {
  test('sends every metric its achievements ask for, under the same name', () => {
    const h = initGame(new AsteroidsGame({ seed: 5 }));
    step(h, 30);
    const data = h.game.getScore!() as unknown as Record<string, unknown>;
    for (const key of ['maxCombo', 'totalKills', 'wave', 'lives']) {
      expect(typeof data[key]).toBe('number');
    }
    for (const a of definition.achievements ?? []) {
      expect(a.id.startsWith('asteroids-')).toBe(true);
      expect(typeof data[a.requirement.type]).toBe('number');
    }
    h.game.destroy!();
  });

  test('restart wipes refits, score and lost ships', () => {
    const game = new AsteroidsGame({ seed: 5 });
    const h = initGame(game);
    const world = (game as unknown as { world: World }).world;
    step(h, 30);
    world.upgrades.twin = 1;
    world.score = 900;
    world.lives = 1;
    world.wave = 6;
    game.restart!();
    expect(world.upgrades.twin).toBe(0);
    expect(world.lives).toBe(SHIP.lives);
    expect(world.wave).toBe(1);
    expect(game.getScore!().score).toBe(0);
    game.destroy!();
  });

  test('a trigger held into the refit screen picks nothing until pressed again', () => {
    const game = new AsteroidsGame({ seed: 5 });
    const h = initGame(game);
    const down = new Set<string>(['Space']);
    (h.services.input.isKeyPressed as jest.Mock).mockImplementation(
      (code: string) => down.has(code)
    );
    const world = (game as unknown as { world: World }).world;
    // past the announcement, so there is a field to clear
    step(h, 300);
    world.rocks.length = 0;
    step(h, 200);
    expect(world.phase).toBe('upgrade');
    down.clear();
    step(h, 2);
    down.add('Space');
    step(h, 2);
    expect(world.phase).toBe('wave');
    expect(world.totals.upgrades).toBe(1);
    game.destroy!();
  });
});
