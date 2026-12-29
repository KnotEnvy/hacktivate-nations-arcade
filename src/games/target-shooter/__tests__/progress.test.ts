import { ALL_DRILLS, drillById } from '../content/booths';
import {
  award,
  bossOpen,
  boothOpen,
  medalFor,
  medalScores,
} from '../state/progress';
import { freshSave, parseSave } from '../state/save';
import type { ShowResult } from '../core/show';

const result = (id: string, score: number, won = true): ShowResult => ({
  mode: 'drill',
  def: drillById(id)!,
  wave: 0,
  cleared: 0,
  summary: {
    won,
    score,
    hitScore: score,
    timeBonus: 0,
    accuracyBonus: 0,
    time: 30,
    accuracy: 0.9,
    bulls: 2,
    bestCombo: 8,
    hits: 20,
    shots: 22,
    strikes: 0,
    perfectReloads: 1,
    banks: 0,
    kind: 'mouse',
    reason: won ? null : 'time',
  },
});

describe('what a result is worth', () => {
  it('banks only what beats your best, so repeats earn nothing', () => {
    const save = freshSave();
    const [silver, gold] = medalScores('warm-up', 'mouse');

    const first = award(save, result('warm-up', silver), '2026-12-29');
    expect(first).toMatchObject({ banked: silver, medal: 2, newMedals: 2 });
    expect(first.tickets).toBeGreaterThan(0);

    const again = award(save, result('warm-up', silver), '2026-12-29');
    expect(again).toMatchObject({ banked: 0, newMedals: 0, tickets: 0 });

    const better = award(save, result('warm-up', gold), '2026-12-29');
    expect(better).toMatchObject({ banked: gold - silver, newMedals: 1 });

    const lost = award(save, result('warm-up', 99999, false), '2026-12-29');
    expect(lost).toMatchObject({ banked: 0, medal: 0 });
    expect(save.drills['warm-up'].medal).toBe(3);
  });

  it('opens the boss after the five drills, and the next booth after it', () => {
    const save = freshSave();
    const booth = ALL_DRILLS.filter(d => d.booth === 0);
    for (const def of booth.filter(d => !d.boss)) {
      expect(bossOpen(save, 0)).toBe(false);
      award(save, result(def.id, 100), '2026-12-29');
    }
    expect(bossOpen(save, 0)).toBe(true);
    expect(boothOpen(save, 1)).toBe(false);
    award(save, result(booth.find(d => d.boss)!.id, 100), '2026-12-29');
    expect(boothOpen(save, 1)).toBe(true);
  });

  it('judges each way of aiming against its own scores', () => {
    for (const def of ALL_DRILLS) {
      for (const kind of ['mouse', 'touch', 'keys'] as const) {
        const [silver, gold] = medalScores(def.id, kind);
        const at = (score: number) =>
          medalFor(def.id, { ...result(def.id, score).summary, kind });
        expect([def.id, at(silver - 1), at(silver), at(gold)]).toEqual([
          def.id,
          1,
          2,
          3,
        ]);
      }
    }
  });
});

describe('the save', () => {
  it('comes back as it went', () => {
    const save = freshSave();
    award(save, result('warm-up', 9000), '2026-12-29');
    save.rifles = ['penny', 'longcase'];
    save.equipped = 'longcase';
    save.upgrades.stock = 2;
    save.touchAim = 'drag';
    expect(parseSave(JSON.parse(JSON.stringify(save)))).toEqual(save);
  });

  it('keeps what is readable of a damaged one', () => {
    for (const raw of [null, 3, 'x', [], {}]) {
      expect(parseSave(raw)).toEqual(freshSave());
    }
    const save = parseSave({
      tickets: -4,
      rifles: ['salt', 'bazooka'],
      equipped: 'longcase',
      upgrades: { stock: 99 },
      drills: {
        'warm-up': { medal: 7, best: 'lots', plays: 2.6 },
        nowhere: {},
      },
    });
    expect(save.tickets).toBe(0);
    expect(save.rifles).toEqual(['penny', 'salt']);
    expect(save.equipped).toBe('penny');
    expect(save.upgrades.stock).toBeLessThan(99);
    expect(save.drills).toEqual({
      'warm-up': { medal: 3, best: 0, time: 0, plays: 2 },
    });
  });
});
