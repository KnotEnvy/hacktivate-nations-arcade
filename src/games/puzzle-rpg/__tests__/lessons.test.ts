// What a stroke will do is said before it is let go, one that would do nothing
// costs nothing, and ink and pushing are each explained once.

import { TextDecoder, TextEncoder } from 'util';
import { createRng } from '@/games/shared/fx/juice';
import { initGame, step, type Harness } from '@/games/shared/gameTestHarness';
import { PuzzleRpgGame } from '../PuzzleRpgGame';
import type { BattleState } from '../battle/types';
import { parseSave } from '../progress/save';
import { slide, type Dir } from '../puzzles/wards';
import { BattleScreen, type Reading } from '../scenes/battle';
import { cellCentre } from '../scenes/layout';
import { startPuzzle } from '../scenes/open';
import { PuzzleScreen } from '../scenes/puzzle';
import type { Button } from '../scenes/common';
import { quietCanvas } from '../testing/quiet';

quietCanvas();
Object.assign(globalThis, { TextEncoder, TextDecoder });

const held = new Set<string>();
const mouse = { x: 0, y: 0, down: false };

function boot(): { h: Harness; game: PuzzleRpgGame } {
  const game = new PuzzleRpgGame();
  const h = initGame(game);
  const input = h.services.input as unknown as Record<string, jest.Mock>;
  input.isKeyPressed.mockImplementation((code: string) => held.has(code));
  input.getMousePosition.mockImplementation(() => ({ x: mouse.x, y: mouse.y }));
  input.isMousePressed.mockImplementation(() => mouse.down);
  input.isMouseDown.mockImplementation(() => mouse.down);
  step(h, 2);
  return { h, game };
}

function click(h: Harness, game: PuzzleRpgGame, id: string): void {
  const b = game.screen.buttons().find((x: Button) => x.id === id)!;
  Object.assign(mouse, { x: b.x + b.w / 2, y: b.y + b.h / 2, down: true });
  step(h, 2);
  mouse.down = false;
  step(h, 2);
}

function press(h: Harness, code: string): void {
  held.add(code);
  step(h, 2);
  held.delete(code);
  step(h, 2);
}

function toFirstFight(h: Harness, game: PuzzleRpgGame): BattleScreen {
  click(h, game, 'go');
  for (let i = 0; i < 80 && game.screen.constructor.name === 'StoryScreen'; i++) press(h, 'Enter');
  click(h, game, 'r1-0');
  return game.screen as BattleScreen;
}

/** Drag through the cells and let go. */
function stroke(h: Harness, cells: number[], release = true): void {
  Object.assign(mouse, { ...cellCentre(cells[0]), down: true });
  step(h, 2);
  for (const cell of cells.slice(1)) {
    Object.assign(mouse, cellCentre(cell));
    step(h, 2);
  }
  if (!release) return;
  mouse.down = false;
  step(h, 2);
}

/** Two plain runes in the top left, of the colours of these party members. */
function paint(state: BattleState, a: number, b: number): void {
  state.tiles[0] = { e: state.heroes[a].element, k: 'plain', t: 0 };
  state.tiles[1] = { e: state.heroes[b].element, k: 'plain', t: 0 };
}

const reading = (screen: BattleScreen): Reading => screen.reading!;

beforeEach(() => {
  jest.spyOn(Math, 'random').mockImplementation(createRng(1337));
  localStorage.clear();
  held.clear();
  mouse.down = false;
});

describe('a stroke being traced', () => {
  it('says what two runes of one colour will do, and they take the turn', () => {
    const { h, game } = boot();
    const screen = toFirstFight(h, game);
    paint(screen.state, 0, 0);
    stroke(h, [0, 1], false);
    expect(reading(screen).idle).toBe(false);
    expect(reading(screen).effects).toMatch(/\d+ damage/);
    mouse.down = false;
    step(h, 2);
    expect(screen.state.turn).toBe(2);
  });

  it('that wakes nobody still counts when it fills the lanterns', () => {
    const { h, game } = boot();
    const screen = toFirstFight(h, game);
    paint(screen.state, 0, 1);
    stroke(h, [0, 1], false);
    expect(reading(screen).idle).toBe(false);
    expect(reading(screen).effects).toBe('fills lanterns');
    mouse.down = false;
    step(h, 2);
    expect(screen.state.turn).toBe(2);
  });

  it('that would do nothing is put down free, and drawn again passes', () => {
    const { h, game } = boot();
    const screen = toFirstFight(h, game);
    const { state } = screen;
    state.heroes.forEach(x => (x.charge = x.need));
    paint(state, 0, 1);
    const before = JSON.stringify(state);
    stroke(h, [0, 1], false);
    expect(reading(screen).idle).toBe(true);
    mouse.down = false;
    step(h, 2);
    expect(JSON.stringify(screen.state)).toBe(before);
    expect(screen.path).toEqual([]);
    expect(screen.tip).toBe('Nothing would happen, so your turn is kept.');
    stroke(h, [0, 1]);
    expect(screen.state.turn).toBe(2);
  });

  it('slid off the board is cancelled free', () => {
    const { h, game } = boot();
    const screen = toFirstFight(h, game);
    paint(screen.state, 0, 0);
    stroke(h, [0, 1], false);
    Object.assign(mouse, { x: 120, y: 322 });
    step(h, 2);
    mouse.down = false;
    step(h, 2);
    expect(screen.state.turn).toBe(1);
    expect(screen.path).toEqual([]);
  });
});

describe('lessons said once', () => {
  it('explains ink the first time a stroke runs out of it', () => {
    const { h, game } = boot();
    const screen = toFirstFight(h, game);
    screen.state.baseInk = 2;
    paint(screen.state, 0, 0);
    expect(screen.inkNote).toBe(0);
    stroke(h, [0, 1], false);
    expect(screen.inkNote).toBeGreaterThan(0);
    expect(game.save.tips).toContain('ink');
    mouse.down = false;
    step(h, 400);
    // Still up for the turn after, then gone for good.
    expect(screen.tip).toMatch(/Each rune costs one ink/);
    screen.autoTurn();
    step(h, 400);
    expect(screen.inkNote).toBe(0);
    screen.state.baseInk = 2;
    paint(screen.state, 0, 0);
    stroke(h, [0, 1], false);
    expect(screen.inkNote).toBe(0);
  });

  it('says how to push in the first ward room, until a stone is pushed', () => {
    const { h, game } = boot();
    click(h, game, 'go');
    startPuzzle(game, 'w1', 'tower', false);
    step(h, 2);
    const screen = game.screen as PuzzleScreen;
    expect(screen.notice).toMatch(/^To push:/);
    const { board } = screen.session.data as { board: Parameters<typeof slide>[0] };
    const stones = screen.session.state as number[];
    const dir = ([0, 1, 2, 3] as Dir[]).find(d => slide(board, stones, 0, d) !== stones[0])!;
    screen.push(0, dir);
    expect(screen.notice).toBe('');
    expect(parseSave(JSON.parse(JSON.stringify(game.save))).tips).toEqual(['push']);

    game.save.puzzle = null;
    startPuzzle(game, 'w1', 'tower', false);
    expect((game.screen as PuzzleScreen).notice).toBe('');
  });

  it('keeps them through a new journey and reads old saves without them', () => {
    expect(parseSave({ version: 1 }).tips).toEqual([]);
    expect(parseSave({ version: 1, tips: ['ink', 'nonsense', 3] }).tips).toEqual(['ink']);
    const { h, game } = boot();
    game.save.started = true;
    game.save.tips = ['ink'];
    step(h, 2);
    click(h, game, 'new');
    click(h, game, 'yes');
    expect(game.save.tips).toEqual(['ink']);
  });
});

describe('the ward room', () => {
  it('keeps Leave a long way from Hint', () => {
    const { game } = boot();
    startPuzzle(game, 'w1', 'tower', false);
    const buttons = game.screen.buttons();
    const hint = buttons.find(b => b.id === 'hint')!;
    const leave = buttons.find(b => b.id === 'leave')!;
    expect(hint.y - (leave.y + leave.h)).toBeGreaterThan(300);
  });
});
