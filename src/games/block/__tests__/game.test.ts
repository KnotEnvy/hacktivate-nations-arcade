import { initGame, step, type Harness } from '@/games/shared/gameTestHarness';
import { gameSaveKey } from '@/games/shared/save/GameSave';
import { ACHIEVEMENTS } from '@/data/Achievements';
import {
  collectSessionMetrics,
  validateTrustedGameSession,
} from '@/lib/trustedProgression';
import { BlockPuzzleGame } from '../BlockPuzzleGame';
import { ROWS } from '../logic/board';
import type { Round } from '../logic/round';
import { definition } from '../definition';
import { parseBlockSave } from '../state/save';

interface Inside {
  gameState: string;
  mode: string;
  round: Round;
}

const boot = () => {
  const game = new BlockPuzzleGame();
  const h = initGame(game);
  const held = new Set<string>();
  (h.services.input.isKeyPressed as jest.Mock).mockImplementation(
    (code: string) => held.has(code)
  );
  const inside = () => game as unknown as Inside;
  const press = (code: string) => {
    held.add(code);
    step(h, 1);
    held.delete(code);
    step(h, 1);
  };
  step(h, 2);
  return { game, h, held, inside, press };
};

const toPlay = (h: Harness, press: (code: string) => void) => {
  press('Space');
  step(h, 70);
};

const stackOut = (
  h: Harness,
  inside: () => Inside,
  press: (code: string) => void
) => {
  for (let i = 0; i < 80 && inside().gameState === 'playing'; i++) {
    press('Space');
    step(h, 10);
  }
  step(h, 120);
};

describe('a run', () => {
  it('waits on the mode cards, then plays the chosen mode', () => {
    const { h, inside, press } = boot();
    step(h, 300);
    expect(inside().gameState).toBe('menu');
    press('ArrowRight');
    press('ArrowDown');
    press('Space');
    expect(inside().mode).toBe('daily');
    step(h, 70);
    expect(inside().gameState).toBe('playing');
  });

  it('does not treat a key held from before the first frame as a choice', () => {
    const game = new BlockPuzzleGame();
    const h = initGame(game);
    (h.services.input.isKeyPressed as jest.Mock).mockImplementation(
      (c: string) => c === 'Space'
    );
    step(h, 30);
    expect((game as unknown as Inside).gameState).toBe('menu');
  });

  it('plays through to a top out and reports believable numbers', () => {
    const { game, h, inside, press } = boot();
    toPlay(h, press);
    stackOut(h, inside, press);
    expect(game.isGameOver()).toBe(true);
    const score = game.getScore() as unknown as Record<string, number>;
    expect(score.score).toBeGreaterThan(0);
    expect(score).toMatchObject({
      puzzle_level: 1,
      unique_themes: 1,
      sprint_finished: 0,
    });
    expect(() =>
      validateTrustedGameSession({
        gameId: 'puzzle',
        score: score.score,
        pickups: score.pickups,
        timePlayedMs: score.timePlayedMs,
        metrics: collectSessionMetrics('puzzle', score),
      })
    ).not.toThrow();
    expect(h.services.analytics.trackGameEnd).toHaveBeenCalledTimes(1);
  });

  it('starts clean on play again, in the same mode', () => {
    const { game, h, inside, press } = boot();
    toPlay(h, press);
    stackOut(h, inside, press);
    game.restart();
    expect(inside().gameState).toBe('ready');
    expect(game.getScore().score).toBe(0);
    expect(game.getScore()).not.toHaveProperty('lines_cleared');
    step(h, 70);
    expect(inside().round.lines).toBe(0);
    expect(game.isGameOver()).toBe(false);
  });

  it('keeps what was earned when the run is ended from the pause menu', () => {
    const { game, h, press } = boot();
    toPlay(h, press);
    press('Space');
    game.pause();
    game.resume();
    game.finishRun();
    expect(game.isGameOver()).toBe(true);
    expect(game.getScore().score).toBeGreaterThan(0);
    step(h, 5);
  });

  it('finishes a sprint at forty rows, pays for time and records it', () => {
    const { game, h, inside, press } = boot();
    press('ArrowDown');
    toPlay(h, press);
    expect(inside().mode).toBe('sprint');
    const round = inside().round;
    round.lines = 39;
    round.board[ROWS - 1].fill('L', 0, 6);
    round.piece = { kind: 'I', rot: 0, x: 6, y: 5 };
    press('Space');
    step(h, 130);
    expect(game.isGameOver()).toBe(true);
    expect(game.getScore()).toMatchObject({ sprint_finished: 1 });
    expect(game.getScore().score).toBeGreaterThan(20_000);
    const saved = JSON.parse(
      localStorage.getItem(gameSaveKey('puzzle', 'guest'))!
    );
    expect(saved.bestSprint).toBeGreaterThan(0);
  });

  it('calls time on a two minute dash', () => {
    const { game, h, inside, press } = boot();
    press('ArrowRight');
    toPlay(h, press);
    expect(inside().mode).toBe('dash');
    // Keep the well from filling while the clock runs out.
    for (let s = 0; s < 125 && !game.isGameOver(); s++) {
      inside().round?.board.forEach(row => row.fill(null));
      step(h, 60);
    }
    expect(game.isGameOver()).toBe(true);
  });
});

describe('saves', () => {
  it('survives damaged data', () => {
    for (const raw of [
      null,
      'x',
      7,
      [],
      { bestClimb: -1, lastMode: 'nope', learned: 3 },
    ]) {
      const save = parseBlockSave(raw);
      expect(save.lastMode).toBe('climb');
      expect(save.bestClimb).toBe(0);
      expect(save.learned.move).toBe(false);
    }
  });

  it('round trips', () => {
    const save = parseBlockSave({
      lastMode: 'sprint',
      bestSprint: 71.4,
      learned: { drop: true },
    });
    expect(parseBlockSave(JSON.parse(JSON.stringify(save)))).toEqual(save);
  });
});

describe('achievements', () => {
  it('can all be fed by the end-of-run report', () => {
    const { game, h, press } = boot();
    toPlay(h, press);
    game.finishRun();
    const report = game.getScore() as unknown as Record<string, unknown>;
    const all = ACHIEVEMENTS.filter(a => a.gameId === 'puzzle');
    expect(all.length).toBe(9 + definition.achievements!.length);
    for (const { requirement } of all) {
      expect(Object.keys(report).concat('score')).toContain(requirement.type);
    }
  });
});
