// Long balance runs, so only on request:
//   PROOF=1 npx jest --config jest.dev.config.js src/games/bubble/__tests__/proof
// RUNS=<n> changes the number of attempts per tank and skill (default 40).

import { writeFileSync } from 'node:fs';
import { createRng } from '@/games/shared/fx/juice';
import { initGame, step } from '@/games/shared/gameTestHarness';
import { BubblePopGame } from '../BubblePopGame';
import { LEVELS } from '../content/levels';
import { BubbleRun } from '../core/run';
import { definition } from '../definition';
import { bestMove, createBot, SKILLS, type BotSkill } from '../testing/bot';
import { mouse, peek, result, settle } from '../testing/hand';

const proof = process.env.PROOF === '1' ? describe : describe.skip;
const RUNS = Number(process.env.RUNS ?? 40);
const DT = 1 / 30;

interface Attempt {
  stars: number;
  shots: number;
  combo: number;
}

/** One go at one tank; zero stars means the press won. */
function attempt(skill: BotSkill, tank: number, seed: number): Attempt {
  const run = new BubbleRun(seed, tank);
  const bot = createBot(skill, seed * 31 + 5);
  for (let i = 0; i < 60_000; i++) {
    bot.play(run, DT);
    run.update(DT);
    run.events.length = 0;
    if (run.phase === 'cleared' || run.phase === 'over') break;
  }
  return {
    stars: run.phase === 'cleared' ? run.stars : 0,
    shots: run.levelShots,
    combo: run.stats.maxCombo,
  };
}

const median = (values: number[]) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;

proof('the whole game', () => {
  it('is played from the first tank through the twelfth, retries and all', () => {
    localStorage.clear();
    jest.spyOn(Math, 'random').mockImplementation(createRng(41));
    const h = initGame(new BubblePopGame());
    const hand = mouse(h);
    step(h, 2);
    let shots = 0;
    let runs = 1;
    let score = 0;
    while (peek(h).run.levelIndex < LEVELS.length && shots < 1500) {
      settle(h);
      if (h.game.isGameOver?.()) {
        // Lost: back to the map and on from the tank reached.
        h.game.finishRun?.();
        h.game.restart?.();
        step(h, 3);
        hand.key('Space');
        step(h, 3);
        runs++;
        continue;
      }
      const move = bestMove(peek(h).run, SKILLS.good);
      if (move.swap) hand.key('ArrowDown');
      // A hand is never exact: nudge each shot by about half a degree.
      hand.shoot(move.angle + (shots % 3 ? 0.008 : -0.008));
      shots++;
      settle(h);
      score = Math.max(score, result(h).score);
    }
    process.stdout.write(
      `12 tanks in ${shots} shots over ${runs} run(s),` +
        ` last run's best combo ${result(h).max_combo}\n`
    );
    expect(peek(h).run.levelIndex).toBe(LEVELS.length);
    expect(score).toBeLessThan(definition.scoring!.maxScore);
    jest.restoreAllMocks();
  }, 300_000);
});

proof('tank balance', () => {
  it.each(Object.entries(SKILLS))(
    'reports clears and stars for a %s player',
    (name, skill) => {
      const lines = [`${name}: ${RUNS} attempts a tank`];
      const rates: number[] = [];
      LEVELS.forEach((level, tank) => {
        const all = Array.from({ length: RUNS }, (_, i) =>
          attempt(skill, tank, 1000 + i * 17 + tank)
        );
        const won = all.filter(a => a.stars > 0);
        const share = (n: number) =>
          Math.round((all.filter(a => a.stars === n).length / RUNS) * 100);
        rates.push(won.length / RUNS);
        lines.push(
          `${String(tank + 1).padStart(2)} ${level.name.padEnd(16)}` +
            ` clear ${String(Math.round((won.length / RUNS) * 100)).padStart(3)}%` +
            `  stars 3/2/1 ${share(3)}/${share(2)}/${share(1)}` +
            `  shots ${median(won.map(a => a.shots))}` +
            `  best combo ${Math.max(...all.map(a => a.combo))}`
        );
      });
      const text = lines.join('\n') + '\n';
      process.stdout.write(text);
      const out = process.env.PROOF_OUT;
      if (out) writeFileSync(`${out}-${name}.txt`, text);
      // The first four stay kind to everyone.
      for (const rate of rates.slice(0, 4)) {
        expect(rate).toBeGreaterThanOrEqual(0.9);
      }
      if (name === 'beginner') {
        // The back half is a test: none of it is a formality, none hopeless.
        for (const rate of rates.slice(6)) {
          expect(rate).toBeGreaterThanOrEqual(0.15);
          expect(rate).toBeLessThanOrEqual(0.9);
        }
        for (const rate of rates.slice(8))
          expect(rate).toBeLessThanOrEqual(0.7);
      }
      if (name === 'good' || name === 'expert') {
        for (const rate of rates) expect(rate).toBeGreaterThanOrEqual(0.8);
      }
    },
    900_000
  );
});
