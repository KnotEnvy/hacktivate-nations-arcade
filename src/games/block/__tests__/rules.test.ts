import { createRng } from '@/games/shared/fx/juice';
import { Bag } from '../logic/bag';
import { COLS, ROWS, fits, type Placed } from '../logic/board';
import {
  LOCK_DELAY,
  LOCK_RESETS,
  Round,
  type RoundEvent,
} from '../logic/round';
import { KINDS, type Kind } from '../logic/pieces';
import { Scorer } from '../logic/scoring';

const started = (seed = 3): Round => {
  const round = new Round(createRng(seed));
  round.start();
  return round;
};

/** Swap in a chosen piece where new pieces appear. */
const use = (round: Round, piece: Partial<Placed> & { kind: Kind }): void => {
  round.piece = { rot: 0, x: 3, y: 3, ...piece };
};

/** Rows written bottom first; '#' is filled. */
const lay = (round: Round, ...rows: string[]): void => {
  rows.forEach((row, i) => {
    [...row].forEach((ch, x) => {
      round.board[ROWS - 1 - i][x] = ch === '#' ? 'L' : null;
    });
  });
};

const wait = (round: Round, seconds: number): RoundEvent[] => {
  const events: RoundEvent[] = [];
  for (let t = 0; t < seconds - 1e-9; t += 1 / 60) {
    events.push(...round.update(1 / 60, [], false));
  }
  return events;
};

describe('dealing', () => {
  it('gives every shape once in each run of seven', () => {
    const bag = new Bag(createRng(11));
    for (let set = 0; set < 20; set++) {
      const seven = Array.from({ length: 7 }, () => bag.next());
      expect([...seven].sort()).toEqual([...KINDS].sort());
    }
  });

  it('deals the same pieces for the same seed', () => {
    const a = new Bag(createRng(20260101));
    const b = new Bag(createRng(20260101));
    expect(a.peek(21)).toEqual(b.peek(21));
  });
});

describe('steering', () => {
  it('nudges a piece off the wall so it can still turn', () => {
    const round = started();
    use(round, { kind: 'I', rot: 1, x: -2, y: 8 });
    expect(fits(round.board, round.piece!)).toBe(true);
    round.update(1 / 60, ['cw'], false);
    expect(round.piece!.rot).toBe(2);
    expect(fits(round.board, round.piece!)).toBe(true);
  });

  it('drops straight to the ghost and pays two points a row', () => {
    const round = started();
    const distance = round.ghostY() - round.piece!.y;
    round.update(1 / 60, ['drop'], false);
    expect(round.pieces).toBe(1);
    expect(round.score).toBe(distance * 2);
  });

  it('lets a resting piece be adjusted, but not for ever', () => {
    const round = started();
    use(round, { kind: 'O', x: 4, y: ROWS - 2 });
    wait(round, LOCK_DELAY * 0.8);
    expect(round.pieces).toBe(0);
    // Each shuffle restarts the delay only up to the limit.
    let frames = 0;
    let dir: 'left' | 'right' = 'left';
    while (round.pieces === 0 && frames < 2000) {
      round.update(0.2, [dir], false);
      dir = dir === 'left' ? 'right' : 'left';
      frames++;
    }
    expect(round.pieces).toBe(1);
    expect(frames).toBeGreaterThan(LOCK_RESETS);
    expect(frames).toBeLessThan(LOCK_RESETS + 6);
  });

  it('ignores a drop pressed just as the last piece set by itself', () => {
    const round = started();
    use(round, { kind: 'O', x: 4, y: ROWS - 2 });
    wait(round, LOCK_DELAY + 0.02);
    expect(round.pieces).toBe(1);
    round.update(1 / 60, ['drop'], false);
    expect(round.pieces).toBe(1);
    wait(round, 0.15);
    round.update(1 / 60, ['drop'], false);
    expect(round.pieces).toBe(2);
  });

  it('holds once per piece', () => {
    const round = started();
    const first = round.piece!.kind;
    round.update(1 / 60, ['hold'], false);
    expect(round.held).toBe(first);
    const second = round.piece!.kind;
    const events = round.update(1 / 60, ['hold'], false);
    expect(events.some(e => e.type === 'denied')).toBe(true);
    expect(round.piece!.kind).toBe(second);
    round.update(1 / 60, ['drop'], false);
    round.update(1 / 60, ['hold'], false);
    expect(round.piece!.kind).toBe(first);
  });
});

describe('clearing', () => {
  it('removes full rows at once and moves the stack down', () => {
    const round = started();
    lay(
      round,
      '#########.',
      '#########.',
      '#########.',
      '#########.',
      '#.........'
    );
    use(round, { kind: 'I', rot: 1, x: 7, y: 8 });
    const events = round.update(1 / 60, ['drop'], false);
    const clear = events.find(e => e.type === 'clear');
    expect(clear && clear.type === 'clear' && clear.rows).toHaveLength(4);
    expect(round.lines).toBe(4);
    expect(round.quads).toBe(1);
    expect(round.board[ROWS - 1].filter(Boolean)).toHaveLength(1);
    // The next piece is already in play: nothing waits for the effects.
    expect(events.some(e => e.type === 'spawn')).toBe(true);
  });

  it('rewards a piece turned into a slot it cannot leave', () => {
    const round = started();
    // An overhang covering a T-shaped pocket two rows deep.
    lay(round, '###.######', '##...#####', '##........');
    round.board[ROWS - 3][4] = 'L';
    round.board[ROWS - 3][5] = null;
    use(round, { kind: 'T', rot: 1, x: 2, y: ROWS - 3 });
    expect(fits(round.board, round.piece!)).toBe(true);
    round.update(1 / 60, ['cw'], false);
    expect(round.piece!.rot).toBe(2);
    round.update(1 / 60, ['drop'], false);
    expect(round.twists).toBe(1);
    expect(round.lines).toBe(2);
    expect(round.score).toBe(1200);
  });

  it('pays for clearing the whole well', () => {
    const round = started();
    lay(round, '######....');
    use(round, { kind: 'I', x: 6, y: 8 });
    round.update(1 / 60, ['drop'], false);
    expect(round.perfects).toBe(1);
    expect(round.score).toBeGreaterThan(2000);
  });

  it('raises the level every ten rows', () => {
    const round = started();
    round.lines = 9;
    lay(round, '######....', '#.........');
    use(round, { kind: 'I', x: 6, y: 8 });
    const events = round.update(1 / 60, ['drop'], false);
    expect(round.level).toBe(2);
    expect(events).toContainEqual({ type: 'levelUp', level: 2 });
  });
});

describe('scoring', () => {
  it('multiplies chains and keeps the afterglow across quiet pieces', () => {
    const scorer = new Scorer();
    const lock = (lines: number, twist = false) =>
      scorer.lock({ lines, twist, perfect: false, level: 1 }).points;
    expect(lock(4)).toBe(800);
    expect(lock(0)).toBe(0);
    expect(lock(4)).toBe(1200);
    expect(lock(4)).toBe(2400);
    expect(scorer.afterglow).toBe(3);
    lock(1);
    expect(scorer.afterglow).toBe(0);
    expect(scorer.maxCombo).toBe(3);
  });
});

describe('ending', () => {
  it('ends when a new piece has nowhere to appear', () => {
    const round = started();
    for (let y = 2; y < ROWS; y++) {
      for (let x = 0; x < COLS - 1; x++) round.board[y][x] = 'S';
    }
    const events = round.update(1 / 60, ['drop'], false);
    expect(round.over).toBe(true);
    expect(events.some(e => e.type === 'topOut')).toBe(true);
    expect(round.update(1 / 60, ['drop'], false)).toEqual([]);
  });
});
