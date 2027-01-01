import { TextDecoder, TextEncoder } from 'util';
import { createRng } from '@/games/shared/fx/juice';
import { initGame, step, type Harness } from '@/games/shared/gameTestHarness';
import { PuzzleRpgGame } from '../PuzzleRpgGame';
import { definition } from '../definition';
import type { Button } from '../scenes/common';
import { quietCanvas } from '../testing/quiet';

quietCanvas();

// jsdom has neither, and GameSave silently refuses to write without them.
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

const name = (game: PuzzleRpgGame) => game.screen.constructor.name;

function click(h: Harness, game: PuzzleRpgGame, id: string): void {
  const b = game.screen.buttons().find((x: Button) => x.id === id);
  if (!b) throw new Error(`no ${id} on ${name(game)}`);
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

function toFirstFight(h: Harness, game: PuzzleRpgGame): void {
  click(h, game, 'go');
  for (let i = 0; i < 80 && name(game) === 'StoryScreen'; i++) press(h, 'Enter');
  click(h, game, 'r1-0');
}

beforeEach(() => {
  // Fight seeds come from Math.random: pin them so no run is won by luck.
  jest.spyOn(Math, 'random').mockImplementation(createRng(1337));
  localStorage.clear();
  held.clear();
  mouse.down = false;
});

describe('the game in the cabinet', () => {
  it('plays from the cover to a won fight and reports its metrics', () => {
    const { h, game } = boot();
    toFirstFight(h, game);
    expect(name(game)).toBe('BattleScreen');
    for (let i = 0; i < 40 && name(game) === 'BattleScreen'; i++) {
      (game.screen as unknown as { autoTurn(): void }).autoTurn();
      step(h, 300);
    }
    expect(name(game)).toBe('RewardScreen');
    const run = game.getScore() as unknown as Record<string, number>;
    expect(run.prpg_battles).toBe(1);
    expect(run.score).toBeGreaterThan(0);
  });

  it('traces and strikes with the keyboard alone', () => {
    const { h, game } = boot();
    toFirstFight(h, game);
    const screen = () => game.screen as unknown as { path: number[]; state: { turn: number } };
    press(h, 'Space');
    for (const code of ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowRight', 'ArrowDown']) press(h, code);
    expect(screen().path.length).toBeGreaterThanOrEqual(2);
    press(h, 'Space');
    step(h, 300);
    expect(screen().state.turn).toBe(2);
  });

  it('drops a half-drawn stroke when the game is paused', () => {
    const { h, game } = boot();
    toFirstFight(h, game);
    const screen = () => game.screen as unknown as { path: number[]; mode: string; state: { turn: number } };
    Object.assign(mouse, { x: 250, y: 322, down: true });
    step(h, 2);
    mouse.x = 310;
    step(h, 2);
    game.pause();
    mouse.down = false;
    game.resume();
    step(h, 3);
    expect(screen().path).toEqual([]);
    expect(screen().state.turn).toBe(1);
  });

  it('starts the next stroke from a finger already down when the turn ends', () => {
    const { h, game } = boot();
    toFirstFight(h, game);
    const screen = () => game.screen as unknown as { path: number[]; playback: unknown; autoTurn(): void };
    screen().autoTurn();
    step(h, 2);
    expect(screen().playback).not.toBeNull();
    Object.assign(mouse, { x: 250, y: 322, down: true });
    step(h, 300);
    expect(name(game)).toBe('BattleScreen');
    expect(screen().playback).toBeNull();
    expect(screen().path).toEqual([0]);
    mouse.down = false;
    step(h, 2);
  });

  it('resumes the same fight after play again, and ignores a key still held', () => {
    const { h, game } = boot();
    toFirstFight(h, game);
    const before = JSON.stringify(game.save.battle);
    held.add('Enter');
    game.restart();
    step(h, 10);
    expect(name(game)).toBe('TitleScreen');
    held.delete('Enter');
    step(h, 2);
    expect(game.getScore().score).toBe(0);
    click(h, game, 'go');
    expect(name(game)).toBe('BattleScreen');
    expect(JSON.stringify(game.save.battle)).toBe(before);
  });

  it('banks the run from town and keeps within the trusted limits', () => {
    const { h, game } = boot();
    toFirstFight(h, game);
    game.award(5000, 2);
    game.save.place = 'town';
    game.save.battle = null;
    game.enter();
    click(h, game, 'rest');
    expect(game.isGameOver()).toBe(true);
    expect(h.services.currency.addCoins).toHaveBeenCalledWith(game.getScore().coinsEarned, 'game_puzzle-rpg');
    expect(game.getScore().score).toBeLessThan(definition.scoring!.maxScore);
  });

  it('gives every achievement a metric the run actually sends', () => {
    const { game } = boot();
    const sent = Object.keys(game.getScore());
    for (const a of definition.achievements!) {
      expect(a.id.startsWith('puzzle-rpg-')).toBe(true);
      expect(sent).toContain(a.requirement.type);
    }
  });
});
