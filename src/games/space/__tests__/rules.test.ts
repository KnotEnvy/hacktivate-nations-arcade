import { createRng } from '@/games/shared/fx/juice';
import { initGame, step } from '@/games/shared/gameTestHarness';
import { SHIP } from '../data/constants';
import { STAGES, WAVES_PER_STAGE } from '../data/stages';
import { UPGRADES } from '../data/upgrades';
import { definition } from '../definition';
import { hurtPlayer } from '../sim/player';
import { World } from '../sim/world';
import { SpaceShooterGame } from '../SpaceShooterGame';
import { planSpace } from '../testing/bot';

const IDLE = {
  left: false,
  right: false,
  up: false,
  down: false,
  fire: false,
  bomb: false,
  dragX: 0,
  dragY: 0,
};

function newWorld(seed = 1337): World {
  const world = new World(createRng(seed));
  world.startWave(0);
  return world;
}

/** Steps with the test bot flying and the hull topped up, so tuning cannot strand it. */
function fly(world: World, until: () => boolean, seconds: number): void {
  let keys: string[] = [];
  for (let frame = 0; frame < seconds * 60 && !until(); frame++) {
    if (frame % 6 === 0) keys = planSpace(world);
    world.player.hull = world.player.maxHull;
    world.step(1 / 60, {
      ...IDLE,
      left: keys.includes('ArrowLeft'),
      right: keys.includes('ArrowRight'),
      up: keys.includes('ArrowUp'),
      down: keys.includes('ArrowDown'),
      fire: true,
      bomb: keys.includes('KeyB') && frame % 6 === 0,
    });
    world.events.length = 0;
  }
}

describe('space rules', () => {
  test('a run starts on a full hull', () => {
    const { player } = newWorld();
    expect(player.hull).toBe(player.maxHull);
    expect(player.maxHull).toBe(SHIP.startHull);
  });

  test('a stage opens on its title before the first squadron arrives', () => {
    const world = newWorld();
    fly(world, () => false, 2.4);
    expect(world.enemies).toHaveLength(0);
    fly(world, () => false, 0.6);
    expect(world.enemies.length).toBeGreaterThan(0);
  });

  test('a wave is not cleared before every squadron has arrived', () => {
    const world = newWorld();
    const squads = STAGES[0].waves[0].squads.length;
    const seen = new Set<number>();
    for (let frame = 0; frame < 60 * 60 && world.wave === 0; frame++) {
      world.player.invulnerable = 1;
      // shoot everything down the moment it appears
      for (const e of world.enemies) seen.add(e.squad);
      world.enemies.length = 0;
      world.step(1 / 60, IDLE);
    }
    expect(world.wave).toBe(1);
    expect(seen.size).toBe(squads);
  });

  test('losing a plate costs a gun level and grants mercy time', () => {
    const world = newWorld();
    world.player.level = 3;
    hurtPlayer(world);
    hurtPlayer(world);
    expect(world.player.hull).toBe(world.player.maxHull - 1);
    expect(world.player.level).toBe(2);
    expect(world.player.invulnerable).toBeGreaterThan(1);
  });

  test('dying ends in "over" and freezes the score', () => {
    const world = newWorld();
    world.player.hull = 1;
    hurtPlayer(world);
    expect(world.phase).toBe('dying');
    const score = world.score;
    for (let i = 0; i < 180; i++) world.step(1 / 60, IDLE);
    expect(world.phase).toBe('over');
    expect(world.score).toBe(score);
    expect(world.totals.wavesCompleted).toBe(0);
  });

  test('a whole tour of four stages can be flown through the hangar', () => {
    const world = newWorld();
    for (let stage = 1; stage <= STAGES.length; stage++) {
      fly(world, () => world.phase === 'debrief', 600);
      expect(world.phase).toBe('debrief');
      world.finishDebrief();
      const before = world.wallet;
      const price = world.priceOf(0);
      if (price !== null && price <= before) {
        expect(world.buy(0)).toBe(true);
        expect(world.wallet).toBe(before - price);
      }
      world.launch();
      expect(world.stage).toBe(stage + 1);
    }
    expect(world.totals.bossesDefeated).toBe(STAGES.length);
    expect(world.totals.wavesCompleted).toBe(STAGES.length * WAVES_PER_STAGE);
    // salvage is banked once, never re-counted from the running total
    expect(world.wallet).toBeLessThanOrEqual(world.coins);
  });

  test('an upgrade stops selling at its cap', () => {
    const world = newWorld();
    world.phase = 'hangar';
    world.wallet = 100_000;
    for (let i = 0; i < 20; i++) world.buy(0);
    expect(world.upgrades.maxHp).toBe(UPGRADES[0].maxLevel);
    expect(world.priceOf(0)).toBeNull();
  });
});

describe('space in the shell', () => {
  test('sends every metric its achievements ask for, under the same name', () => {
    const h = initGame(new SpaceShooterGame({ seed: 5 }));
    step(h, 30);
    const data = h.game.getScore!() as unknown as Record<string, unknown>;
    const sent = { ...data, ...(data.extendedGameData as object) };
    for (const key of [
      'waves_completed',
      'bosses_defeated',
      'max_stage',
      'enemies_destroyed',
      'powerups_collected',
      'survival_time',
      ...(definition.achievements ?? []).map(a => a.requirement.type),
    ]) {
      expect(typeof sent[key]).toBe('number');
    }
    for (const a of definition.achievements ?? []) {
      expect(a.id.startsWith('space-')).toBe(true);
    }
    h.game.destroy!();
  });

  test('restart wipes the hangar, the wallet and the score', () => {
    const game = new SpaceShooterGame({ seed: 5 });
    const h = initGame(game);
    const world = (game as unknown as { world: World }).world;
    step(h, 30);
    world.upgrades.maxHp = 3;
    world.wallet = 500;
    world.score = 900;
    game.restart!();
    expect(world.upgrades.maxHp).toBe(0);
    expect(world.wallet).toBe(0);
    expect(world.player.maxHull).toBe(SHIP.startHull);
    expect(game.getScore!().score).toBe(0);
    game.destroy!();
  });

  test('a bomb key held from the Start press does not fire', () => {
    const game = new SpaceShooterGame({ seed: 5 });
    const h = initGame(game);
    (h.services.input.isKeyPressed as jest.Mock).mockImplementation(
      (code: string) => code === 'KeyB'
    );
    game.restart!();
    const world = (game as unknown as { world: World }).world;
    const bombs = world.player.bombs;
    step(h, 30);
    expect(world.player.bombs).toBe(bombs);
    game.destroy!();
  });
});
