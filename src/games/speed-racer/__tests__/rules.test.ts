import { createRng } from '@/games/shared/fx/juice';
import { initGame, step } from '@/games/shared/gameTestHarness';
import { validateTrustedGameSession } from '@/lib/trustedProgression';
import { STAGES } from '../content/stages';
import { definition } from '../definition';
import { Race, READY_TIME, WRECK_TIME } from '../sim/race';
import { buildTrack } from '../sim/track';
import { CARS, RIVALS } from '../sim/tuning';
import type { Car, CarKind, DriveInput, RaceEvent } from '../sim/types';
import { SpeedRacerGame } from '../SpeedRacerGame';
import { CASUAL, DriverBot, SKILLED } from '../testing/bot';

const DT = 1 / 60;
const IDLE: DriveInput = { steer: 0, throttle: false, brake: false, drift: false, fire: false, boost: false, weapon: false };

/** A race that is under way, with the road cleared so one rule can be tried. */
function underway(seed = 5): Race {
  const race = new Race(createRng(seed));
  run(race, READY_TIME + 0.05);
  quiet(race);
  return race;
}

function quiet(race: Race): void {
  race.cars = [];
  race.shots = [];
  race.hazards = [];
  race.bombs = [];
}

function run(race: Race, seconds: number, input: Partial<DriveInput> = {}, each?: () => void): RaceEvent[] {
  const out: RaceEvent[] = [];
  for (let t = 0; t < seconds; t += DT) {
    each?.();
    out.push(...race.step(DT, { ...IDLE, ...input }));
  }
  return out;
}

function place(race: Race, kind: Exclude<CarKind, 'rival'>, dz: number, x = race.player.x): Car {
  const car: Car = {
    id: 900 + race.cars.length, kind, rival: null, z: race.player.z + dz, x, speed: race.player.speed,
    bump: 0, hp: CARS[kind].hp, maxHp: CARS[kind].hp, paint: 0, age: 0, cool: 9, windup: 0,
    targetX: x, alive: true, hurt: 0, passed: false,
  };
  race.cars.push(car);
  return car;
}

describe('driving', () => {
  test('cruises on its own, flooring it is quicker and only nitro reaches top speed', () => {
    const race = underway();
    const keepClear = () => quiet(race);
    run(race, 3, {}, keepClear);
    expect(race.player.speed).toBeCloseTo(300, 0);
    run(race, 3, { throttle: true }, keepClear);
    expect(race.player.speed).toBeCloseTo(400, 0);
    race.player.nitro = 1;
    run(race, 1.5, { boost: true }, keepClear);
    expect(race.stats.max_speed).toBe(640);
  });

  test('the verge is slow going', () => {
    const race = underway();
    race.player.x = 1.25;
    run(race, 2, {}, () => quiet(race));
    expect(race.player.speed).toBeLessThanOrEqual(221);
  });

  test('holding a drift and letting go pays out a turbo', () => {
    const race = underway();
    const keepClear = () => {
      quiet(race);
      race.player.x = 0;
    };
    run(race, 2, {}, keepClear);
    run(race, 2.6, { drift: true, steer: 1 }, keepClear);
    const events = run(race, DT, {}, keepClear);
    expect(events).toContainEqual({ type: 'turbo', tier: 3 });
    expect(race.stats.big_drifts).toBe(1);
    run(race, 0.8, {}, keepClear);
    expect(race.player.speed).toBeGreaterThan(450);
  });

  test('distance is counted in metres at the speed shown', () => {
    const race = underway();
    run(race, 3, {}, () => quiet(race));
    const before = race.stats.distance;
    run(race, 6, {}, () => quiet(race));
    // 300 km/h for six seconds is 500 m.
    expect(race.stats.distance - before).toBeGreaterThan(480);
    expect(race.stats.distance - before).toBeLessThan(520);
  });
});

describe('the road fight', () => {
  test('guns take down a rammer and pay score, coins and combo', () => {
    const race = underway();
    const foe = place(race, 'ram', 40);
    const score = race.score;
    run(race, 1.2, { fire: true }, () => {
      race.hazards = [];
      foe.z = race.player.z + 40;
      race.cars = race.cars.filter(c => c === foe);
    });
    expect(race.stats.enemies_destroyed).toBe(1);
    expect(race.score - score).toBeGreaterThan(100);
    expect(race.pickups).toBe(1);
    expect(race.combo).toBe(2);
  });

  test('armoured trucks shrug off bullets but not a missile', () => {
    const race = underway();
    const truck = place(race, 'armored', 40);
    const hold = () => {
      race.cars = race.cars.filter(c => c === truck);
      truck.z = race.player.z + 40;
    };
    run(race, 1, { fire: true }, hold);
    expect(truck.alive).toBe(true);
    race.weapon = 'missile';
    race.ammo = 4;
    run(race, 0.6, { weapon: true }, hold);
    expect(truck.alive).toBe(false);
    expect(race.stats.powerups_used).toBeGreaterThan(0);
  });

  test('a swipe at the edge runs a car off the road', () => {
    const race = underway();
    race.player.x = 0.7;
    race.player.speed = 400;
    place(race, 'ram', 0, 0.99);
    run(race, 0.8, { steer: 1 }, () => (race.cars = race.cars.filter(c => c.id >= 900)));
    expect(race.stats.enemies_destroyed).toBe(1);
  });

  test('a shot costs a chassis point, three wreck the car and end a run with no spare', () => {
    const race = underway();
    const fire = () => {
      race.player.invuln = 0;
      race.shots.push({ z: race.player.z, x: race.player.x, kind: 'enemy', life: 1 });
      return race.step(DT, IDLE);
    };
    fire();
    expect(race.player.hp).toBe(2);
    fire();
    fire();
    expect(race.phase).toBe('wreck');
    const events = run(race, WRECK_TIME + 0.1);
    expect(events).toContainEqual({ type: 'over' });
    expect(race.phase).toBe('over');
  });

  test('a spare car takes over after a wreck', () => {
    const race = underway();
    race.lives = 2;
    for (let i = 0; i < 3; i++) {
      race.player.invuln = 0;
      race.shots.push({ z: race.player.z, x: race.player.x, kind: 'enemy', life: 1 });
      race.step(DT, IDLE);
    }
    run(race, WRECK_TIME + READY_TIME + 0.2);
    expect(race.phase).toBe('race');
    expect(race.lives).toBe(1);
    expect(race.player.hp).toBe(3);
  });

  test('losing three civilians ends the car', () => {
    const race = underway();
    for (let i = 0; i < 3; i++) {
      const civilian = place(race, 'civilian', 30);
      run(race, 0.6, { fire: true }, () => {
        race.cars = race.cars.filter(c => c === civilian);
        civilian.z = race.player.z + 30;
        civilian.x = race.player.x;
      });
    }
    expect(race.stats.civilians_lost).toBe(3);
    expect(race.phase).toBe('wreck');
    expect(race.wreckCause).toBe('civilians');
  });

  test('driving into the back of the supply truck loads a weapon', () => {
    const race = underway();
    const van = place(race, 'van', 6);
    van.paint = 1;
    const events = run(race, 0.2);
    expect(events).toContainEqual({ type: 'dock', weapon: 'oil' });
    expect(race.weapon).toBe('oil');
    expect(race.stats.van_pickups).toBe(1);
  });
});

describe('the campaign', () => {
  test('the road joins up with itself so laps have no step in them', () => {
    const track = buildTrack();
    expect(track.segments[0].y1).toBeCloseTo(track.segments[track.segments.length - 1].y2, 5);
    expect(track.starts).toHaveLength(STAGES.length);
  });

  test('crossing into the next section pays a bonus and repairs the car', () => {
    const race = underway();
    race.player.z = race.track.starts[1] - 2;
    race.player.hp = 1;
    const events = run(race, 0.2);
    expect(events.some(e => e.type === 'stageClear' && e.next === 1)).toBe(true);
    expect(race.stats.sections_cleared).toBe(1);
    expect(race.stats.unique_sections_visited).toBe(2);
    expect(race.stats.perfect_sections).toBe(1);
    expect(race.player.hp).toBe(2);
  });

  test('a rival turns up and can be knocked out', () => {
    const race = underway();
    race.player.z = race.track.starts[1] - 2;
    run(race, 0.2);
    race.player.z += 700;
    const arrival = run(race, 0.1);
    expect(arrival).toContainEqual({ type: 'rival', rival: 'vesper' });
    const rival = race.rival!;
    expect(rival.maxHp).toBe(RIVALS.vesper.hp);
    rival.hp = 1;
    run(race, 1.5, { fire: true }, () => {
      race.hazards = [];
      if (rival.alive) {
        rival.z = race.player.z + 30;
        rival.x = race.player.x;
      }
    });
    expect(race.stats.rivals_beaten).toBe(1);
  });

  test('a practised driver finishes the whole lap and beats Nox', () => {
    let noxBeaten = 0;
    for (const seed of [2, 3, 7]) {
      const race = new Race(createRng(seed));
      const bot = new DriverBot(SKILLED, createRng(seed + 99));
      for (let t = 0; t < 420 && race.phase !== 'over' && race.lap === 1; t += DT) race.step(DT, bot.decide(race, DT));
      expect(race.stats.sections_cleared).toBe(STAGES.length);
      noxBeaten += race.stats.nox_beaten;
    }
    expect(noxBeaten).toBeGreaterThan(0);
  });

  test('a beginner gets past the first minute', () => {
    for (const seed of [1, 4, 6]) {
      const race = new Race(createRng(seed));
      const bot = new DriverBot(CASUAL, createRng(seed + 99));
      for (let t = 0; t < 60; t += DT) race.step(DT, bot.decide(race, DT));
      expect(race.phase).not.toBe('over');
    }
  });
});

describe('the cabinet', () => {
  test('reports honest numbers that the server limits accept', () => {
    const game = new SpeedRacerGame({ seed: 11 });
    const h = initGame(game);
    step(h, 600);
    const result = game.getScore();
    const data = result as unknown as Record<string, number>;
    expect(data.distance).toBeGreaterThan(600);
    expect(data.distance).toBeLessThan(1200);
    expect(data.max_speed).toBeLessThanOrEqual(640);
    const metrics = Object.fromEntries(Object.entries(data).filter(([key]) => key in definition.scoring!.metrics!));
    expect(() =>
      validateTrustedGameSession({ gameId: 'speed-racer', score: result.score, pickups: result.pickups, timePlayedMs: result.timePlayedMs, metrics })
    ).not.toThrow();
  });

  test('restart wipes the run', () => {
    const game = new SpeedRacerGame({ seed: 11 });
    initGame(game);
    for (let i = 0; i < 900; i++) game.update(DT);
    game.restart();
    const after = game.getScore() as unknown as Record<string, number>;
    expect(after.score).toBe(0);
    expect(after.distance).toBe(0);
    expect(after.sections_cleared).toBe(0);
    expect(after.unique_sections_visited).toBe(1);
  });

  test('an untouched wheel ends the run, and the summary draws', () => {
    const game = new SpeedRacerGame({ seed: 3 });
    const h = initGame(game);
    step(h, 120);
    for (let i = 0; i < 9000 && !game.isGameOver(); i++) game.update(DT);
    expect(game.isGameOver()).toBe(true);
    expect(() => game.render(h.ctx)).not.toThrow();
  });

  test('every achievement asks for a number the game sends', () => {
    const game = new SpeedRacerGame({ seed: 1 });
    initGame(game);
    const data = game.getScore() as unknown as Record<string, unknown>;
    for (const a of definition.achievements!) expect(typeof data[a.requirement.type]).toBe('number');
  });
});
