// The medal thresholds against the simulated shooters, on every drill. Minutes
// long, so only `PROOF=1` runs it; it prints the rates it measured.

import { ALL_DRILLS } from '../content/booths';
import { buildLoadout, noUpgrades } from '../content/rifles';
import { difficultyById } from '../content/rules';
import { DrillRun } from '../core/drill';
import type { InputKind } from '../core/types';
import { medalFor } from '../state/progress';
import { Bot, SKILLS } from '../testing/bots';

const proof = process.env.PROOF === '1' ? it : it.skip;
const RUNS = Number(process.env.RUNS ?? 40);
const INPUTS = ['mouse', 'touch', 'keys'] as const;
const WHO = ['beginner', 'average', 'expert'] as const;
const MEDALS = ['bronze', 'silver', 'gold'] as const;

/** Share of runs reaching at least bronze, silver and gold. */
function rates(id: string, who: (typeof WHO)[number], kind: InputKind) {
  const def = ALL_DRILLS.find(d => d.id === id)!;
  const reached = [0, 0, 0];
  for (let n = 0; n < RUNS; n++) {
    const run = new DrillRun(def, {
      load: buildLoadout('penny', noUpgrades()),
      difficulty: difficultyById('standard'),
      // Not the seeds the thresholds were set from.
      seed: 50_000 + n * 31,
      assist: true,
    });
    const bot = new Bot(SKILLS[who], kind, 900 + n * 29);
    for (let i = 0; i < 60 * 240 && run.status === 'live'; i++) {
      run.step(1 / 60, bot.act(run, 1 / 60));
    }
    const medal = medalFor(id, run.summary());
    for (let m = 0; m < medal; m++) reached[m] += 1 / RUNS;
  }
  return reached;
}

proof(
  'asks the same skill for a medal however you aim',
  () => {
    const table = new Map<string, number[]>();
    const lines: string[] = [];
    const goldless: string[] = [];
    for (const kind of INPUTS) {
      for (const def of ALL_DRILLS) {
        for (const who of WHO) {
          const got = rates(def.id, who, kind);
          table.set(`${kind} ${who} ${def.id}`, got);
          if (who === 'expert' && got[2] === 0) {
            goldless.push(`${kind} ${def.id}`);
          }
        }
      }
    }
    const mean = (kind: InputKind, who: string, medal: number) =>
      ALL_DRILLS.reduce(
        (sum, d) => sum + table.get(`${kind} ${who} ${d.id}`)![medal],
        0
      ) / ALL_DRILLS.length;
    for (const kind of INPUTS) {
      MEDALS.forEach((medal, m) => {
        const shares = WHO.map(who => Math.round(mean(kind, who, m) * 100));
        lines.push(`${kind} ${medal} ${shares.join(' / ')} %`);
      });
    }
    process.stdout.write(
      `beginner / average / expert, ${RUNS} runs a drill\n${lines.join('\n')}\n` +
        `no expert gold seen: ${goldless.join(', ') || 'none'}\n`
    );

    expect(mean('mouse', 'beginner', 1)).toBeGreaterThan(0.18);
    expect(mean('mouse', 'beginner', 1)).toBeLessThan(0.32);
    for (const kind of ['touch', 'keys'] as const) {
      for (const who of WHO) {
        for (const m of [1, 2]) {
          expect(mean(kind, who, m)).toBeLessThanOrEqual(
            mean('mouse', who, m) + 0.05
          );
        }
      }
    }
    for (const kind of INPUTS) {
      expect(mean(kind, 'expert', 2)).toBeGreaterThan(0.5);
      expect(mean(kind, 'beginner', 0)).toBeGreaterThan(0.85);
    }
  },
  3_600_000
);
