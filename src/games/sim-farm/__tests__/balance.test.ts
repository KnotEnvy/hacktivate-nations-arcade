// Whole campaigns and challenge farms played by scripted farmers. These hold
// the promises of the economy; the numbers are deliberately loose. The full
// sweep behind the reported table runs with PROOF=1.

import { CROP_IDS } from '../content/crops';
import { CHALLENGE_IDS, CHALLENGES, type ChallengeId } from '../content/modes';
import { GOAL_IDS } from '../content/town';
import { newFarm } from '../sim/newFarm';
import { CAMPAIGN_DAYS } from '../sim/types';
import {
  playFarm,
  summary,
  type BotOptions,
  type Strategy,
} from '../testing/bots';

const range = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

function campaign(options: BotOptions, seeds: number[]) {
  const runs = seeds.map(seed =>
    summary(
      playFarm(
        newFarm('campaign', seed),
        { ...options, seed },
        CAMPAIGN_DAYS
      )
    )
  );
  const mean = (key: 'score' | 'goals' | 'income' | 'soil') =>
    runs.reduce((sum, run) => sum + run[key], 0) / runs.length;
  return {
    runs,
    score: mean('score'),
    goals: mean('goals'),
    income: mean('income'),
    soil: mean('soil'),
  };
}

const wins = (id: ChallengeId, strategy: Strategy, seeds: number[]) =>
  seeds.filter(
    seed =>
      playFarm(
        newFarm('challenge', seed, id),
        { strategy, seed },
        CHALLENGES[id].days + 1
      ).farm.over?.won
  ).length;

describe('the three-year farm', () => {
  it('catches the ordinary player and still rewards skill', () => {
    const casual = campaign({ strategy: 'casual' }, [1, 2]);
    const sensible = campaign({ strategy: 'sensible' }, [1, 2]);
    const expert = campaign({ strategy: 'expert' }, [1, 2]);
    for (const run of casual.runs) {
      expect(run.goals).toBeGreaterThanOrEqual(3);
      expect(run.goals).toBeLessThanOrEqual(5);
    }
    expect(sensible.goals).toBeGreaterThanOrEqual(6);
    expect(expert.income).toBeGreaterThan(sensible.income * 1.1);
    expect(expert.score).toBeGreaterThan(sensible.score * 1.1);
  });

  it('pays nothing for sleeping through it', () => {
    expect(campaign({ strategy: 'idle' }, [1]).score).toBe(0);
  });
});

describe('challenge farms', () => {
  it('ask for more than they start with', () => {
    for (const id of CHALLENGE_IDS) {
      expect(CHALLENGES[id].goal.money).toBeGreaterThan(CHALLENGES[id].money);
    }
  });

  it.each(CHALLENGE_IDS)('%s yields to good farming', id => {
    expect(wins(id, 'expert', [1, 2])).toBe(2);
  });
});

const proof = process.env.PROOF === '1' ? describe : describe.skip;

proof('the whole balance (PROOF=1)', () => {
  const lines: string[] = [];
  afterAll(() => process.stdout.write(`${lines.join('\n')}\n`));

  it('holds the campaign targets over twelve seeds', () => {
    const table = new Map<Strategy, ReturnType<typeof campaign>>();
    for (const strategy of [
      'idle',
      'careless',
      'casual',
      'sensible',
      'expert',
    ] as const) {
      const c = campaign({ strategy }, range(12));
      table.set(strategy, c);
      lines.push(
        `${strategy}: income ${Math.round(c.income)} score ${Math.round(c.score)} projects ${c.goals.toFixed(1)} of ${GOAL_IDS.length} [${c.runs.map(r => r.goals).join('')}] soil ${Math.round(c.soil)}`
      );
    }
    const casual = table.get('casual')!;
    const sensible = table.get('sensible')!;
    const expert = table.get('expert')!;
    expect(casual.goals).toBeGreaterThanOrEqual(3);
    expect(casual.goals).toBeLessThanOrEqual(4.5);
    expect(sensible.goals).toBeGreaterThanOrEqual(6);
    expect(expert.income).toBeGreaterThanOrEqual(sensible.income * 1.35);
    expect(expert.score).toBeGreaterThanOrEqual(sensible.score * 1.35);
    expect(Math.max(...expert.runs.map(r => r.goals))).toBe(GOAL_IDS.length);
    expect(table.get('careless')!.goals).toBeLessThan(1);
  });

  it('has no single crop that carries a farm', () => {
    let best = { id: '', income: 0 };
    for (const id of CROP_IDS) {
      const { income } = campaign(
        { strategy: 'single', only: [id] },
        range(3)
      );
      if (income > best.income) best = { id, income };
    }
    const sensible = campaign({ strategy: 'sensible' }, range(3));
    lines.push(
      `best single crop: ${best.id} ${Math.round(best.income)} against sensible ${Math.round(sensible.income)}`
    );
    expect(best.income).toBeLessThan(sensible.income * 0.35);
  });

  it('lets habit win some challenges and skill win nearly all', () => {
    let casualTotal = 0;
    for (const id of CHALLENGE_IDS) {
      const casual = wins(id, 'casual', range(100));
      const sensible = wins(id, 'sensible', range(100));
      const expert = wins(id, 'expert', range(100));
      casualTotal += casual;
      lines.push(
        `${id}: wins of 100 casual ${casual} sensible ${sensible} expert ${expert}`
      );
      expect(expert).toBeGreaterThanOrEqual(95);
      expect(expert).toBeGreaterThanOrEqual(sensible - 3);
      expect(casual).toBeLessThan(sensible);
      if (id === 'onepair') expect(expert).toBeGreaterThanOrEqual(sensible);
    }
    expect(casualTotal / CHALLENGE_IDS.length).toBeGreaterThan(30);
  });
});
