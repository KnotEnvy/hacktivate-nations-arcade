import { holeName, holePickups, medalFor, roundScore, totals, underParPickups } from '../logic/scoring';
import { golfSave, parseSave, recordHole, recordRound, savedMedalPoints } from '../logic/save';
import { HOLES } from '../content/holes';
import { compileCourse, rollOut, speedForPower } from '../logic/physics';
import { replay } from '../testing/bot';
import { SOLUTIONS } from '../testing/solutions';

describe('the course', () => {
  it('can be played inside par, hole by hole', () => {
    expect(SOLUTIONS).toHaveLength(HOLES.length);
    HOLES.forEach((hole, i) => {
      const strokes = replay(hole, SOLUTIONS[i]);
      expect([hole.name, strokes !== null && strokes <= hole.par]).toEqual([hole.name, true]);
    });
  });

  it('has gold within reach on every hole, and harder than silver', () => {
    HOLES.forEach((hole, i) => {
      expect([hole.name, SOLUTIONS[i].length <= hole.gold]).toEqual([hole.name, true]);
      expect(hole.gold).toBeLessThan(hole.silver);
      expect(hole.silver).toBeLessThanOrEqual(hole.par);
    });
  });

  it('rolls further for more power, evenly', () => {
    const course = compileCourse(HOLES[0]);
    const tee = HOLES[0].tee;
    const run = (power: number) => rollOut(course, tee, 0, power, 0).ball.x - tee.x;
    // Short putts stay on the flat in front of the tee.
    const [a, b, c] = [run(0.08), run(0.13), run(0.18)];
    expect(b - a).toBeGreaterThan(20);
    expect(Math.abs(c - b - (b - a))).toBeLessThan(6);
    expect(speedForPower(1)).toBeGreaterThan(speedForPower(0.5));
  });
});

describe('scoring', () => {
  it('awards medals by each hole target and names scores around par', () => {
    const target = { par: 4, gold: 2, silver: 3 };
    expect([1, 2, 3, 4, 5, 6].map(s => medalFor(s, target))).toEqual([3, 3, 2, 1, 1, 0]);
    expect(medalFor(0, target)).toBe(0);
    expect(holeName(1, 3)).toBe('Hole in one!');
    expect(holeName(2, 3)).toBe('Birdie!');
    expect(holeName(6, 3)).toBe('3 over');
  });

  it('pays for good holes and rounds, never below nothing', () => {
    expect(holePickups(1, 3)).toBe(100);
    expect(holePickups(2, 3)).toBe(25);
    expect(underParPickups(28, 31)).toBe(60);
    expect(underParPickups(33, 31)).toBe(0);
    const two = { par: 2, gold: 1, silver: 2 };
    const three = { par: 3, gold: 2, silver: 3 };
    expect(roundScore([8, 8, 8], [two, two, two], 0)).toBe(360);
    expect(roundScore([8], [two], 0)).toBeGreaterThanOrEqual(0);
    expect(totals([1, 4], [two, three])).toMatchObject({ strokes: 5, par: 5, holeInOnes: 1, golds: 1, medalPoints: 4 });
  });
});

describe('the save', () => {
  it('keeps the medals and balls that older scores earned', () => {
    // Saved before medals were stored: under par was gold on every hole.
    const best = HOLES.map(h => h.par - 1);
    const save = parseSave({ version: 1, best, bestRound: 22, rounds: 2, ball: 'eight' });
    expect(savedMedalPoints(save)).toBe(27);
    expect(save.ball).toBe('eight');
    golfSave.store(save);
    const again = golfSave.load();
    recordHole(again, 8, 8);
    expect(savedMedalPoints(again)).toBe(27);
  });

  it('gives a new score only what it earns now', () => {
    const save = parseSave(null);
    HOLES.forEach((h, i) => recordHole(save, i, h.par - 1));
    golfSave.store(save);
    expect(savedMedalPoints(golfSave.load())).toBe(HOLES.reduce((sum, h) => sum + medalFor(h.par - 1, h), 0));
    expect(savedMedalPoints(save)).toBeLessThan(27);
  });

  it('survives damage', () => {
    for (const raw of [null, 3, 'x', [], { best: 'no', bestRound: -4, ball: 'nope' }, { best: [1e9, -2, null] }]) {
      const save = parseSave(raw);
      expect(save.best).toHaveLength(HOLES.length);
      expect(save.best.every(n => n >= 0 && n <= 8)).toBe(true);
      expect(save.ball).toBe('classic');
    }
  });

  it('keeps the best of each hole and round through storage', () => {
    const save = parseSave(null);
    recordHole(save, 0, 3);
    recordHole(save, 0, 1);
    recordHole(save, 0, 5);
    recordRound(save, 33);
    recordRound(save, 30);
    recordRound(save, 40);
    golfSave.store(save);
    const loaded = golfSave.load();
    expect(loaded.best[0]).toBe(1);
    expect(loaded).toMatchObject({ bestRound: 30, rounds: 3 });
    expect(savedMedalPoints(loaded)).toBe(3);
  });
});
