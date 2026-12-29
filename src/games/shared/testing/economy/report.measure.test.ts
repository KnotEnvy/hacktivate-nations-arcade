// Writes the before/after table from the recorded runs:
//   PROOF=1 npx jest --config jest.dev.config.js economy/report

import { mkdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { getGameDefinition } from '@/games/definitions';
import { PLAYABLE_GAME_CATALOG } from '@/lib/gameCatalog';
import { LEVELS, proof } from './record';
import { RECORDED, TARGETS, ratesFor } from './rates';

proof('report', () => {
  it('writes the table', () => {
    const n = (value: number) => Math.round(value).toLocaleString('en-US');
    const three = (values: number[]) => values.map(n).join(' / ');
    const rows = [...PLAYABLE_GAME_CATALOG]
      .sort((a, b) => a.tier - b.tier)
      .map(game => {
        const { before, after } = ratesFor(game.id);
        const payout = getGameDefinition(game.id)!.payout!;
        const settings = [
          `${payout.scorePerCoin} pts/coin`,
          `${payout.coinsPerPickup}/pickup`,
          payout.maxCoinsPerMinute ? `max ${payout.maxCoinsPerMinute}/min` : 'no ceiling',
        ].join(', ');
        const average = after.average.perMinute;
        const off = Math.round((average / TARGETS[game.tier] - 1) * 100);
        return [
          game.id,
          game.tier,
          three(LEVELS.map(l => before[l].perMinute)),
          three(LEVELS.map(l => before[l].perRun)),
          three(LEVELS.map(l => after[l].perMinute)),
          three(LEVELS.map(l => after[l].perRun)),
          `${off >= 0 ? '+' : ''}${off}%`,
          (after.good.perMinute / after.beginner.perMinute).toFixed(1),
          three(LEVELS.map(l => after[l].seconds)),
          String(RECORDED[game.id].average.length),
          settings,
        ];
      });
    const head = [
      'game', 'tier', 'before /min (beg/avg/good)', 'before /run', 'after /min', 'after /run',
      'avg vs target', 'good÷beg', 'seconds /run', 'runs', 'settings',
    ];
    const table = [head, head.map(() => '---'), ...rows].map(r => `| ${r.join(' | ')} |`).join('\n');
    const dir = process.env.ECONOMY_OUT ?? join(homedir(), '.cache/hacktivate-economy');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'table.md'), `${table}\n`);
  });
});
