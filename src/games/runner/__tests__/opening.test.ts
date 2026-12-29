// The first ten seconds: one crate to learn the jump on, and practice that
// cannot be lost or counted.

import { RunnerGame } from '../RunnerGame';
import { Coin } from '../entities/Coin';
import { Obstacle } from '../entities/Obstacle';
import { Player } from '../entities/Player';
import { initGame, step, Harness } from '@/games/shared/gameTestHarness';
import { quietCanvas } from '../testing/quietCanvas';

interface RunnerInternals {
  gameState: string;
  groundY: number;
  score: number;
  pickups: number;
  lives: number;
  distance: number;
  lessonLearned: boolean;
  obstacles: Obstacle[];
  coins: Coin[];
  player: Player;
  lessonPrompt(): { now: boolean } | null;
  checkTutorialProgress(dt: number): void;
  tutorialProgress: { currentStep: number; coinsCollected: number };
}

/** A game on its first screen, with the jump key under the test's control. */
function opened() {
  const h = initGame(new RunnerGame());
  quietCanvas(h);
  const keys = { jump: false };
  (h.services.input.isActionPressed as jest.Mock).mockImplementation(() => keys.jump);
  return { h, keys, g: h.game as unknown as RunnerInternals };
}

function playing() {
  const game = opened();
  game.g.gameState = 'playing';
  return game;
}

/** Steps until the predicate holds, at most `frames` of them. */
function until(h: Harness, predicate: () => boolean, frames = 600): boolean {
  for (let i = 0; i < frames && !predicate(); i++) step(h, 1);
  return predicate();
}

describe('the first crate of a run', () => {
  it('is alone on the course, lower than a jump and crowned with coins', () => {
    const { g } = playing();
    expect(g.obstacles).toHaveLength(1);
    expect(g.coins).toHaveLength(3);
    expect(g.obstacles[0].size.y).toBeLessThan(30);
  });

  it('is named well before it arrives, then urgently', () => {
    const { h, g } = playing();
    expect(until(h, () => g.lessonPrompt() !== null)).toBe(true);
    expect(g.lessonPrompt()).toEqual({ now: false });
    expect(until(h, () => g.lessonPrompt()?.now === true)).toBe(true);
  });

  it('costs no life when it is run into, and is gone afterwards', () => {
    const { h, g } = playing();
    const crate = g.obstacles[0];
    expect(until(h, () => !g.obstacles.includes(crate))).toBe(true);
    expect(g.lives).toBe(3);
  });

  it('is cleared, coins and all, by a tap or a hold made on seeing the cue', () => {
    // Frames between "JUMP!" appearing and the press: 200 to 330ms.
    for (const reaction of [12, 16, 20]) {
      for (const hold of [2, 6, 18]) {
        const { h, keys, g } = playing();
        expect(until(h, () => g.lessonPrompt()?.now === true)).toBe(true);
        step(h, reaction);

        keys.jump = true;
        step(h, hold);
        keys.jump = false;
        step(h, 100);

        expect({ reaction, hold, clean: g.lessonLearned, took: g.pickups > 0 }).toEqual({
          reaction,
          hold,
          clean: true,
          took: true,
        });
      }
    }
  });

  it('is laid again for every run', () => {
    const { h, g } = playing();
    step(h, 400);
    (h.game as RunnerGame).restart();
    expect(g.obstacles).toHaveLength(1);
    expect(g.coins).toHaveLength(3);
  });
});

describe('how to play', () => {
  function practising() {
    const game = opened();
    game.g.gameState = 'tutorial';
    game.g.obstacles = [];
    game.g.coins = [];
    return game;
  }

  it('cannot be lost, however often the runner trips', () => {
    const { h, g } = practising();
    const startX = g.player.position.x;
    for (let hit = 0; hit < 6; hit++) {
      const crate = new Obstacle(g.player.position.x, g.groundY - 40, 'cactus', 'day');
      g.obstacles.push(crate);
      // Long enough for the invulnerability after a stumble to run out.
      step(h, 150);
      g.obstacles = g.obstacles.filter(o => o !== crate);
    }
    expect(g.lives).toBe(3);
    expect(g.gameState).toBe('tutorial');
    // A free stumble keeps its ground.
    expect(g.player.position.x).toBeGreaterThanOrEqual(startX - 1);
  });

  it('scores nothing and hands the real run a clean slate', () => {
    const { h, g } = practising();
    step(h, 300);
    expect(g.score).toBe(0);

    g.pickups = 5;
    g.tutorialProgress.currentStep = 3;
    expect(until(h, () => g.gameState === 'playing')).toBe(true);
    expect(g.score).toBeLessThan(5);
    expect(g.pickups).toBe(0);
    expect(g.lives).toBe(3);
    expect(g.distance).toBeLessThan(5);
    expect(g.obstacles).toHaveLength(1);
  });
});

describe('the drawn runner', () => {
  it('is larger than the body that collides, which has not changed', () => {
    const player = new Player(100, 500, 532, 800);
    const box = player.getBounds();
    expect([box.width, box.height]).toEqual([26, 30]);
  });
});
