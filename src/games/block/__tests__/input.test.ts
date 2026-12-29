import { ARR, AutoRepeat, DAS } from '../input/autoRepeat';
import { Gestures, type Gesture } from '../input/gestures';

const FRAME = 1 / 120;

const hold = (
  repeat: AutoRepeat,
  seconds: number,
  left: boolean,
  right: boolean
): number => {
  let moved = 0;
  for (let t = 0; t < seconds - 1e-9; t += FRAME) {
    moved += repeat.update(FRAME, left, right);
  }
  return moved;
};

describe('held direction', () => {
  it('steps once on a tap', () => {
    const repeat = new AutoRepeat();
    expect(hold(repeat, DAS * 0.8, false, true)).toBe(1);
  });

  it('repeats after the delay and can cross the well quickly', () => {
    const repeat = new AutoRepeat();
    const moved = hold(repeat, DAS + ARR * 5.5, false, true);
    expect(moved).toBe(1 + 6);
  });

  it('lets the latest key win and resumes the older one without a burst', () => {
    const repeat = new AutoRepeat();
    hold(repeat, DAS + ARR * 3, true, false);
    expect(repeat.update(FRAME, true, true)).toBe(1);
    const back = repeat.update(FRAME, true, false);
    expect(Math.abs(back)).toBeLessThanOrEqual(1);
    expect(hold(repeat, ARR * 3, true, false)).toBeLessThan(0);
  });
});

/** Drag along the points, one per `ms`, then lift. */
const drag = (points: [number, number][], ms: number): Gesture[] => {
  const g = new Gestures();
  const out: Gesture[] = [];
  g.down(points[0][0], points[0][1], 0);
  let t = 0;
  for (const [x, y] of points.slice(1)) {
    t += ms / 1000;
    out.push(...g.move(x, y, t));
  }
  out.push(...g.up(t));
  return out;
};

describe('touch gestures', () => {
  it('reads a short touch as a turn, even with a little drift', () => {
    expect(
      drag(
        [
          [100, 100],
          [108, 110],
        ],
        90
      )
    ).toEqual(['turn']);
  });

  it('slides one column per stretch of sideways travel and never drops', () => {
    const slide = drag(
      [
        [100, 100],
        [130, 112],
        [160, 150],
        [195, 260],
      ],
      20
    );
    expect(slide.every(a => a === 'right')).toBe(true);
    expect(slide).toHaveLength(3);
  });

  it('drops only on a quick downward flick', () => {
    expect(
      drag(
        [
          [100, 100],
          [102, 150],
          [104, 230],
        ],
        50
      )
    ).toContain('drop');
    const slow = drag(
      [
        [100, 100],
        [100, 130],
        [100, 160],
        [100, 190],
        [100, 220],
      ],
      150
    );
    expect(slow).not.toContain('drop');
    expect(slow.filter(a => a === 'soft').length).toBeGreaterThan(1);
  });

  it('takes an unhurried flick as long as the finger leaves moving', () => {
    const points: [number, number][] = [[100, 100]];
    for (let i = 1; i <= 6; i++) points.push([100, 100 + i * 22]);
    expect(drag(points, 50)).toContain('drop'); // 0.30 s
  });

  it('never drops for a finger that stopped before lifting', () => {
    const points: [number, number][] = [
      [100, 100],
      [100, 160],
      [100, 200],
      [100, 200],
      [100, 200],
      [100, 200],
      [100, 200],
    ];
    expect(drag(points, 40)).not.toContain('drop'); // 0.24 s
  });

  it('measures a drag in the cells of the cabinet in use', () => {
    const g = new Gestures();
    g.reach = { dead: 24, column: 63, row: 63, flick: 90, hold: 90 };
    g.down(100, 100, 0);
    expect(g.move(225, 100, 0.1)).toEqual(['right']);
    expect(g.move(227, 100, 0.2)).toEqual(['right']);
  });

  it('holds on a swipe up, once', () => {
    expect(
      drag(
        [
          [100, 300],
          [100, 220],
          [100, 120],
        ],
        40
      )
    ).toEqual(['hold']);
  });

  it('cannot drop or turn a piece that arrived under the finger', () => {
    const g = new Gestures();
    g.down(100, 100, 0);
    g.pieceChanged();
    g.move(100, 220, 0.05);
    expect(g.up(0.08)).toEqual([]);
  });
});
