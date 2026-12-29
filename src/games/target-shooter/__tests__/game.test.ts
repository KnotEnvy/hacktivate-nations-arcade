// The whole fair through the real game: a simulated shooter's hands are fed in
// as mouse and keys, and every screen is the one a player gets.

import { initGame, type Harness } from '@/games/shared/gameTestHarness';
import { ALL_DRILLS } from '../content/booths';
import type { Show } from '../core/show';
import { definition } from '../definition';
import { TargetShooterGame } from '../TargetShooterGame';
import { Bot, SKILLS } from '../testing/bots';

const DT = 1 / 60;
/** Minutes of play: `PROOF=1` runs it, the everyday suite does not. */
const proof = process.env.PROOF === '1' ? it : it.skip;

/**
 * Thousands of frames: draw only now and then, and forget what the mocks
 * recorded, or the run spends its time remembering canvas calls.
 */
let frames = 0;
function step(h: Harness, count: number): void {
  for (let i = 0; i < count; i++) {
    h.game.update(DT);
    if (frames++ % 30 === 0) {
      h.game.render(h.ctx);
      jest.clearAllMocks();
    }
  }
}

interface Hands {
  mouse: { x: number; y: number };
  button: boolean;
  keys: Set<string>;
}

function start(): { game: TargetShooterGame; h: Harness; hands: Hands } {
  const game = new TargetShooterGame();
  const h = initGame(game);
  const hands: Hands = {
    mouse: { x: 100, y: 100 },
    button: false,
    keys: new Set(),
  };
  const input = h.services.input as unknown as Record<string, jest.Mock>;
  input.getMousePosition.mockImplementation(() => ({ ...hands.mouse }));
  input.isMousePressed.mockImplementation(
    (b: number) => b === 0 && hands.button
  );
  input.isKeyPressed.mockImplementation((code: string) => hands.keys.has(code));
  return { game, h, hands };
}

function click(h: Harness, hands: Hands, x: number, y: number): void {
  hands.mouse = { x, y };
  step(h, 1);
  hands.button = true;
  step(h, 1);
  hands.button = false;
  step(h, 1);
}

const showOf = (game: TargetShooterGame): Show =>
  (game.screen as unknown as { show: Show }).show;

/** Play whatever is up with a bot until the game leaves the range. */
function shootOut(
  game: TargetShooterGame,
  h: Harness,
  hands: Hands,
  stopWhen: (show: Show) => boolean = () => false
): void {
  const bot = new Bot(SKILLS.expert, 'mouse', 5);
  const show = showOf(game);
  for (let i = 0; i < 60 * 600 && game.gameState === 'play'; i++) {
    hands.keys.clear();
    hands.button = false;
    if (!stopWhen(show)) {
      const want = bot.act(show.run, DT);
      if (want.point) hands.mouse = { ...want.point };
      // A button held over two frames is one press, so release between.
      hands.button = want.fire;
      if (want.reload) hands.keys.add('KeyR');
      if (want.breath) hands.keys.add('ShiftLeft');
    }
    step(h, 1);
  }
  hands.keys.clear();
  hands.button = false;
  step(h, 90);
}

const withinLimits = (data: Record<string, unknown>) => {
  for (const [key, max] of Object.entries(definition.scoring!.metrics!)) {
    expect(data[key]).toBeGreaterThanOrEqual(0);
    expect(data[key]).toBeLessThanOrEqual(max);
  }
};

beforeAll(() => {
  jest.spyOn(Math, 'random').mockReturnValue(0.42);
});

afterAll(() => jest.restoreAllMocks());

it('rings a newcomer into the warm-up, then ends and restarts the run', () => {
  const { game, h, hands } = start();
  step(h, 5);
  expect(game.gameState).toBe('title');
  click(h, hands, 400, 318);
  step(h, 70);
  expect(game.gameState).toBe('play');

  shootOut(game, h, hands);
  expect(game.gameState).toBe('results');
  expect(game.save.drills['warm-up'].medal).toBeGreaterThan(0);
  const earned = game.getScore();
  expect(earned.score).toBe(game.save.drills['warm-up'].best);
  expect(earned.pickups).toBe(game.save.drills['warm-up'].medal);

  game.toMap('close');
  step(h, 2);
  hands.keys.add('Space');
  step(h, 1);
  hands.keys.clear();
  expect(game.isGameOver()).toBe(true);
  withinLimits(game.getScore() as unknown as Record<string, unknown>);

  game.restart();
  step(h, 5);
  expect(game.gameState).toBe('title');
  expect(game.getScore().score).toBe(0);
  expect(game.save.drills['warm-up'].medal).toBeGreaterThan(0);
  game.destroy();
});

proof(
  'clears every drill and boss, then the daily and the Midnight Run',
  () => {
    const { game, h, hands } = start();
    for (const def of ALL_DRILLS) {
      game.play({ mode: 'drill', def });
      step(h, 2);
      shootOut(game, h, hands);
      expect([def.id, game.gameState]).toEqual([def.id, 'results']);
      expect([def.id, (game.save.drills[def.id]?.medal ?? 0) > 0]).toEqual([
        def.id,
        true,
      ]);
    }
    // No single run can outscore what the server will take.
    const { score, timePlayedMs } = game.getScore();
    const { maxScore, maxScorePerSecond, scoreGrace } = definition.scoring!;
    expect(score).toBeLessThan(maxScore!);
    expect(score).toBeLessThan(
      scoreGrace! + (maxScorePerSecond! * timePlayedMs) / 1000
    );

    game.play({ mode: 'daily' });
    step(h, 2);
    shootOut(game, h, hands);
    expect(game.gameState).toBe('results');
    expect(game.save.life.dailies).toBe(1);

    game.play({ mode: 'endless' });
    step(h, 2);
    // Stop shooting after a few waves and let the clock run out.
    shootOut(game, h, hands, show => show.result().wave >= 3);
    expect(game.gameState).toBe('results');
    expect(game.save.endless.wave).toBeGreaterThanOrEqual(3);
    withinLimits(game.getScore() as unknown as Record<string, unknown>);
    game.destroy();
  }
);
