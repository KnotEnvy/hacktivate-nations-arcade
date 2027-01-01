import { initGame, step, type Harness } from '@/games/shared/gameTestHarness';
import { BowlingGame } from '../BowlingGame';
import { definition } from '../definition';
import { boardOf, boardX } from '../logic/boards';
import { HEAD_Z } from '../logic/oil';
import { bowlSave, parseSave } from '../logic/save';
import { RIVALS } from '../content/rivals';
import { VENUES } from '../content/venues';
import { project, setLens, unproject } from '../render/camera';
import { MASK_BOTTOM, MASK_TOP, viewFor, WIDE } from '../render/view';
import * as layout from '../ui/layout';
import type { Button } from '../ui/buttons';
import type { ResultView } from '../ui/menus';
import { drawTallResult } from '../ui/tallMenus';

/** Every height the shell gives a game with no touch pad. */
const HEIGHTS = Array.from({ length: 23 }, (_, i) => 1200 + i * 20).concat(1650);
/** 44 css px on a 320 px phone, where the canvas is shown at 0.4. */
const TAP = 110;

function apart(buttons: Button[], height: number): void {
  for (const b of buttons) {
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.x + b.w).toBeLessThanOrEqual(800);
    expect(b.y + b.h).toBeLessThanOrEqual(height);
    expect(b.w).toBeGreaterThanOrEqual(TAP);
    expect(b.h).toBeGreaterThanOrEqual(TAP);
  }
  buttons.forEach((a, i) => {
    for (const b of buttons.slice(i + 1)) {
      const over = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      expect([a.id, b.id, over]).toEqual([a.id, b.id, false]);
    }
  });
}

afterEach(() => setLens(WIDE.lens));

describe('the upright layout', () => {
  it('is asked for', () => {
    expect(definition.upright).toBe(true);
  });

  it('leaves the 4:3 picture where it was', () => {
    expect(viewFor(600)).toBe(WIDE);
    setLens(WIDE.lens);
    expect(project(0, 0, 0).y).toBeCloseTo(15.3 + (62.8 * 5625) / 667, 6);
    expect(project(10, 0, HEAD_Z).x).toBeCloseTo(400 + (10 * 5625) / (HEAD_Z + 667), 6);
    expect(layout.setupButtons(false)[0]).toMatchObject({ x: 10, y: 410, w: 54, h: 54 });
  });

  it('draws the lane larger and longer, between the console and the deck', () => {
    for (const height of HEIGHTS) {
      for (const rows of [1, 2] as const) {
        const view = viewFor(height, rows);
        expect(view.tall).toBe(true);
        setLens(view.lens);
        const foul = project(0, 0, 0).y;
        expect(foul).toBeLessThanOrEqual(view.deck);
        // The masking unit starts under the console and the pins stand clear of it.
        expect(view.wallAt - (MASK_BOTTOM - MASK_TOP) * view.wall).toBeGreaterThanOrEqual(view.board - 1);
        // Pins are at least a quarter taller than in the 4:3 picture.
        const pin = project(0, 0, HEAD_Z).y - project(0, 15, HEAD_Z).y;
        expect(pin).toBeGreaterThan(1.15 * ((15 * 5625) / (HEAD_Z + 667)));
        // The gutters at the foul line are still on screen.
        expect(project(-27, 0, 0).x).toBeGreaterThanOrEqual(0);
        expect(project(27, 0, 0).x).toBeLessThanOrEqual(800);
      }
    }
  });

  it('lets a finger reach every board, as on a desktop', () => {
    for (const height of [600, 1200, 1580, 1650]) {
      setLens(viewFor(height).lens);
      for (let board = 3; board <= 37; board++) {
        for (const z of [0, 180, 420]) {
          const at = project(boardX(board), 0, z);
          const back = unproject(at.x, at.y);
          expect(boardOf(back.x)).toBe(board);
          expect(back.z).toBeCloseTo(z, 4);
        }
      }
    }
  });

  it('keeps every button 44 css px on a 320px phone, none on another', () => {
    for (const height of HEIGHTS) {
      const deck = viewFor(height).deck;
      apart(layout.setupButtons(true, deck), height);
      apart(layout.titleButtons(3, height), height);
      apart(layout.ladderButtons(6, height), height);
      apart(layout.introButtons(height), height);
      apart(layout.trickButtons(() => true, true, height), height);
      apart(layout.rackButtons(() => true, height), height);
      apart(layout.resultButtons(height), height);
      apart(layout.trickResultButtons(true, height), height);
    }
  });
});

// ------------------------------------------------------- through the game ---

function start(height: number): { h: Harness; game: BowlingGame; down: Set<string> } {
  const game = new BowlingGame();
  const h = initGame(game);
  const down = new Set<string>();
  (h.services.input.isKeyPressed as jest.Mock).mockImplementation((code: string) => down.has(code));
  game.resize(800, height);
  step(h, 2);
  return { h, game, down };
}

type Run = ReturnType<typeof start>;

const tap = ({ h, down }: Run, code: string) => {
  down.add(code);
  step(h, 1);
  down.delete(code);
  step(h, 1);
};

const until = ({ game }: Run, done: () => boolean, limit = 6000) => {
  for (let i = 0; i < limit; i++) {
    if (done()) return;
    game.update(1 / 30);
  }
  throw new Error('The game stopped moving');
};

const inside = (game: BowlingGame) =>
  game as unknown as {
    match: { rolls: number[]; rivalRolls: number[] };
    controls: { stance: number; target: number };
  };

/**
 * A league match: swing, throw at a steady point, over and over. Every run
 * takes the same frames, and `turn` also turns the phone during the third roll.
 */
function league(run: Run, turn: boolean): void {
  tap(run, 'ArrowDown');
  tap(run, 'Space');
  tap(run, 'Space');
  tap(run, 'Space');
  expect(run.game.view).toMatchObject({ screen: 'play', phase: 'setup', mode: 'league' });
  for (let ball = 0; ball < 30; ball++) {
    until(run, () => run.game.view.phase === 'setup' || run.game.view.phase === 'result');
    if (run.game.view.phase === 'result') return;
    tap(run, 'Space');
    step(run.h, 40);
    tap(run, 'Space');
    expect(run.game.view.phase).toBe('rolling');
    if (ball === 2) {
      step(run.h, 20);
      const before = { ...run.game.view };
      if (turn) run.game.resize(800, run.h.canvas.height > 600 ? 600 : 1580);
      step(run.h, 1);
      expect(run.game.view).toEqual(before);
    }
  }
  throw new Error('More than a game of balls');
}

describe('the same game on every screen', () => {
  beforeEach(() => {
    jest.spyOn(Math, 'random').mockReturnValue(0.42);
    const save = parseSave(null);
    bowlSave.store(save);
  });
  afterEach(() => jest.restoreAllMocks());

  const played = (height: number, turn = false) => {
    bowlSave.store(parseSave(null));
    const run = start(height);
    league(run, turn);
    const { rolls, rivalRolls } = inside(run.game).match;
    return { rolls: [...rolls], rivalRolls: [...rivalRolls], scored: run.game.getScore() };
  };

  it('rolls, scores and pays the same upright as on a desktop, turned or not', () => {
    const wide = played(600);
    expect(wide.rolls.length).toBeGreaterThanOrEqual(11);
    expect(played(1580)).toEqual(wide);
    expect(played(1200)).toEqual(wide);
    expect(played(600, true)).toEqual(wide);
    expect(played(1580, true)).toEqual(wide);
  });

  it('aims the same by dragging the lane', () => {
    const aimed = (height: number) => {
      const run = start(height);
      tap(run, 'Space');
      const view = viewFor(height);
      setLens(view.lens);
      const through = project(boardX(9), 0, 300);
      const touches = run.h.services.input.getTouches as jest.Mock;
      touches.mockReturnValue([{ id: 1, x: through.x, y: through.y }]);
      step(run.h, 3);
      touches.mockReturnValue([]);
      step(run.h, 2);
      return inside(run.game).controls.target;
    };
    const wide = aimed(600);
    expect(boardOf(wide)).not.toBe(17);
    expect(aimed(1580)).toBe(wide);
  });
});

// ------------------------------------------------------------- lettering ----

/** The venue's name painted on the back wall is scenery, not something to read. */
const SIGNS = Object.values(VENUES).map(v => v.name.toUpperCase());

describe('lettering on a phone', () => {
  /** The smallest type any written word uses while `draw` runs. */
  const smallest = (h: Harness, draw: () => void): number => {
    const seen: number[] = [];
    let font = '';
    Object.defineProperty(h.ctx, 'font', {
      configurable: true,
      get: () => font,
      set: (next: string) => {
        font = next;
      },
    });
    (h.ctx.fillText as jest.Mock).mockImplementation((words: string) => {
      if (!SIGNS.includes(words.toUpperCase())) seen.push(Number(/([\d.]+)px/.exec(font)?.[1]));
    });
    draw();
    Object.defineProperty(h.ctx, 'font', { configurable: true, writable: true, value: '' });
    expect(seen.length).toBeGreaterThan(0);
    return Math.min(...seen);
  };

  interface Inner {
    screen: string;
    phase: string;
    mode: string;
    result: Omit<ResultView, 'time' | 'focus' | 'buttons' | 'rival'>;
    startGame(pattern: string): void;
    startTrick(i: number): void;
    finishMatch(): void;
    render(ctx: CanvasRenderingContext2D): void;
  }

  it.each([1200, 1580])('is 28 units or more on every screen at %i', height => {
    bowlSave.store(parseSave(null));
    const run = start(height);
    const game = run.game as unknown as Inner;
    const check = () => expect(smallest(run.h, () => game.render(run.h.ctx))).toBeGreaterThanOrEqual(28);
    for (const screen of ['title', 'ladder', 'intro', 'tricks', 'rack']) {
      game.screen = screen;
      check();
    }
    game.screen = 'title';
    game.mode = 'quick';
    game.startGame('house');
    check();
    game.phase = 'rival';
    game.mode = 'league';
    check();
    game.mode = 'trick';
    game.startTrick(0);
    check();
    game.phase = 'trickResult';
    check();
  });

  it('is 42 units or more on the cards a finished run is shrunk down to', () => {
    bowlSave.store(parseSave(null));
    const run = start(1200);
    tap(run, 'Space');
    const game = run.game as unknown as Inner;

    // Left mid-run: the summary replaces the lane.
    run.game.finishRun();
    expect(smallest(run.h, () => game.render(run.h.ctx))).toBeGreaterThanOrEqual(42);

    // Played out: the result card.
    game.finishMatch();
    for (const rival of [null, RIVALS[0]]) {
      const card = { ...game.result, time: 0, focus: 'continue', buttons: [], rival };
      expect(smallest(run.h, () => drawTallResult(run.h.ctx, card, 1200))).toBeGreaterThanOrEqual(42);
    }
  });
});
