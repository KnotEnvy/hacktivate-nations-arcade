// Long balance runs, so only on request:
//   PROOF=1 npx jest --config jest.dev.config.js src/games/tower-builder/__tests__/proof
// RUNS=<n> changes the number of runs per player (default 200).

import { writeFileSync } from 'node:fs';
import { biomeIndex } from '../content/biomes';
import { TowerRun } from '../core/run';
import { createBot, SKILLS, type BotSkill } from '../testing/bot';

const proof = process.env.PROOF === '1' ? describe : describe.skip;
const RUNS = Number(process.env.RUNS ?? 200);
const DT = 1 / 120;

function playRun(skill: BotSkill, seed: number, rank: number) {
  const run = new TowerRun({ seed, rank });
  const press = createBot(skill, seed * 13 + 1);
  let landed = 0;
  let perfect = 0;
  for (let i = 0; i < 120 * 900 && run.phase !== 'done'; i++) {
    if (press(run, DT)) run.requestDrop();
    run.update(DT);
    for (const event of run.events) {
      if (event.type !== 'land') continue;
      landed++;
      if (event.quality === 'perfect') perfect++;
    }
    run.events.length = 0;
  }
  return {
    floors: run.placed,
    seconds: run.time,
    score: run.score,
    coins: run.pickups,
    landed,
    perfect,
    lean: run.failReason === 'lean',
    stormy: biomeIndex(run.placed) >= 3,
  };
}

const pick = (values: number[], at: number) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) * at)] ?? 0;
};

function measure(name: string, skill: BotSkill, rank: number) {
  const all = Array.from({ length: RUNS }, (_, i) =>
    playRun(skill, 500 + i * 7, rank)
  );
  const floors = all.map(r => r.floors);
  const stormy = all.filter(r => r.stormy);
  const percent = (part: number, whole: number) =>
    whole ? Math.round((part / whole) * 100) : 0;
  const seconds = Math.round(
    pick(
      all.map(r => r.seconds),
      0.5
    )
  );
  const stormLean = percent(stormy.filter(r => r.lean).length, stormy.length);
  const line = [
    name.padEnd(22),
    `floors med ${pick(floors, 0.5)} p10 ${pick(floors, 0.1)} p90 ${pick(floors, 0.9)}`,
    `secs med ${seconds}`,
    `score ${pick(
      all.map(r => r.score),
      0.5
    )}`,
    `coins ${pick(
      all.map(r => r.coins),
      0.5
    )}`,
    `perfect ${percent(
      all.reduce((sum, r) => sum + r.perfect, 0),
      all.reduce((sum, r) => sum + r.landed, 0)
    )}%`,
    `lean ends ${percent(all.filter(r => r.lean).length, RUNS)}%`,
    `(${stormLean}% of ${stormy.length} reaching the storm)`,
  ].join('  ');
  return { line, seconds, stormLean };
}

proof('tower balance', () => {
  it.each([0, 5])(
    'keeps first runs short of a minute and makes the storm lean count, rank %i',
    rank => {
      const read = Object.fromEntries(
        Object.entries(SKILLS).map(([name, skill]) => [
          name,
          measure(name, skill, rank),
        ])
      );
      // The same hands with their eyes off the level.
      const blind = (['average', 'good', 'expert'] as const).map(name =>
        measure(
          `${name}, meter ignored`,
          { ...SKILLS[name], reads: false },
          rank
        )
      );
      const text =
        [
          `rank ${rank}, ${RUNS} runs a player`,
          ...Object.values(read).map(r => r.line),
          ...blind.map(r => r.line),
        ].join('\n') + '\n';
      process.stdout.write(text);
      const out = process.env.PROOF_OUT;
      if (out) writeFileSync(`${out}-rank${rank}.txt`, text);

      expect(read.beginner.seconds).toBeGreaterThanOrEqual(45);
      expect(read.beginner.seconds).toBeLessThanOrEqual(62);
      expect(read.expert.seconds).toBeLessThanOrEqual(rank ? 120 : 103);
      for (const [i, name] of (
        ['average', 'good', 'expert'] as const
      ).entries()) {
        expect(blind[i].stormLean).toBeGreaterThanOrEqual(20);
        expect(read[name].stormLean).toBeLessThanOrEqual(15);
      }
    },
    900_000
  );
});
