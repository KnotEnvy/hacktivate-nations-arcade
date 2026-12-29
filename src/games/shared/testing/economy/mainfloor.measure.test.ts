// Payout measurement: the Main Floor tier. See record.ts to run it.

import { createRng } from '@/games/shared/fx/juice';
import { createPilot, pickRefit, SKILLS as ROCKS } from '@/games/asteroids/testing/bot';
import { World as AsteroidWorld } from '@/games/asteroids/sim/world';
import { applyRoll, newGame, postedScore, scoreSheet, type LaneState } from '@/games/bowling/logic/scoring';
import { scoreBonus } from '@/games/bowling/logic/match';
import { Crossing } from '@/games/frog-hop/sim/crossing';
import { PondBot } from '@/games/frog-hop/testing/bot';
import { Bot as CavernBot } from '@/games/platform-adventure/testing/bot';
import { World as SpaceWorld } from '@/games/space/sim/world';
import { planSpace } from '@/games/space/testing/bot';
import { Race } from '@/games/speed-racer/sim/race';
import { DriverBot } from '@/games/speed-racer/testing/bot';
import { LEVELS, LONG, RUNS, proof, record, seeded, seedRandom, type Level, type Sample } from './record';

const DT = 1 / 60;
const measure = (name: string, play: (level: Level, seed: number) => Sample, runs = RUNS) =>
  proof(name, () => {
    it.each(LEVELS)('%s', level => {
      record(name, level, Array.from({ length: runs }, (_, i) => play(level, 7 + i * 13)));
    }, LONG);
  });

// ---- Retro Strike: one match, ball by ball, with pins drawn from a skill -----
// The extra seconds are the rival's turns, about half of them skipped.

/** How many pins this bowler fells with the next ball. */
function drawnPins(skill: { strike: number; spare: number }, state: LaneState, rng: () => number): number {
  const standing = state.standing;
  if (state.fresh) {
    if (rng() < skill.strike) return 10;
    // Most misses leave a pin or two; weak bowlers leave more.
    const r = rng() + skill.spare * 0.35;
    if (r > 0.95) return 9;
    if (r > 0.66) return 8;
    if (r > 0.42) return 7;
    if (r > 0.24) return 6;
    return rng() < 0.5 ? 5 : 3;
  }
  // Big leaves are harder to clear.
  const odds = skill.spare * (standing <= 2 ? 1 : standing <= 4 ? 0.82 : 0.55);
  if (rng() < odds) return standing;
  return Math.min(standing - 1, Math.floor(rng() * standing * (0.6 + skill.spare * 0.5)));
}

const BOWL = {
  beginner: { skill: { strike: 0.08, spare: 0.2 }, perBall: 9 },
  average: { skill: { strike: 0.22, spare: 0.45 }, perBall: 8 },
  good: { skill: { strike: 0.5, spare: 0.75 }, perBall: 8 },
};

measure('bowling', (level, seed) => {
  const { skill, perBall } = BOWL[level];
  const rng = seeded(seed);
  const rolls: number[] = [];
  let state = newGame();
  let pickups = 0;
  let streak = 0;
  while (state.frame < 10) {
    const fresh = state.fresh;
    const pins = drawnPins(skill, state, rng);
    const outcome = applyRoll(state, pins);
    rolls.push(pins);
    state = outcome.state;
    // The match's own coin rules (logic/match.ts).
    if (outcome.strike) {
      streak++;
      pickups += 10 + (streak === 3 ? 25 : streak > 3 ? 15 : 0);
    } else {
      if (fresh) streak = 0;
      if (outcome.spare) pickups += 5;
    }
  }
  const score = postedScore(scoreSheet(rolls));
  return { score, pickups: pickups + scoreBonus(score), seconds: rolls.length * perBall + 45 };
}, 300);

// ---- Space Shooter: the suite's planner, deciding less often ----------------

const PILOT = {
  beginner: { every: 20, lapse: 0.3 },
  average: { every: 11, lapse: 0.13 },
  good: { every: 6, lapse: 0.03 },
};

measure('space', (level, seed) => {
  const skill = PILOT[level];
  const rng = seeded(seed);
  const world = new SpaceWorld(createRng(seed));
  world.startWave(0);
  let keys: string[] = [];
  let seconds = 0;
  for (let frame = 0; frame < 60 * 900 && world.phase !== 'over'; frame++) {
    if (world.phase === 'debrief') world.finishDebrief();
    if (world.phase === 'hangar') {
      for (let i = 0; i < 6; i++) while (world.buy(i));
      world.launch();
      seconds += 20;
    }
    if (frame % skill.every === 0) keys = rng() < skill.lapse ? ['Space'] : planSpace(world);
    world.step(DT, {
      left: keys.includes('ArrowLeft'),
      right: keys.includes('ArrowRight'),
      up: keys.includes('ArrowUp'),
      down: keys.includes('ArrowDown'),
      fire: true,
      bomb: keys.includes('KeyB') && frame % skill.every === 0,
      dragX: 0,
      dragY: 0,
    });
    world.events.length = 0;
    seconds += DT;
  }
  return { score: world.score, pickups: world.coins, seconds };
});

// ---- Asteroids: the suite's pilots ------------------------------------------

const ROCK_LEVEL = { beginner: 'beginner', average: 'casual', good: 'strong' } as const;

measure('asteroids', (level, seed) => {
  seedRandom(seed);
  const world = new AsteroidWorld(createRng(seed));
  world.reset();
  const pilot = createPilot(ROCKS[ROCK_LEVEL[level]], seed + 5);
  let warped = false;
  let seconds = 0;
  for (let frame = 0; frame < 60 * 900 && world.phase !== 'over'; frame++) {
    if (world.phase === 'upgrade') {
      world.chooseUpgrade(pickRefit(world));
      seconds += 8;
    }
    const keys = pilot(world, DT);
    const warp = keys.includes('ShiftLeft');
    world.step(DT, {
      left: keys.includes('ArrowLeft'),
      right: keys.includes('ArrowRight'),
      thrust: keys.includes('ArrowUp'),
      brake: keys.includes('ArrowDown'),
      fire: keys.includes('Space'),
      warp: warp && !warped,
    });
    warped = warp;
    world.events.length = 0;
    seconds += DT;
  }
  jest.restoreAllMocks();
  return { score: world.score, pickups: world.pickups, seconds };
});

// ---- Frog Hop ---------------------------------------------------------------

const FROG = {
  beginner: { think: 0.5, margin: 0.1, careless: 0.035 },
  average: { think: 0.34, margin: 0.14, careless: 0.012 },
  good: { think: 0.18, margin: 0.22, careless: 0.002 },
};

measure('frog-hop', (level, seed) => {
  const sim = new Crossing(createRng(seed));
  const bot = new PondBot(FROG[level], createRng(seed + 3));
  let seconds = 0;
  while (seconds < 900 && sim.phase !== 'over') {
    sim.step(DT, bot.decide(sim, DT));
    (sim as unknown as { events: unknown[] }).events.length = 0;
    if (sim.phase === 'cleared') sim.skipCleared();
    seconds += DT;
  }
  return { score: sim.score, pickups: sim.stats.coinsCollected, seconds };
}, 30);

// ---- Speed Racer ------------------------------------------------------------

const DRIVER = {
  beginner: { think: 0.55, sight: 45, tricks: false, careless: 0.12 },
  average: { think: 0.36, sight: 55, tricks: false, careless: 0.05 },
  good: { think: 0.15, sight: 110, tricks: true, careless: 0.005 },
};

measure('speed-racer', (level, seed) => {
  const race = new Race(createRng(seed));
  const bot = new DriverBot(DRIVER[level], createRng(seed + 99));
  let seconds = 0;
  while (seconds < 900 && race.phase !== 'over') {
    race.step(DT, bot.decide(race, DT));
    (race as unknown as { events: unknown[] }).events.length = 0;
    seconds += DT;
  }
  return { score: race.score, pickups: race.pickups, seconds };
});

// ---- Crystal Caverns: the whole story by the suite's bot --------------------
// The bot moves without hesitation and takes every gem; collect.ts turns this
// one run into the three levels of human pace.

proof('platform-adventure', () => {
  it('story', () => {
    const bot = new CavernBot({ gemsIn: [0, 1, 2, 3, 4] });
    bot.play(() => bot.game.isGameOver(), 1500);
    const run = bot.game.getScore!();
    record('platform-adventure-bot', 'average', [
      { score: run.score, pickups: run.pickups, seconds: run.timePlayedMs / 1000 },
    ]);
  }, LONG);
});
