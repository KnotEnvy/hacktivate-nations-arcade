import { TextEncoder } from 'util';
import { initGame, step, type Harness } from '@/games/shared/gameTestHarness';
import { definition } from '../definition';
import { doSwap } from '../logic/battle';
import { legalMoves } from '../logic/board';
import { PuzzleQuestGame } from '../PuzzleQuestGame';

// jsdom has no TextEncoder, which the save kit uses to measure a save.
Object.assign(globalThis, { TextEncoder });

const held = new Set<string>();
let pointer: { x: number; y: number } | null = null;

function boot(): Harness & { game: PuzzleQuestGame } {
  const h = initGame(new PuzzleQuestGame()) as Harness & { game: PuzzleQuestGame };
  const input = h.services.input as unknown as Record<string, jest.Mock>;
  input.isKeyPressed.mockImplementation((code: string) => held.has(code));
  input.isMousePressed.mockImplementation((button = 0) => button === 0 && pointer !== null);
  input.getMousePosition.mockImplementation(() => pointer ?? { x: 0, y: 0 });
  step(h, 2);
  return h;
}

function press(h: Harness, code: string): void {
  held.add(code);
  step(h, 1);
  held.delete(code);
  step(h, 30);
}

function click(h: Harness, x: number, y: number): void {
  pointer = { x, y };
  step(h, 2);
  pointer = null;
  step(h, 2);
}

function tapButton(h: Harness & { game: PuzzleQuestGame }, id: string): void {
  const r = h.game.buttonRect(id)!;
  click(h, r.x + r.w / 2, r.y + r.h / 2);
  step(h, 30);
}

const cell = (i: number): [number, number] => [192 + (i % 8) * 52 + 26, 56 + Math.floor(i / 8) * 52 + 26];

/** Starts a quest; a first-timer lands straight in the first fight. */
function begin(h: Harness & { game: PuzzleQuestGame }) {
  tapButton(h, 'new');
  tapButton(h, 'begin');
  expect(h.game.view().phase).toBe('battle');
  return h.game.view().data.run!;
}

beforeEach(() => {
  held.clear();
  pointer = null;
  jest.spyOn(Math, 'random').mockReturnValue(0.42);
});

afterEach(() => jest.restoreAllMocks());

describe('Puzzle Quest in the cabinet', () => {
  it('opens a quest with the keyboard alone', () => {
    const h = boot();
    press(h, 'Space');
    expect(h.game.view().menu).toBe('setup');
    press(h, 'Space');
    expect(h.game.view().phase).toBe('battle');
  });

  it('ignores a key still held from the Start button', () => {
    held.add('Space');
    const h = boot();
    step(h, 20);
    expect(h.game.view().menu).toBe('title');
  });

  it('swaps by clicking two neighbours, and the beast answers', () => {
    const h = boot();
    const run = begin(h);
    const battle = run.battle!;
    // A swap that hands the turn over, so there is a reply to wait for.
    const move = legalMoves(battle.board).find(([a, b]) => {
      const trial = JSON.parse(JSON.stringify(battle)) as typeof battle;
      doSwap(trial, a, b);
      return trial.turn === 'enemy';
    })!;
    click(h, ...cell(move[0]));
    click(h, ...cell(move[1]));
    expect(battle.turn).toBe('enemy');
    for (let i = 0; i < 100 && battle.turn === 'enemy'; i++) step(h, 30);
    expect(battle.turn).toBe('player');
    expect(battle.round).toBe(2);
  });

  it('keeps the quest across a restart and starts the score afresh', () => {
    const h = boot();
    const run = begin(h);
    run.battle!.winner = 'player';
    step(h, 200);
    expect(h.game.view().phase).toBe('reward');
    expect(h.game.getScore().score).toBe(run.score);

    h.game.restart();
    step(h, 2);
    expect(h.game.getScore().score).toBe(0);
    expect(h.game.view().menu).toBe('title');
    expect(h.game.view().buttons).toContain('continue');
    tapButton(h, 'continue');
    expect(h.game.view().phase).toBe('reward');
  });

  it('reports what was done when the book is closed, within its own limits', () => {
    const h = boot();
    const run = begin(h);
    run.battle!.winner = 'player';
    step(h, 200);
    tapButton(h, 'skip');
    tapButton(h, 'close');
    expect(h.game.isGameOver()).toBe(true);

    const report = h.game.getScore() as unknown as Record<string, number>;
    expect(report.score).toBeGreaterThan(0);
    expect(report.battles_won).toBe(1);
    const limits = definition.scoring!;
    expect(report.score).toBeLessThanOrEqual(limits.scoreGrace!);
    for (const [name, max] of Object.entries(limits.metrics!)) expect(report[name]).toBeLessThanOrEqual(max);
    for (const achievement of definition.achievements!) {
      expect(report).toHaveProperty(achievement.requirement.type);
    }
  });

  it('asks twice before throwing a quest away', () => {
    const h = boot();
    begin(h);
    h.game.restart();
    step(h, 2);
    tapButton(h, 'new');
    expect(h.game.view().menu).toBe('title');
    tapButton(h, 'new');
    expect(h.game.view().menu).toBe('setup');
  });
});
