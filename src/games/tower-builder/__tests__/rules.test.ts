import * as C from '../core/constants';
import { leanLimit, TowerRun } from '../core/run';
import { parseSave, rankFor, RANKS } from '../state/progress';

const DT = 1 / 120;

/** Drop the block so it lands `off` pixels from the top floor's centre. */
function place(run: TowerRun, off = 0): void {
  run.trolleyX = run.floors[run.floors.length - 1].x + off;
  run.requestDrop();
  // Freeze the swing so the block lands where it was let go.
  for (let i = 0; i < 2000 && run.phase !== 'swing'; i++) {
    if (run.phase === 'done' || run.phase === 'toppling') return;
    run.update(DT);
  }
}

const calmRun = (options: { rank?: number; jobIndex?: number } = {}) =>
  new TowerRun({ seed: 7, ...options });

describe('stacking', () => {
  it('keeps the full width on a perfect and trims a rough drop', () => {
    const run = calmRun();
    place(run, 3);
    expect(run.floors[1]).toMatchObject({ w: C.BASE_WIDTH, perfect: true });
    place(run, 50);
    expect(run.floors[2].w).toBeCloseTo(C.BASE_WIDTH - 50);
    expect(run.streak).toBe(0);
  });

  it('grows the tower again on a streak of perfects', () => {
    const run = calmRun();
    place(run, 40);
    const trimmed = run.floors[1].w;
    for (let i = 0; i < 3; i++) place(run);
    expect(run.floors[run.floors.length - 1].w).toBe(trimmed + C.STREAK_GROWTH);
  });

  it('ends on a clean miss', () => {
    const run = calmRun();
    place(run);
    place(run, C.BASE_WIDTH + 5);
    expect(run.failReason).toBe('miss');
    for (let i = 0; i < 400; i++) run.update(DT);
    expect(run.phase).toBe('done');
  });

  it('topples when the top drifts past the lean limit', () => {
    const run = calmRun();
    for (let i = 0; i < 12 && !run.failReason; i++) place(run, 14);
    expect(run.failReason).toBe('lean');
    expect(Math.abs(run.floors[0].x - C.CENTER)).toBeLessThan(leanLimit(0));
    expect(run.metrics().height_reached).toBeGreaterThan(run.height);
  });

  it('lets the block in hand be held once per floor', () => {
    const run = calmRun({ rank: 2 });
    expect(run.requestHold()).toBe(true);
    expect(run.current).toBe('steel');
    expect(run.requestHold()).toBe(false);
    place(run);
    expect(run.holdUsed).toBe(false);
  });

  it('stashes a floor even when the next one is the same kind', () => {
    const run = calmRun();
    expect(run.requestHold()).toBe(true);
    expect(run.held).toBe('brick');
  });

  it('pays a job once and moves to the next', () => {
    const run = calmRun();
    const first = run.job;
    for (let i = 0; i < 12 && run.jobsDone === 0; i++) place(run);
    expect(run.jobsDone).toBe(1);
    expect(run.job).not.toEqual(first);
  });
});

describe('slow motion', () => {
  const travel = (run: TowerRun) => {
    const from = run.trolleyX;
    run.update(0.1);
    return Math.abs(run.trolleyX - from);
  };

  it('slows the world once, and only while it lasts', () => {
    const run = calmRun();
    const normal = travel(run);
    run.slowTimer = 1;
    expect(travel(run)).toBeCloseTo(normal * C.SLOWMO_SCALE);
    run.slowTimer = 0;
    expect(travel(run)).toBeCloseTo(normal);
  });

  it('does not leave a block that appeared during it moving slowly', () => {
    const run = calmRun();
    run.slowTimer = 0.2;
    place(run);
    run.slowTimer = 0;
    run.trolleyX = C.CENTER;
    expect(travel(run)).toBeCloseTo(run.swingSpeed * 0.1);
  });
});

describe('saved crew', () => {
  it('survives damaged data', () => {
    for (const raw of [null, 7, 'x', { xp: -4, best: NaN, job: '2' }]) {
      expect(parseSave(raw)).toEqual({ v: 1, xp: 0, best: 0, job: 0 });
    }
  });

  it('ranks up with experience', () => {
    expect(rankFor(0)).toBe(0);
    expect(rankFor(10_000)).toBe(RANKS.length - 1);
    expect(parseSave({ xp: 90, best: 12, job: 3 })).toEqual({
      v: 1,
      xp: 90,
      best: 12,
      job: 3,
    });
  });
});
