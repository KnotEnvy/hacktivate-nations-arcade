import { createRng } from '@/games/shared/fx/juice';
import { PAD_X, ROW_Y, START_ROW } from '../content/layout';
import { PLACES } from '../content/places';
import { FrogHopGame } from '../FrogHopGame';
import { definition } from '../definition';
import { BUFFER_TIME, Crossing, DEATH_TIME, TIME_LIMIT } from '../sim/crossing';
import type { Direction, SimEvent } from '../sim/types';
import { CASUAL, PondBot, SKILLED, type BotSkill } from '../testing/bot';
import { initGame, step } from '@/games/shared/gameTestHarness';

const DT = 1 / 60;

function crossing(seed = 3): Crossing {
  return new Crossing(createRng(seed));
}

function run(sim: Crossing, seconds: number, hop: Direction | null = null): SimEvent[] {
  const out = sim.step(DT, hop);
  for (let t = DT; t < seconds; t += DT) out.push(...sim.step(DT, null));
  return out;
}

/** Remove traffic so a rule can be tested on its own. */
function quiet(sim: Crossing): void {
  sim.vehicles.length = 0;
  sim.express = null;
  sim.heron = null;
  sim.surge = null;
}

describe('hopping', () => {
  test('a hop asked for in mid-air happens on landing', () => {
    const sim = crossing();
    quiet(sim);
    sim.step(DT, 'up');
    run(sim, 0.05);
    sim.step(DT, 'left');
    run(sim, 0.4);
    expect(sim.frog.row).toBe(START_ROW - 1);
    expect(sim.frog.x).toBeLessThan(400);
  });

  test('a press older than the buffer is forgotten', () => {
    const sim = crossing();
    quiet(sim);
    sim.step(0.01, 'up');
    sim.step(0.001, 'left');
    sim.frog.t = 0;
    sim.step(BUFFER_TIME + 0.15, null);
    run(sim, 0.3);
    expect(sim.frog.x).toBe(400);
  });

  test('the far bank cannot be hopped into between coves', () => {
    const sim = crossing();
    quiet(sim);
    sim.frog.row = 1;
    sim.frog.x = (PAD_X[0] + PAD_X[1]) / 2;
    sim.platforms.push({ id: sim.platforms.length, row: 1, kind: 'log', x: 100, w: 200, speed: 0, dives: false, clock: 0, state: 'up' });
    const events = run(sim, 0.3, 'up');
    expect(events.some(e => e.type === 'bonk')).toBe(true);
    expect(sim.frog.row).toBe(1);
    expect(sim.lives).toBe(3);
  });
});

describe('hazards', () => {
  test('a vehicle costs a life and the frog returns to the start', () => {
    const sim = crossing();
    quiet(sim);
    sim.vehicles.push({ id: 0, row: 10, kind: 'car', x: 370, w: 66, speed: 0, paint: 0, quiet: 0 });
    run(sim, 0.3, 'up');
    expect(sim.lives).toBe(2);
    run(sim, DEATH_TIME);
    expect(sim.phase).toBe('play');
    expect(sim.frog.row).toBe(START_ROW);
  });

  test('a bubble shield absorbs one hit', () => {
    const sim = crossing();
    quiet(sim);
    sim.frog.shield = 8;
    sim.vehicles.push({ id: 0, row: 10, kind: 'car', x: 370, w: 66, speed: 0, paint: 0, quiet: 0 });
    run(sim, 0.3, 'up');
    expect(sim.lives).toBe(3);
    expect(sim.frog.shield).toBe(0);
  });

  test('open water drowns, and a floating log carries', () => {
    const sim = crossing();
    quiet(sim);
    sim.platforms.length = 0;
    sim.platforms.push({ id: 0, row: 5, kind: 'log', x: 330, w: 160, speed: 60, dives: false, clock: 0, state: 'up' });
    sim.frog.row = 6;
    run(sim, 0.2, 'up');
    const x = sim.frog.x;
    run(sim, 1);
    expect(sim.frog.x).toBeCloseTo(x + 60, 0);
    run(sim, 0.3, 'up');
    expect(sim.lives).toBe(2);
    expect(sim.frog.death).toBe('splash');
  });

  test('running out of time costs a life', () => {
    const sim = crossing();
    quiet(sim);
    sim.begun = true;
    const events = run(sim, TIME_LIMIT + 0.2);
    expect(events).toContainEqual(expect.objectContaining({ type: 'death', kind: 'time' }));
  });

  test('every road lane leaves a gap a frog can use', () => {
    for (const [i, place] of PLACES.entries()) {
      for (let seed = 1; seed <= 20; seed++) {
        const sim = crossing(seed);
        sim.startRound(i + 1);
        for (const row of [7, 8, 9, 10]) {
          const lane = sim.vehicles.filter(v => v.row === row).sort((a, b) => a.x - b.x);
          for (let n = 1; n < lane.length; n++) {
            const gap = lane[n].x - (lane[n - 1].x + lane[n - 1].w);
            expect([place.id, row, gap > 60]).toEqual([place.id, row, true]);
          }
        }
      }
    }
  });
});

describe('rounds and scoring', () => {
  function fillAll(sim: Crossing): void {
    quiet(sim);
    for (let i = 0; i < 5; i++) {
      sim.coves.forEach(c => (c.guard = -1));
      sim.platforms.length = 0;
      sim.platforms.push({ id: 0, row: 1, kind: 'log', x: 0, w: 800, speed: 0, dives: false, clock: 0, state: 'up' });
      sim.frog.row = 1;
      sim.frog.x = PAD_X[i];
      run(sim, 0.2, 'up');
    }
  }

  test('five coves clear the place, award stars and a spare frog, then move on', () => {
    const sim = crossing();
    sim.froglet = null;
    fillAll(sim);
    expect(sim.phase).toBe('cleared');
    expect(sim.stats).toMatchObject({ frogsRescued: 5, roundsCompleted: 1, perfectRounds: 1 });
    expect(sim.lives).toBe(4);
    expect(sim.score).toBeGreaterThan(2000);
    run(sim, 5.2);
    expect(sim.round).toBe(2);
    expect(sim.place.id).toBe(PLACES[1].id);
  });

  test('the heron strike misses a frog that has moved', () => {
    const sim = crossing();
    sim.startRound(5);
    sim.vehicles.length = 0;
    sim.frog.row = 6;
    sim.heron = { state: 'lock', t: 0.02, x: 400, y: ROW_Y[6] };
    sim.frog.x = 488;
    run(sim, 0.1);
    expect(sim.stats.heronDodges).toBe(1);
    expect(sim.lives).toBe(3);
  });
});

/** Plays until the run ends or the clock runs out. */
function play(seed: number, skill: BotSkill, limit: number) {
  const rng = createRng(seed + 100);
  const sim = new Crossing(createRng(seed));
  const bot = new PondBot(skill, rng);
  let seconds = 0;
  while (seconds < limit && sim.phase !== 'over') {
    sim.step(DT, bot.decide(sim, DT));
    if (sim.phase === 'cleared') sim.skipCleared();
    seconds += DT;
  }
  return { sim, seconds };
}

describe('balance, played by bots', () => {
  const seeds = [1, 2, 3, 4, 5, 6];

  test('a skilled player can finish the five-place tour', () => {
    const runs = seeds.map(seed => play(seed, SKILLED, 900));
    const best = Math.max(...runs.map(r => r.sim.stats.roundsCompleted));
    expect(best).toBeGreaterThanOrEqual(5);
    for (const { sim, seconds } of runs) {
      expect(sim.score).toBeLessThanOrEqual(definition.scoring!.maxScore);
      expect(sim.score).toBeLessThanOrEqual(
        definition.scoring!.scoreGrace! + definition.scoring!.maxScorePerSecond * seconds
      );
      for (const [metric, max] of Object.entries(definition.scoring!.metrics!)) {
        expect(sim.stats[metric as keyof typeof sim.stats]).toBeLessThanOrEqual(max);
      }
    }
  });

  test('a casual player brings frogs home before running out', () => {
    const runs = seeds.map(seed => play(seed, CASUAL, 300));
    const home = runs.map(r => r.sim.stats.frogsRescued);
    expect(home.reduce((a, b) => a + b, 0) / home.length).toBeGreaterThanOrEqual(4);
  });
});

describe('the cabinet', () => {
  test('reports its metrics and resets them on restart', () => {
    const h = initGame(new FrogHopGame({ seed: 5 }));
    step(h, 30);
    expect(h.game.getScore!()).toMatchObject({ roundsCompleted: 0, frogsRescued: 0, closeCallCount: 0, maxRound: 1 });
    const internal = h.game as unknown as { sim: Crossing };
    internal.sim.stats.closeCallCount = 4;
    step(h, 1);
    expect(h.game.getScore!()).toMatchObject({ closeCallCount: 4 });
    h.game.restart!();
    expect(h.game.getScore!()).toMatchObject({ closeCallCount: 0, score: 0 });
  });

  test('every achievement asks for a metric the game sends', () => {
    const sent = Object.keys(new Crossing(createRng(1)).stats);
    for (const a of definition.achievements!) {
      expect(a.id.startsWith('frog-hop-')).toBe(true);
      expect(sent).toContain(a.requirement.type);
    }
  });
});
