import { createRng } from '@/games/shared/fx/juice';
import { draftBoons, schoolCount } from '../content/boons';
import { unlocked } from '../content/mastery';
import { PATHS } from '../content/paths';
import { TRIALS } from '../content/trials';
import { recordBout, snapshot, summarise } from '../flow/record';
import {
  fromCheckpoint,
  parseCheckpoint,
  toCheckpoint,
} from '../save/checkpoint';
import { parseProgress } from '../save/progress';
import { tokensHeld } from '../sim/ai';
import { newDirector, outcome, stepDirector } from '../sim/director';
import {
  afterBout,
  buildWorld,
  GAUNTLET_LENGTH,
  newRun,
  planBout,
  reinforce,
  type Run,
} from '../sim/run';
import { DIFFICULTY, STEP } from '../sim/tuning';
import { emptyIntent } from '../sim/types';
import { stepWorld } from '../sim/world';

const options = { seed: 5, lockOn: true, damageAssist: false };

const bout = (run: Run, won: boolean) => {
  const plan = planBout(run);
  const w = buildWorld(run, plan, options);
  return { plan, w, next: afterBout(run, w, plan, won) };
};

describe('gauntlet', () => {
  it('climbs nine bouts, ends on your own nemesis and is won', () => {
    const run = newRun('gauntlet', 'vela', 'gladiator', 1);
    const champions: string[] = [];
    let biggest = 0;
    for (let i = 0; i < GAUNTLET_LENGTH; i++) {
      const { plan, next } = bout(run, true);
      if (plan.champion) champions.push(plan.champion);
      biggest = Math.max(
        biggest,
        plan.rivals.length +
          plan.waves.reduce((n, wave) => n + wave.rivals.length, 0)
      );
      expect(next).toBe(i === GAUNTLET_LENGTH - 1 ? 'won' : 'draft');
    }
    expect(champions).toEqual(['ironstag', 'mirage', PATHS.vela.nemesis]);
    expect(biggest).toBe(7);
    expect(run.victory).toBe(true);
  });

  it('carries wounds forward, mended most of the way, and ends on a loss', () => {
    const run = newRun('gauntlet', 'vela', 'gladiator', 1);
    const plan = planBout(run);
    const w = buildWorld(run, plan, options);
    w.fighters[0].hp = w.fighters[0].maxHp * 0.2;
    afterBout(run, w, plan, true);
    expect(run.hp).toBeCloseTo(0.8);
    expect(bout(run, false).next).toBe('lost');
    expect(run.over).toBe(true);
  });

  it('opens the next gate only when the sand has thinned', () => {
    const run = newRun('gauntlet', 'vela', 'gladiator', 2);
    run.round = 1;
    const plan = planBout(run);
    const w = buildWorld(run, plan, options);
    const director = newDirector(run, plan);
    stepDirector(director, w, STEP);
    expect(w.fighters).toHaveLength(2);
    w.fighters[1].state = 'ko';
    stepDirector(director, w, STEP);
    expect(w.fighters).toHaveLength(4);
    expect(outcome(director, w)).toBeNull();
  });

  it('turns a champion to its next pattern as it is worn down', () => {
    const run = newRun('gauntlet', 'vela', 'gladiator', 2);
    run.round = 3;
    const plan = planBout(run);
    const w = buildWorld(run, plan, options);
    const director = newDirector(run, plan);
    const boss = w.fighters[1];
    for (const [share, phase] of [
      [0.9, 0],
      [0.5, 1],
      [0.2, 2],
    ]) {
      boss.hp = boss.maxHp * share;
      stepDirector(director, w, STEP);
      expect(boss.phase).toBe(phase);
    }
    expect(w.events.filter(e => e.t === 'phase')).toHaveLength(2);
  });
});

describe('trials', () => {
  it('sets every drill on the sand, not yet passed', () => {
    for (const trial of TRIALS) {
      const run = newRun('trials', trial.fighter, 'squire', 3);
      run.trial = trial.id;
      const plan = planBout(run);
      const w = buildWorld(run, plan, options);
      expect(w.fighters.length).toBeGreaterThan(1);
      expect(outcome(newDirector(run, plan), w)).toBeNull();
    }
    expect(TRIALS).toHaveLength(12);
  });
});

describe('checkpoints', () => {
  it('round-trips a run and refuses what it cannot play', () => {
    const run = newRun('gauntlet', 'oryx', 'champion', 1);
    bout(run, true);
    run.boons.push('steady');
    run.alt = { heavy: true };
    const cp = toCheckpoint(run, true)!;
    const stored = parseCheckpoint(JSON.parse(JSON.stringify(cp)));
    const back = fromCheckpoint(stored!, 99);
    expect(back).toMatchObject({
      kind: 'oryx',
      difficulty: 'champion',
      round: 1,
      boons: ['steady'],
      score: run.score,
    });
    expect(back.hp).toBeCloseTo(run.hp);
    expect(back.alt.heavy).toBe(true);

    expect(parseCheckpoint({ ...cp, round: 0 })).toBeNull();
    expect(parseCheckpoint({ ...cp, round: 99 })).toBeNull();
    expect(parseCheckpoint({ ...cp, kind: 'nobody' })).toBeNull();
    expect(parseCheckpoint({ ...cp, boons: ['fake'] })!.boons).toEqual([]);
  });
});

describe('tournament', () => {
  it('plays out the rest of the bracket and settles the final over three', () => {
    const run = newRun('tournament', 'sable', 'gladiator', 3);
    expect(bout(run, true).next).toBe('draft');
    expect(run.bracket!.rounds[1]).toHaveLength(4);
    expect(bout(run, true).next).toBe('draft');
    expect(run.bracket!.rounds[2]).toContain(0);
    expect(bout(run, true).next).toBe('rematch');
    expect(bout(run, false).next).toBe('rematch');
    expect(bout(run, true).next).toBe('won');
  });
});

describe('survival', () => {
  it('sends the reserve in only as room opens and brings champions', () => {
    const run = newRun('survival', 'brugg', 'gladiator', 9);
    run.round = 7;
    expect(planBout(run).champion).not.toBeNull();
    run.round = 6;
    const plan = planBout(run);
    const w = buildWorld(run, plan, options);
    const waiting = plan.reserve.length;
    expect(waiting).toBeGreaterThan(0);
    expect(reinforce(w, plan)).toBeNull();
    w.fighters[1].state = 'ko';
    expect(reinforce(w, plan)).not.toBeNull();
    expect(plan.reserve).toHaveLength(waiting - 1);
  });
});

describe('fair aggression', () => {
  it.each(['squire', 'gladiator', 'champion'] as const)(
    'never lets more than the %s limit press the player at once',
    difficulty => {
      const run = newRun('gauntlet', 'vela', difficulty, 4);
      run.round = 7;
      const w = buildWorld(run, planBout(run), options);
      const me = w.fighters[0];
      let most = 0;
      for (let i = 0; i < 60 * 25; i++) {
        me.hp = me.maxHp;
        stepWorld(w, emptyIntent(), STEP);
        w.events.length = 0;
        most = Math.max(most, tokensHeld(w, me.id));
      }
      expect(most).toBeGreaterThan(0);
      expect(most).toBeLessThanOrEqual(DIFFICULTY[difficulty].tokens);
    }
  );
});

describe('builds and mastery', () => {
  it('never offers more of a boon than can be held and wakes an oath at three', () => {
    const rng = createRng(2);
    const owned: string[] = [];
    for (let i = 0; i < 30; i++) {
      const offer = draftBoons(owned, rng);
      expect(new Set(offer.map(b => b.id)).size).toBe(offer.length);
      if (offer[0]) owned.push(offer[0].id);
      for (const b of offer) {
        expect(owned.filter(id => id === b.id).length).toBeLessThanOrEqual(
          b.max
        );
      }
    }
    const run = newRun('gauntlet', 'vela', 'gladiator', 1, [
      'wide-guard',
      'thunderclap',
      'steady',
    ]);
    expect(schoolCount(run.boons, 'mirror')).toBe(3);
    const w = buildWorld(run, planBout(run), options);
    expect(w.fighters[0].boons.has('looking-glass')).toBe(true);
  });

  it('pays mastery, frees locked fighters and says what comes next', () => {
    const p = parseProgress(null);
    const start = snapshot(p, 'vela');
    expect(unlocked('juno', p.totals)).toBe(false);
    const run = newRun('gauntlet', 'vela', 'gladiator', 1);
    for (let i = 0; i < 4; i++) {
      const plan = planBout(run);
      const w = buildWorld(run, plan, options);
      w.tally.kos = plan.rivals.length;
      afterBout(run, w, plan, true);
      recordBout(p, run, w.tally, true, !!plan.champion);
    }
    expect(unlocked('juno', p.totals)).toBe(true);
    expect(unlocked('pell', p.totals)).toBe(true);
    expect(p.best.gauntletRound).toBe(5);
    const summary = summarise(p, run, start, 60);
    expect(summary.level).toBeGreaterThan(1);
    expect(summary.unlocks).toEqual(
      expect.arrayContaining([expect.stringContaining('joins you')])
    );
    expect(summary.next).not.toBe('');
  });
});
