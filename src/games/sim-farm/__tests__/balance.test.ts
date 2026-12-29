// Whole campaigns and challenge farms played by scripted farmers. These hold
// the promises of the economy; the numbers are deliberately loose.

import { CROP_IDS } from '../content/crops';
import { CHALLENGE_IDS, CHALLENGES } from '../content/modes';
import { newFarm } from '../sim/newFarm';
import { CAMPAIGN_DAYS } from '../sim/types';
import { playFarm, summary, type BotOptions } from '../testing/bots';

const SEEDS = [1, 2, 4];

function campaign(options: BotOptions) {
  const runs = SEEDS.map(seed =>
    summary(playFarm(newFarm('campaign', seed), { ...options, seed }, CAMPAIGN_DAYS))
  );
  const mean = (key: 'score' | 'goals' | 'income') =>
    runs.reduce((sum, run) => sum + run[key], 0) / runs.length;
  return { runs, score: mean('score'), goals: mean('goals'), income: mean('income') };
}

describe('the three-year farm', () => {
  const expert = campaign({ strategy: 'expert' });
  const sensible = campaign({ strategy: 'sensible' });
  const casual = campaign({ strategy: 'casual' });

  it('pays for skill', () => {
    expect(sensible.income).toBeGreaterThan(casual.income * 4);
    expect(expert.income).toBeGreaterThan(sensible.income);
    expect(sensible.goals).toBeGreaterThanOrEqual(6);
    expect(casual.goals).toBeLessThan(3);
  });

  it('can be finished completely', () => {
    expect(Math.max(...expert.runs.map(run => run.goals))).toBe(9);
  });

  it('pays nothing for sleeping through it', () => {
    expect(campaign({ strategy: 'idle' }).score).toBe(0);
  });

  it('has no single crop that carries a farm', () => {
    const best = Math.max(
      ...CROP_IDS.map(id => campaign({ strategy: 'single', only: [id] }).income)
    );
    expect(best).toBeLessThan(sensible.income * 0.35);
  });
});

describe('challenge farms', () => {
  const wins = (id: (typeof CHALLENGE_IDS)[number], strategy: 'casual' | 'expert') =>
    [1, 2, 3, 4, 5].filter(
      seed =>
        playFarm(
          newFarm('challenge', seed, id),
          { strategy, seed },
          CHALLENGES[id].days + 1
        ).farm.over?.won
    ).length;

  it.each(CHALLENGE_IDS)('%s yields to good farming, not to guesswork', id => {
    expect(wins(id, 'expert')).toBeGreaterThanOrEqual(2);
    expect(wins(id, 'casual')).toBeLessThanOrEqual(2);
  });
});
