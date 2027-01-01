// A phone held upright gets a tall field. It must be the same game: the same
// moves on the same squares pay the same, turning the phone mid-run keeps the
// run, and everything on the tall canvas can be read and pressed.

import { MinesweeperGame } from '../MinesweeperGame';
import { definition } from '../definition';
import { Board, DIFFICULTY_ORDER, type Difficulty } from '../systems/Board';
import {
  cellCentre,
  hitTest,
  intersects,
  TALL_CELL,
  viewToShow,
  type FieldLayout,
  type Rect,
  type ViewAt,
  computeLayout,
} from '../systems/Layout';
import type { Hint } from '../systems/Solver';
import type { KeyCursor } from '../systems/KeyCursor';
import { initGame, step } from '@/games/shared/gameTestHarness';

jest.mock('../systems/device', () => ({
  isSmallScreen: () => true,
  isTouchScreen: () => true,
}));

/**
 * A 320px phone shows the 800-wide canvas at 0.4, the smallest there is:
 * 44 css px is 110 units, 32 css px is 80 and 11 css px is 28.
 */
const BUTTON = 110;
const TEXT = 28;
/** The canvas heights the shell hands the phones measured, and the limits. */
const HEIGHTS = [1200, 1240, 1420, 1580, 1650];
const DT = 1 / 60;

interface Internals {
  gameState: string;
  board: Board;
  layout: FieldLayout;
  view: ViewAt;
  flagMode: boolean;
  cursor: KeyCursor;
  hint: Hint | null;
}

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A game with a finger (and keys) on it, on a canvas of the given height. */
function rig(height: number, difficulty: Difficulty = 'easy', seed = 7) {
  localStorage.clear();
  localStorage.setItem('minesweeper_difficulty', difficulty);
  jest.spyOn(Math, 'random').mockImplementation(seeded(seed));
  const h = initGame(new MinesweeperGame());
  h.game.resize?.(800, height);
  const touches: Array<{ id: number; x: number; y: number }> = [];
  const keys = new Set<string>();
  (h.services.input.getTouches as jest.Mock).mockImplementation(() =>
    touches.map(t => ({ ...t }))
  );
  (h.services.input.isKeyPressed as jest.Mock).mockImplementation(
    (code: string) => keys.has(code)
  );
  step(h, 1);
  const g = h.game as unknown as Internals;
  const tap = (p: { x: number; y: number }, frames = 3) => {
    touches.splice(0, 1, { id: 1, ...p });
    step(h, frames);
    touches.length = 0;
    step(h, 1);
  };
  const drag = (
    from: { x: number; y: number },
    to: { x: number; y: number },
    holdFrames = 0
  ) => {
    for (let i = 0; i <= 8; i++) {
      const k = i / 8;
      touches.splice(0, 1, {
        id: 1,
        x: from.x + (to.x - from.x) * k,
        y: from.y + (to.y - from.y) * k,
      });
      step(h, 1);
    }
    step(h, holdFrames);
    touches.length = 0;
    step(h, 1);
  };
  const key = (code: string) => {
    keys.add(code);
    step(h, 1);
    keys.delete(code);
    step(h, 1);
  };
  return { h, g, tap, drag, key };
}

type Rig = ReturnType<typeof rig>;

const middle = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** The window's middle square: on the field whatever the layout. */
const midSquare = (g: Internals) => ({
  row: Math.floor(g.board.rows / 2),
  col: Math.floor(g.board.cols / 2),
});

/**
 * Press a square, bringing it into the window by the map first if need be.
 * Every move takes the same frames on every layout, so the clock agrees.
 */
function press(r: Rig, row: number, col: number, frames = 3): void {
  const { g, tap } = r;
  if (g.layout.map && viewToShow(g.layout, row, col)) {
    const m = g.layout.map.board;
    tap({
      x: m.x + ((col + 0.5) / g.layout.cols) * m.w,
      y: m.y + ((row + 0.5) / g.layout.rows) * m.h,
    });
  } else {
    step(r.h, 4);
  }
  expect(viewToShow(g.layout, row, col)).toBeNull();
  tap(cellCentre(g.layout, row, col), frames);
}

const squares = (b: Board) =>
  b.cells.flatMap((line, row) => line.map((cell, col) => ({ row, col, cell })));

/**
 * A whole field by touch: two flags (one held, one by the switch), then every
 * safe square, or a mine at move `loseAt`. `turnAt` turns the phone over at
 * that move, and back three later.
 */
function playField(
  height: number,
  difficulty: Difficulty,
  seed: number,
  opts: { turnAt?: number; loseAt?: number } = {}
) {
  const r = rig(height, difficulty, seed);
  const { g, tap, h } = r;
  const other = height > 600 ? 600 : 1420;
  const first = midSquare(g);
  press(r, first.row, first.col);
  expect(g.gameState).toBe('playing');
  const [a, b] = squares(g.board).filter(s => s.cell.mine);
  press(r, a.row, a.col, Math.ceil(0.6 / DT));
  expect(a.cell.flagged).toBe(true);
  tap(middle(g.layout.flagSwitch));
  press(r, b.row, b.col);
  expect(b.cell.flagged).toBe(true);
  tap(middle(g.layout.flagSwitch));

  for (let move = 0; g.gameState === 'playing'; move++) {
    if (move === opts.turnAt) h.game.resize?.(800, other);
    if (opts.turnAt !== undefined && move === opts.turnAt + 3) {
      h.game.resize?.(800, height);
    }
    const next = squares(g.board).find(s =>
      move === opts.loseAt
        ? s.cell.mine && !s.cell.flagged
        : !s.cell.mine && !s.cell.revealed
    )!;
    press(r, next.row, next.col);
    expect(move).toBeLessThan(400);
  }
  for (let i = 0; i < 600 && !h.game.isGameOver?.(); i++) step(h, 1);
  expect(h.game.isGameOver?.()).toBe(true);
  const result = {
    score: h.game.getScore!(),
    field: squares(g.board)
      .map(
        s =>
          (s.cell.mine ? 4 : 0) +
          (s.cell.flagged ? 2 : 0) +
          (s.cell.revealed ? 1 : 0)
      )
      .join(''),
  };
  jest.restoreAllMocks();
  return result;
}

afterEach(() => {
  jest.restoreAllMocks();
  localStorage.clear();
});

describe('the upright field', () => {
  it('is asked for by the definition', () => {
    expect(definition.upright).toBe(true);
  });

  for (const height of HEIGHTS) {
    it(`stacks every field and control on a ${height} tall canvas`, () => {
      for (const difficulty of DIFFICULTY_ORDER) {
        const { g } = rig(height, difficulty);
        const L = g.layout;
        const canvas = { x: 0, y: 0, w: 800, h: height };
        const inside = (r: Rect, outer: Rect) => {
          expect(r.x).toBeGreaterThanOrEqual(outer.x);
          expect(r.y).toBeGreaterThanOrEqual(outer.y);
          expect(r.x + r.w).toBeLessThanOrEqual(outer.x + outer.w);
          expect(r.y + r.h).toBeLessThanOrEqual(outer.y + outer.h);
        };
        for (const r of [L.header, L.well, L.window, L.housing, L.footer]) {
          inside(r, canvas);
        }
        inside(L.window, L.well);
        expect(intersects(L.header, L.well)).toBe(false);
        expect(intersects(L.housing, L.footer)).toBe(false);
        // The field takes the width.
        expect(L.window.w).toBeGreaterThanOrEqual(720);
        if (difficulty === 'easy') {
          expect(L.scroll).toBe(false);
          expect(L.window).toEqual(L.board);
          expect(L.cell).toBeGreaterThanOrEqual(TALL_CELL);
        } else {
          expect(L.scroll).toBe(true);
          expect(L.cell).toBeGreaterThanOrEqual(TALL_CELL);
          // At least eight rows of squares on the shortest phone.
          expect(L.window.h).toBeGreaterThanOrEqual(8 * L.cell);
        }

        const keys = [
          L.flagSwitch,
          L.hintKey,
          ...DIFFICULTY_ORDER.map(id => L.keys[id]),
          ...(L.map ? [L.map.hit] : []),
        ];
        for (const r of keys) {
          expect(Math.min(r.w, r.h)).toBeGreaterThanOrEqual(BUTTON);
          inside(r, L.footer);
        }
        expect(2 * (L.face.r + 5)).toBeGreaterThanOrEqual(BUTTON);
        for (const r of [L.hintKey, L.best]) {
          expect(intersects(L.flagSwitch, r)).toBe(false);
        }
        if (L.map) {
          // The map stands in the size keys' place once the run is on.
          inside(L.map.board, L.map.hit);
          const at = middle(L.map.hit);
          expect(hitTest(L, at.x, at.y)?.kind).toBe('key');
          expect(hitTest(L, at.x, at.y, true)?.kind).toBe('map');
        }
        if (L.noteY !== null) {
          expect(L.noteY + 36).toBeLessThanOrEqual(L.footer.y);
        }
        jest.restoreAllMocks();
      }
    });
  }

  it.each([1200, 1580])(
    'letters everything at 11 css px or more (%i tall)',
    height => {
      for (const difficulty of DIFFICULTY_ORDER) {
        const { h, g, tap } = rig(height, difficulty);
        const sizes: number[] = [];
        Object.defineProperty(h.ctx, 'font', {
          configurable: true,
          set: (font: string) =>
            sizes.push(Number(/([\d.]+)px/.exec(font)?.[1])),
          get: () => '',
        });
        const draw = () => h.game.render(h.ctx);
        draw(); // the ready card
        const at = midSquare(g);
        tap(cellCentre(g.layout, at.row, at.col));
        step(h, 40);
        draw();
        tap(middle(g.layout.hintKey));
        draw(); // the proof
        const mine = squares(g.board).find(s => s.cell.mine)!;
        press({ h, g, tap } as Rig, mine.row, mine.col);
        step(h, 200);
        draw();
        expect(sizes.length).toBeGreaterThan(20);
        // The ready card's little "2" tile is drawn 2.6 times its size.
        expect(sizes.filter(s => s < TEXT && s !== 12)).toEqual([]);
        // The results shrink the finished picture: the controls go, and
        // what is left is lettered at 42 or more.
        expect(h.game.isGameOver?.()).toBe(true);
        sizes.length = 0;
        draw();
        expect(sizes.length).toBeGreaterThan(2);
        expect(sizes.filter(s => s < 42)).toEqual([]);
        jest.restoreAllMocks();
      }
    }
  );
});

describe('looking round a field too big for the screen', () => {
  const open = (height = 1200, difficulty: Difficulty = 'medium') => {
    const r = rig(height, difficulty, 3);
    const at = midSquare(r.g);
    r.tap(cellCentre(r.g.layout, at.row, at.col));
    step(r.h, 60);
    return r;
  };
  const counts = (b: Board) => ({ opened: b.safeOpened, flags: b.flags });

  it('drags the window, opening and flagging nothing', () => {
    const { g, h, drag } = open();
    const before = counts(g.board);
    const { board, window } = g.layout;
    // Held well past a long press at the end of the drag.
    drag(
      { x: window.x + 600, y: window.y + 500 },
      { x: window.x + 400, y: window.y + 300 },
      60
    );
    expect(g.layout.board.x).toBeCloseTo(board.x - 200, 0);
    expect(g.layout.board.y).toBeCloseTo(board.y - 200, 0);
    expect(counts(g.board)).toEqual(before);
    step(h, 2);
  });

  it('stops at the edges of the field', () => {
    const { g, drag } = open(1200, 'hard');
    const w = g.layout.window;
    const far = { x: w.x + 750, y: w.y + 700 };
    const near = { x: w.x + 20, y: w.y + 20 };
    for (let i = 0; i < 3; i++) drag(far, near);
    let L = g.layout;
    expect(L.board.x + L.board.w).toBe(L.window.x + L.window.w);
    expect(L.board.y + L.board.h).toBe(L.window.y + L.window.h);
    for (let i = 0; i < 3; i++) drag(near, far);
    L = g.layout;
    expect([L.board.x, L.board.y]).toEqual([L.window.x, L.window.y]);
  });

  it('still opens with a finger that wobbles', () => {
    const { g, drag } = open();
    const before = g.board.safeOpened;
    const next = squares(g.board).find(
      s =>
        !s.cell.mine && !s.cell.revealed && !viewToShow(g.layout, s.row, s.col)
    )!;
    const p = cellCentre(g.layout, next.row, next.col);
    drag(p, { x: p.x + 14, y: p.y + 14 });
    expect(g.board.safeOpened).toBeGreaterThan(before);
  });

  it('brings the keyboard cursor and a hint into the window', () => {
    const { g, tap, key } = open(1200, 'hard');
    for (let i = 0; i < 20; i++) key('ArrowLeft');
    expect(g.cursor.col).toBe(0);
    expect(viewToShow(g.layout, g.cursor.row, g.cursor.col)).toBeNull();
    for (let i = 0; i < 20; i++) key('ArrowRight');
    expect(g.cursor.col).toBe(19);
    expect(viewToShow(g.layout, g.cursor.row, g.cursor.col)).toBeNull();

    tap(middle(g.layout.hintKey));
    const safe = g.hint!.safe;
    expect(viewToShow(g.layout, Math.floor(safe / 20), safe % 20)).toBeNull();
  });

  it('opens on the last move when the phone is turned upright', () => {
    const r = rig(600, 'hard', 3);
    r.tap(cellCentre(r.g.layout, 2, 2));
    r.h.game.resize?.(800, 1200);
    expect(viewToShow(r.g.layout, 2, 2)).toBeNull();
    expect(r.g.layout.board.x).toBe(r.g.layout.window.x);
  });

  it('keeps the place while the screen changes height', () => {
    const { g, h, drag } = open();
    const w = g.layout.window;
    drag({ x: w.x + 500, y: w.y + 400 }, { x: w.x + 300, y: w.y + 400 });
    const { col } = g.view;
    h.game.resize?.(800, 1580);
    expect(g.view.col).toBeCloseTo(col, 1);
  });
});

describe('the same game on either field', () => {
  it.each(DIFFICULTY_ORDER)('pays a clear the same on %s', difficulty => {
    const flat = playField(600, difficulty, 5);
    expect(flat.score.score).toBeGreaterThan(500);
    expect(playField(1200, difficulty, 5)).toEqual(flat);
    expect(playField(1580, difficulty, 5)).toEqual(flat);
  });

  it.each(DIFFICULTY_ORDER)('pays a loss the same on %s', difficulty => {
    const flat = playField(600, difficulty, 9, { loseAt: 2 });
    expect(playField(1240, difficulty, 9, { loseAt: 2 })).toEqual(flat);
  });

  it('keeps the run when the phone turns over mid-field', () => {
    const still = playField(600, 'medium', 11);
    expect(playField(1420, 'medium', 11, { turnAt: 1 })).toEqual(still);
    expect(playField(600, 'medium', 11, { turnAt: 4 })).toEqual(still);
  });
});

describe('what a phone is told, and the room above its field', () => {
  const words = (g: Internals) =>
    (g as unknown as { hintText(): string }).hintText();
  // A key's name, a mouse's verb, or a square's name such as E5.
  const NOT_A_TOUCH = /Space|arrow|\bF\b|click|\b[A-T]\d{1,2}\b/i;

  it('names touches only, whatever was pressed last', () => {
    for (const difficulty of DIFFICULTY_ORDER) {
      const { g, key, tap } = rig(1580, difficulty);
      expect(words(g)).toMatch(/^Tap to open/);
      key('ArrowRight');
      expect(words(g)).not.toMatch(NOT_A_TOUCH);
      const at = midSquare(g);
      tap(cellCentre(g.layout, at.row, at.col));
      expect(g.gameState).toBe('playing');
      key('ArrowDown');
      expect(words(g)).not.toMatch(NOT_A_TOUCH);
      expect(words(g)).toMatch(/tap|hold|drag/i);
      tap(middle(g.layout.flagSwitch));
      expect(words(g)).toBe('Flag mode: a tap plants a flag');
      jest.restoreAllMocks();
    }
  });

  it('grows the header into the felt above the field, never past it', () => {
    for (const height of [...HEIGHTS, 1699]) {
      for (const difficulty of DIFFICULTY_ORDER) {
        const { g } = rig(height, difficulty);
        const L = g.layout;
        expect(L.header.y).toBeGreaterThanOrEqual(8);
        expect(L.header.h).toBeGreaterThanOrEqual(124);
        for (const r of [L.minesReadout, L.timeReadout]) {
          expect(r.h).toBeGreaterThanOrEqual(92);
          expect(r.y + r.h).toBeLessThanOrEqual(L.header.y + L.header.h);
          if (L.plate)
            expect(r.y).toBeGreaterThanOrEqual(L.plate.y + L.plate.h);
        }
        // The face stays in the header, clear of both readouts.
        expect(L.face.y - L.face.r).toBeGreaterThanOrEqual(
          L.header.y + (L.plate?.h ?? 0)
        );
        expect(L.face.y + L.face.r).toBeLessThanOrEqual(
          L.header.y + L.header.h
        );
        expect(L.face.x - L.face.r).toBeGreaterThan(
          L.minesReadout.x + L.minesReadout.w
        );
        expect(L.face.x + L.face.r).toBeLessThan(L.timeReadout.x);
        jest.restoreAllMocks();
      }
    }
    // A long phone has felt to spare over Easy: a nameplate, lettered to be
    // read, and readouts that have grown with it.
    const long = rig(1699, 'easy').g.layout;
    expect(long.plate).not.toBeNull();
    expect(long.plate!.h).toBeGreaterThanOrEqual(2 * TEXT);
    expect(long.minesReadout.h).toBeGreaterThan(140);
    // The run over, the shrunken picture keeps its plain header.
    expect(computeLayout(9, 9, 800, 1699, true, undefined, true).plate).toBe(
      null
    );
  });
});
