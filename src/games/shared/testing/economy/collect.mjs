// Turns the raw runs written by the *.measure.test.ts files into the small
// recorded set payout.test.ts reads. Run after measuring:
//   node src/games/shared/testing/economy/collect.mjs
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAW = process.env.ECONOMY_OUT ?? join(homedir(), '.cache/hacktivate-economy');
const OUT = join(dirname(fileURLToPath(import.meta.url)), 'samples.json');
const KEEP = 12;
const LEVELS = ['beginner', 'average', 'good'];

/** Up to KEEP runs spread evenly over the range of scores. */
const thin = runs => {
  const sorted = [...runs].sort((a, b) => a.score - b.score || a.pickups - b.pickups);
  if (sorted.length <= KEEP) return sorted;
  return Array.from({ length: KEEP }, (_, i) => sorted[Math.floor(((i + 0.5) * sorted.length) / KEEP)]);
};

const tidy = run => ({
  score: Math.round(run.score),
  pickups: Math.round(run.pickups),
  seconds: Math.round(run.seconds),
});

const samples = {};
for (const file of readdirSync(RAW).sort()) {
  const match = /^(.+)\.(beginner|average|good)\.json$/.exec(file);
  if (!match) continue;
  const [, game, level] = match;
  samples[game] ??= {};
  samples[game][level] = thin(JSON.parse(readFileSync(join(RAW, file), 'utf8'))).map(tidy);
}

// Platform Adventure's only bot plays the story perfectly, so people are
// estimated from it: how much of its score they find, and how much longer
// they take about it.
const [bot] = samples['platform-adventure-bot']?.average ?? [];
if (bot) {
  const person = (share, slower) => [
    tidy({ score: bot.score * share, pickups: bot.pickups * share, seconds: bot.seconds * slower }),
  ];
  samples['platform-adventure'] = {
    beginner: person(0.15, 1.5),
    average: person(0.6, 2.5),
    good: person(0.85, 1.5),
  };
  delete samples['platform-adventure-bot'];
}

const body = Object.keys(samples)
  .sort()
  .map(game => {
    const levels = LEVELS.map(l => `    ${JSON.stringify(l)}: ${JSON.stringify(samples[game][l])}`);
    return `  ${JSON.stringify(game)}: {\n${levels.join(',\n')}\n  }`;
  });
writeFileSync(OUT, `{\n${body.join(',\n')}\n}\n`);
console.log(`${Object.keys(samples).length} games -> ${OUT}`);
