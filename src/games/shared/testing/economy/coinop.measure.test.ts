// Payout measurement: the Coin Op tier. See record.ts to run it.

import { Scorer } from '@/games/block/logic/scoring';
import { levelFor } from '@/games/block/logic/modes';
import { BubbleRun } from '@/games/bubble/core/run';
import { createBot, SKILLS as BUBBLE } from '@/games/bubble/testing/bot';
import { ColorRun } from '@/games/color-drop/logic/run';
import { playRun as playColor, type Skill as ColorSkill } from '@/games/color-drop/testing/players';
import { HOLES, TOTAL_PAR } from '@/games/mini-golf/content/holes';
import { holePickups, roundScore, underParPickups } from '@/games/mini-golf/logic/scoring';
import { TowerRun } from '@/games/tower-builder/core/run';
import { createBot as createBuilder, SKILLS as BUILDER } from '@/games/tower-builder/testing/bot';
import { LEVELS, LONG, RUNS, proof, record, seeded, type Level, type Sample } from './record';

const measure = (name: string, play: (level: Level, seed: number) => Sample, runs = RUNS) =>
  proof(name, () => {
    it.each(LEVELS)('%s', level => {
      record(name, level, Array.from({ length: runs }, (_, i) => play(level, 7 + i * 13)));
    }, LONG);
  });

// ---- Block Puzzle: CLIMB, from its own scorer -------------------------------

const BLOCK = {
  beginner: { linesPerMinute: 9, minutes: 3, sizes: [0.82, 0.15, 0.03, 0] },
  average: { linesPerMinute: 17, minutes: 4.5, sizes: [0.62, 0.23, 0.08, 0.07] },
  good: { linesPerMinute: 28, minutes: 6, sizes: [0.3, 0.2, 0.1, 0.4] },
};

measure('puzzle', (level, seed) => {
  const skill = BLOCK[level];
  const rng = seeded(seed);
  const minutes = skill.minutes * (0.6 + rng() * 0.8);
  const target = skill.linesPerMinute * minutes;
  const meanSize = skill.sizes.reduce((sum, share, i) => sum + share * (i + 1), 0);
  const scorer = new Scorer();
  let lines = 0;
  let score = 0;
  while (lines < target) {
    let roll = rng();
    let size = 1;
    while (size < 4 && roll > skill.sizes[size - 1]) roll -= skill.sizes[size++ - 1];
    // Ten cells a row, four a piece; the pieces between clears break a combo.
    const pieces = Math.max(1, Math.round((2.5 * meanSize) + (rng() - 0.5)));
    for (let p = 1; p < pieces; p++) {
      score += 2 * Math.round(4 + rng() * 10);
      if (rng() < 0.7) scorer.lock({ lines: 0, twist: false, perfect: false, level: levelFor(lines) });
    }
    score += scorer.lock({ lines: size, twist: false, perfect: false, level: levelFor(lines) }).points;
    lines += size;
  }
  return { score, pickups: lines, seconds: minutes * 60 };
}, 60);

// ---- Color Drop: the suite's players, with time to think --------------------

const COLOR: Record<Level, { skill: ColorSkill; seconds: number }> = {
  beginner: { skill: 'casual', seconds: 6.5 },
  average: { skill: 'keen', seconds: 6 },
  good: { skill: 'planner', seconds: 7 },
};

measure('color-drop', (level, seed) => {
  const { skill, seconds } = COLOR[level];
  // players.ts reports the run, not its pickups: read them off the finished run.
  const swaps = jest.spyOn(ColorRun.prototype, 'swap');
  const result = playColor(seed, skill);
  const { stats } = swaps.mock.contexts.at(-1) as ColorRun;
  jest.restoreAllMocks();
  return {
    score: result.score,
    pickups: stats.specialGems + stats.levelsCleared * 3,
    seconds: result.turns * seconds,
  };
}, 40);

// ---- Tower Builder ----------------------------------------------------------

measure('tower-builder', (level, seed) => {
  const run = new TowerRun({ seed, rank: 0 });
  const press = createBuilder(BUILDER[level], seed * 13 + 1);
  for (let i = 0; i < 120 * 900 && run.phase !== 'done'; i++) {
    if (press(run, 1 / 120)) run.requestDrop();
    run.update(1 / 120);
    run.events.length = 0;
  }
  return { score: run.score, pickups: run.pickups, seconds: run.time };
}, 40);

// ---- Mini Golf: a stroke card at each level, scored by its own rules --------
// Shares of holes finishing with an ace, then -1, par, +1, +2, +3.

const GOLF = {
  beginner: { shares: [0, 0.03, 0.2, 0.3, 0.27, 0.2], perStroke: 9 },
  average: { shares: [0.02, 0.17, 0.45, 0.25, 0.09, 0.02], perStroke: 8 },
  good: { shares: [0.07, 0.4, 0.42, 0.1, 0.01, 0], perStroke: 9 },
};
const OVER = [-9, -1, 0, 1, 2, 3];

measure('mini-golf', (level, seed) => {
  const skill = GOLF[level];
  const rng = seeded(seed);
  const card: number[] = [];
  let pickups = 0;
  let seconds = 0;
  for (const hole of HOLES) {
    let roll = rng();
    let i = 0;
    while (i < OVER.length - 1 && roll > skill.shares[i]) roll -= skill.shares[i++];
    const strokes = i === 0 ? 1 : Math.max(2, hole.par + OVER[i]);
    card.push(strokes);
    pickups += holePickups(strokes, hole.par);
    seconds += strokes * skill.perStroke + 7;
  }
  const strokes = card.reduce((sum, n) => sum + n, 0);
  pickups += underParPickups(strokes, TOTAL_PAR);
  return { score: roundScore(card, HOLES.map(h => h.par), pickups), pickups, seconds };
}, 200);

// ---- Bubble Pop: tank after tank until the press wins -----------------------

measure('bubble', (level, seed) => {
  const run = new BubbleRun(seed, 0);
  const bot = createBot(BUBBLE[level], seed * 31 + 5);
  const dt = 1 / 30;
  let seconds = 0;
  while (seconds < 1200 && run.phase !== 'over' && run.levelIndex < 12) {
    bot.play(run, dt);
    run.update(dt);
    run.events.length = 0;
    seconds += dt;
  }
  return { score: run.score, pickups: 0, seconds };
}, 12);
