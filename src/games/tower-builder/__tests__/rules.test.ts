import * as C from '../core/constants';
import { leanLimit, mortar, STORM_FLOOR, TowerRun } from '../core/run';
import { parseSave, rankFor, RANKS } from '../state/progress';

const DT = 1 / 120;

/** Drop the block so it lands `off` pixels from the top floor's centre. */
function place(run: TowerRun, off = 0): void {
  run.trolleyX = run.floors[run.floors.length - 1].x + off;
  run.requestDrop();
  // Freeze the swing so the block lands where it was let go.
  for (let i = 0; i < 2000 && run.phase !== 'swing'; i++) {
    if (run.phase === 'done' || run.phase === 'toppling') return;
    // Hold the tower still, so the offset asked for is the offset landed.
    run.swayAmp = 0;
    run.swayPhase = 0;
    run.update(DT);
  }
}

const calmRun = (options: { rank?: number; jobIndex?: number } = {}) =>
  new TowerRun({ seed: 7, ...options });

/** A still-air tower already `height` floors tall, its top `lean` off plumb. */
function towerAt(height: number, lean = 0): TowerRun {
  const run = calmRun();
  for (let i = 1; i <= height; i++) {
    run.floors.push({
      x: C.CENTER + (lean * i) / height,
      w: C.BASE_WIDTH,
      type: 'brick',
      perfect: false,
    });
  }
  run.wind.timer = 999;
  return run;
}

const topOf = (run: TowerRun) => run.floors[run.floors.length - 1];

describe('stacking', () => {
  it('keeps the full width on a perfect and lets wet mortar save most of a rough drop', () => {
    const run = calmRun();
    place(run, 3);
    expect(run.floors[1]).toMatchObject({ w: C.BASE_WIDTH, perfect: true });
    place(run, 50);
    expect(run.floors[2].w).toBeCloseTo(C.BASE_WIDTH - 50 * (1 - mortar(2)));
    expect(run.streak).toBe(0);
  });

  it('cuts the whole overhang once the mortar is dry', () => {
    const run = towerAt(C.FOUNDATION_FLOORS);
    place(run, 50);
    expect(topOf(run).w).toBeCloseTo(C.BASE_WIDTH - 50);
  });

  it('grows the tower again on a streak of perfects', () => {
    const run = calmRun();
    place(run, 150);
    const trimmed = run.floors[1].w;
    for (let i = 0; i < 3; i++) place(run);
    expect(topOf(run).w).toBeCloseTo(trimmed + C.STREAK_GROWTH);
  });

  it('ends on a clean miss', () => {
    const run = calmRun();
    place(run);
    place(run, C.BASE_WIDTH + 5);
    expect(run.failReason).toBe('miss');
    for (let i = 0; i < 400; i++) run.update(DT);
    expect(run.phase).toBe('done');
  });

  it('topples when a low tower goes past the lean limit', () => {
    const run = towerAt(10, leanLimit(10) - 1);
    place(run, 14);
    expect(run.failReason).toBe('lean');
    expect(run.events.map(e => e.type)).not.toContain('creak');
    // The floor that tipped it still counts as built.
    expect(run.metrics().height_reached).toBe(1);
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

describe('the storm and above', () => {
  const high = STORM_FLOOR + 6;

  it('groans once before a leaning tower goes', () => {
    const run = towerAt(high, leanLimit(high) - 1);
    place(run, 14);
    expect(run.failReason).toBeNull();
    expect(run.critical).toBe(true);
    expect(run.events.map(e => e.type)).toContain('creak');
    place(run, 14);
    expect(run.failReason).toBe('lean');
  });

  it('can be talked back with a floor on the light side', () => {
    const run = towerAt(high, leanLimit(high) - 1);
    place(run, 14);
    const over = topOf(run).x;
    place(run, -20);
    expect(topOf(run).x).toBeCloseTo(over - 20, 1);
    expect(run.critical).toBe(false);
    expect(run.failReason).toBeNull();
  });

  it('lets an off-centre floor settle the tower further over', () => {
    const run = towerAt(high, 20);
    place(run, 10);
    expect(topOf(run).x - C.CENTER).toBeCloseTo(20 + 5 + 20 * C.SETTLE_RATE);
  });

  it('shoves a floor set down in a gust', () => {
    const run = towerAt(high);
    run.wind = { state: 'blow', timer: 99, dir: 1 };
    place(run);
    expect(topOf(run).x).toBeCloseTo(C.CENTER + C.GUST_PUSH);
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

describe('the first floor', () => {
  const settle = (run: TowerRun) => {
    for (let i = 0; i < 2000 && run.phase !== 'swing'; i++) {
      if (run.phase === 'done') return;
      run.update(DT);
    }
  };
  const miss = (run: TowerRun) => place(run, C.BASE_WIDTH + 5);

  it('gets one more try, with the same floor and queue', () => {
    const run = new TowerRun({ seed: 7, rank: 5 });
    const { current, next, held, netLeft } = run;
    miss(run);
    expect(run.phase).toBe('swing');
    expect(run.failReason).toBeNull();
    expect(run).toMatchObject({ current, next, held, netLeft, height: 0 });
    expect(run.events.map(e => e.type)).toContain('retry');
  });

  it('is only given once', () => {
    const run = calmRun();
    miss(run);
    miss(run);
    expect(run.failReason).toBe('miss');
    settle(run);
    expect(run.phase).toBe('done');
  });

  it('is not given higher up', () => {
    const run = calmRun();
    place(run);
    miss(run);
    expect(run.failReason).toBe('miss');
  });
});

describe('a sliver', () => {
  it('pays at least 1 and says it was one', () => {
    const run = towerAt(C.FOUNDATION_FLOORS);
    // The floor alone would pay floor(20 × 7/200) = 0.
    place(run, C.BASE_WIDTH - C.MIN_OVERLAP - 1);
    const landed = run.events.find(e => e.type === 'land');
    expect(landed).toMatchObject({ sliver: true, points: 1 });
  });

  it('is not called one when a good part of the floor is on', () => {
    const run = towerAt(C.FOUNDATION_FLOORS);
    place(run, 60);
    expect(run.events.find(e => e.type === 'land')).toMatchObject({
      sliver: false,
      points: 14,
    });
  });
});
