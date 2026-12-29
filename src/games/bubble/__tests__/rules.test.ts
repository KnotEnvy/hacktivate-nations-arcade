import { LEVELS, fillLevel } from '../content/levels';
import { MAX_ANGLE, MIN_ANGLE, trace } from '../core/aim';
import { Board } from '../core/board';
import {
  cellY,
  lastSafeRow,
  LINE_Y,
  R,
  WALL_L,
  WALL_R,
} from '../core/geometry';
import { BubbleRun } from '../core/run';
import { parseSave, withClear } from '../state/progress';

const DT = 1 / 120;

function settle(run: BubbleRun): void {
  for (let i = 0; i < 2000; i++) {
    if (run.phase !== 'flight' && run.phase !== 'load') return;
    run.update(DT);
  }
}

describe('the board', () => {
  it('pops three of a colour and drops what was hanging from them', () => {
    const board = new Board();
    board.set(0, 0, 'red');
    board.set(0, 1, 'red');
    board.set(1, 0, 'blue');
    board.set(0, 8, 'green');
    const { popped, dropped } = board.land('red', { r: 0, c: 2 });
    expect(popped).toHaveLength(3);
    expect(dropped.map(b => b.kind)).toEqual(['blue']);
    expect(board.colored).toBe(1);
  });

  it('keeps a pair', () => {
    const board = new Board();
    board.set(0, 0, 'red');
    expect(board.land('red', { r: 0, c: 1 }).popped).toHaveLength(0);
    expect(board.size).toBe(2);
  });

  it('never matches stone, but lets it fall', () => {
    const board = new Board();
    board.set(0, 0, 'stone');
    board.set(0, 1, 'stone');
    expect(board.land('red', { r: 0, c: 2 }).popped).toHaveLength(0);
    board.set(0, 5, 'blue');
    board.set(0, 6, 'blue');
    board.set(1, 5, 'stone');
    expect(board.land('blue', { r: 0, c: 7 }).dropped).toHaveLength(1);
  });

  it('lets the prism take every bubble of the colour it struck', () => {
    const board = new Board();
    board.set(0, 0, 'red');
    board.set(0, 9, 'red');
    board.set(0, 4, 'blue');
    board.land('rainbow', { r: 1, c: 0 }, { r: 0, c: 0, kind: 'red' });
    expect(board.all().map(b => b.kind)).toEqual(['blue']);
  });
});

describe('aiming', () => {
  it('stays inside the walls and banks off them', () => {
    const board = new Board();
    let bounced = 0;
    for (let a = MIN_ANGLE; a <= MAX_ANGLE; a += 0.05) {
      const { path } = trace(board, a, 0);
      for (const p of path.slice(1)) {
        expect(p.x).toBeGreaterThanOrEqual(WALL_L + R - 0.01);
        expect(p.x).toBeLessThanOrEqual(WALL_R - R + 0.01);
      }
      if (path.length > 2) bounced++;
    }
    expect(bounced).toBeGreaterThan(5);
  });

  it('lands the shot in the cell the preview showed', () => {
    const run = new BubbleRun(11, 3);
    run.current = 'red';
    const promised = trace(run.board, -2.6, run.drop).cell;
    run.fire(-2.6);
    settle(run);
    const there = run.board.get(promised.r, promised.c);
    // Either it is sitting there, or it popped as part of a match.
    expect(there ? there.kind : run.stats.hits).toBeTruthy();
  });
});

describe('the press', () => {
  it('comes down after enough misses and ends the run at the line', () => {
    const run = new BubbleRun(5, 0);
    let drops = 0;
    for (let shot = 0; shot < 200 && run.phase !== 'over'; shot++) {
      // A colour no tank has: every shot is a miss.
      run.current = 'purple';
      run.board.set(0, 0, 'red');
      run.fire(-Math.PI / 2 + (shot % 9) * 0.12 - 0.5);
      settle(run);
      for (const b of run.board.all()) {
        if (b.kind === 'purple') run.board.remove(b.r, b.c);
      }
      drops = run.drop;
    }
    expect(drops).toBeGreaterThan(0);
    expect(run.phase).toBe('over');
    expect(cellY(run.board.lowestRow, run.drop) + R).toBeGreaterThan(
      LINE_Y - R
    );
  });
});

/** Fire a colour the tank cannot match, then take it off the board again. */
function miss(run: BubbleRun): void {
  run.current = 'purple';
  run.fire(-Math.PI / 2);
  settle(run);
  for (const b of run.board.all()) {
    if (b.kind === 'purple') run.board.remove(b.r, b.c);
  }
}

describe('a miss', () => {
  it('halves the combo and leaves the best one standing', () => {
    const run = new BubbleRun(5, 0);
    run.combo = run.stats.maxCombo = 9;
    run.comboLeft = 3;
    miss(run);
    expect(run.combo).toBe(4);
    expect(run.stats.maxCombo).toBe(9);
    expect(run.events).toContainEqual({ type: 'slip', combo: 4, was: 9 });
    miss(run);
    miss(run);
    miss(run);
    expect(run.combo).toBe(0);
    expect(run.comboLeft).toBe(0);
  });
});

describe('the later tanks', () => {
  it('leaves the first four on misses alone', () => {
    expect(LEVELS.slice(0, 4).map(l => l.creep)).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
    for (const level of LEVELS.slice(6)) expect(level.creep).toBeGreaterThan(1);
  });

  it('move the press on a shot count, hit or miss', () => {
    const run = new BubbleRun(5, 7);
    for (let shot = 0; shot < (run.level.creep ?? 0); shot++) {
      // Only the shot count may move it here.
      run.pressure = 0;
      miss(run);
    }
    expect(run.drop).toBe(1);
  });
});

it('carries an unused special into the next tank', () => {
  const run = new BubbleRun(2, 0);
  run.next = 'bomb';
  run.startLevel(1);
  expect(run.next).toBe('bomb');
});

describe('the twelve tanks', () => {
  it.each(LEVELS.map((level, i) => [i + 1, level] as const))(
    'tank %i hangs together above the line',
    (_, level) => {
      const board = new Board();
      fillLevel(board, level);
      const designed = level.rows.join('').replace(/\./g, '').length;
      expect(board.size).toBe(designed);
      expect(board.lowestRow).toBeLessThanOrEqual(lastSafeRow(0) - 2);
    }
  );
});

describe('saved tanks', () => {
  it('survives damaged data', () => {
    for (const raw of [null, 4, 'x', { unlocked: -1, stars: 'no' }]) {
      const save = parseSave(raw);
      expect(save.unlocked).toBe(0);
      expect(save.stars).toEqual(LEVELS.map(() => 0));
      expect(save.best).toBe(0);
    }
    expect(parseSave({ unlocked: 99, stars: [9] }).unlocked).toBe(12);
  });

  it('opens the next tank and keeps the best stars', () => {
    let save = withClear(parseSave({ best: 40 }), 0, 3);
    save = withClear(save, 0, 1);
    expect(save).toMatchObject({ unlocked: 1, best: 40 });
    expect(save.stars[0]).toBe(3);
    expect(parseSave(JSON.parse(JSON.stringify(save)))).toEqual(save);
  });
});
