import { initGame, step, type Harness } from '@/games/shared/gameTestHarness';
import { gameSaveKey } from '@/games/shared/save/GameSave';
import {
  collectSessionMetrics,
  validateTrustedGameSession,
} from '@/lib/trustedProgression';
import { ColorDropGame } from '../ColorDropGame';
import { definition } from '../definition';
import { findMoves, type Pos } from '../logic/board';
import type { ColorRun } from '../logic/run';
import { centre } from '../render/layout';
import { parseColorSave } from '../state/save';

interface Inside {
  gameState: string;
  run: ColorRun;
  stage: { busy: boolean };
}

const boot = () => {
  const game = new ColorDropGame();
  const h = initGame(game);
  const held = new Set<string>();
  const mouse = { down: false, x: 0, y: 0 };
  (h.services.input.isKeyPressed as jest.Mock).mockImplementation(
    (code: string) => held.has(code)
  );
  (h.services.input.isMousePressed as jest.Mock).mockImplementation(
    (button = 0) => button === 0 && mouse.down
  );
  (h.services.input.getMousePosition as jest.Mock).mockImplementation(() => ({
    x: mouse.x,
    y: mouse.y,
  }));
  const inside = () => game as unknown as Inside;
  const press = (code: string) => {
    held.add(code);
    step(h, 1);
    held.delete(code);
    step(h, 1);
  };
  const click = (cell: Pos) => {
    Object.assign(mouse, centre(cell), { down: true });
    step(h, 1);
    mouse.down = false;
    step(h, 1);
  };
  step(h, 120);
  return { game, h, mouse, inside, press, click };
};

const settle = (h: Harness, inside: () => Inside) => {
  for (let i = 0; i < 2000 && inside().stage.busy; i++) step(h, 1);
};

/** Plays real swaps through the pointer until the run ends. */
const playOut = (
  h: Harness,
  inside: () => Inside,
  click: (cell: Pos) => void
) => {
  for (let turn = 0; turn < 2000 && inside().gameState !== 'over'; turn++) {
    settle(h, inside);
    if (inside().gameState !== 'playing') {
      step(h, 200);
      continue;
    }
    const [a, b] = findMoves(inside().run.grid)[0];
    click(a);
    click(b);
    step(h, 2);
  }
};

describe('a run', () => {
  beforeEach(() => localStorage.clear());

  it('reaches game over and records one believable session', () => {
    const { game, h, inside, click } = boot();
    playOut(h, inside, click);
    expect(game.isGameOver()).toBe(true);
    const score = game.getScore() as unknown as Record<string, number>;
    expect(score.score).toBe(inside().run.score);
    expect(score.total_matches).toBeGreaterThan(0);
    expect(score.gems_cleared).toBeGreaterThan(0);
    expect(() =>
      validateTrustedGameSession({
        gameId: 'color-drop',
        score: score.score,
        pickups: score.pickups,
        timePlayedMs: score.timePlayedMs,
        metrics: collectSessionMetrics('color-drop', score),
      })
    ).not.toThrow();
    expect(h.services.analytics.trackGameEnd).toHaveBeenCalledTimes(1);
  });

  it('records when the run is ended early, and starts clean on play again', () => {
    const { game, h, inside, click } = boot();
    const [a, b] = findMoves(inside().run.grid)[0];
    click(a);
    click(b);
    step(h, 3);
    (game as unknown as { finishRun(): void }).finishRun();
    expect(game.isGameOver()).toBe(true);
    expect(game.getScore()?.score).toBe(inside().run.score);
    expect(h.services.analytics.trackGameEnd).toHaveBeenCalledTimes(1);
    game.restart!();
    step(h, 2);
    expect(game.isGameOver()).toBe(false);
    expect(game.getScore()).toMatchObject({ score: 0, pickups: 0 });
    expect(game.getScore()).not.toHaveProperty('level_reached');
    expect(inside().run.level).toBe(1);
  });

  it('ignores a key held from before the first frame', () => {
    const game = new ColorDropGame();
    const h = initGame(game);
    (h.services.input.isKeyPressed as jest.Mock).mockImplementation(
      (c: string) => c === 'Space'
    );
    step(h, 30);
    expect((game as unknown as { selected: unknown }).selected).toBeNull();
  });

  it('swaps with the keyboard', () => {
    const { h, inside, press } = boot();
    const [a, b] = findMoves(inside().run.grid)[0];
    const moves = inside().run.moves;
    // Walk the cursor from its start to the first drop.
    press('ArrowLeft');
    for (let r = 3; r !== a.r; r += Math.sign(a.r - r))
      press(a.r > r ? 'ArrowDown' : 'ArrowUp');
    for (let c = 3; c !== a.c; c += Math.sign(a.c - c))
      press(a.c > c ? 'ArrowRight' : 'ArrowLeft');
    press('Space');
    press(b.r > a.r ? 'ArrowDown' : 'ArrowRight');
    settle(h, inside);
    expect(inside().run.moves).toBe(moves - 1);
  });
});

describe('saves and achievements', () => {
  beforeEach(() => localStorage.clear());

  it('keeps the best score and level, and shrugs off a damaged save', () => {
    expect(parseColorSave({ bestScore: 'x', bestLevel: -2 })).toMatchObject({
      bestScore: 0,
      bestLevel: 0,
    });
    const key = gameSaveKey('color-drop', 'guest');
    localStorage.setItem(key, '{not json');
    const { game, h, inside, click } = boot();
    playOut(h, inside, click);
    expect(game.isGameOver()).toBe(true);
    expect(JSON.parse(localStorage.getItem(key)!)).toMatchObject({
      bestScore: inside().run.score,
      bestLevel: inside().run.level,
    });
  });

  it('feeds every achievement from the payload', () => {
    const { game, h, inside, click } = boot();
    playOut(h, inside, click);
    const score = game.getScore() as unknown as Record<string, unknown>;
    for (const achievement of definition.achievements!) {
      const { type, value } = achievement.requirement;
      expect(typeof score[type]).toBe('number');
      if (type !== 'score') {
        expect(definition.scoring!.metrics![type]).toBeGreaterThanOrEqual(
          value
        );
      }
    }
  });
});
