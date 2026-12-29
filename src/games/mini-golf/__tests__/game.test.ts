import { initGame, step, type Harness } from '@/games/shared/gameTestHarness';
import { HOLES } from '../content/holes';
import { definition } from '../definition';
import { golfSave } from '../logic/save';
import { MiniGolfGame } from '../MiniGolfGame';
import { SOLUTIONS } from '../testing/solutions';

/** What the test reaches into to replay a solver's line exactly. */
interface Inside {
  state: string;
  angle: number;
  power: number;
  holeTime: number;
  putt(): void;
}

function start() {
  const game = new MiniGolfGame();
  const h = initGame(game);
  const down = new Set<string>();
  (h.services.input.isKeyPressed as jest.Mock).mockImplementation((code: string) => down.has(code));
  step(h, 2);
  const tap = (code: string) => {
    down.add(code);
    step(h, 1);
    down.delete(code);
    step(h, 1);
  };
  return { h, game, inside: game as unknown as Inside, tap };
}

function until(h: Harness, done: () => boolean): void {
  for (let i = 0; i < 3000; i++) {
    if (done()) return;
    h.game.update(1 / 60);
  }
  throw new Error('The ball never settled');
}

const payload = (h: Harness) => h.game.getScore!() as unknown as Record<string, unknown>;

describe('Mini Golf through its own loop', () => {
  it('plays all nine holes, finishes the round and restarts clean', () => {
    const { h, inside, tap } = start();
    tap('Space');
    expect(inside.state).toBe('aim');

    HOLES.forEach((hole, i) => {
      // The solver counts each wait from the moment the ball stopped.
      let stopped = 0;
      for (const shot of SOLUTIONS[i]) {
        if (inside.state !== 'aim') break;
        inside.holeTime = stopped + shot.wait;
        inside.angle = (shot.angle * Math.PI) / 180;
        inside.power = shot.power / 100;
        inside.putt();
        until(h, () => inside.state !== 'roll');
        stopped = inside.holeTime;
      }
      expect([hole.name, inside.state]).toEqual([hole.name, 'holed']);
      step(h, 120);
      expect(inside.state).toBe('card');
      step(h, 40);
      tap('Space');
    });

    expect(inside.state).toBe('end');
    const run = payload(h);
    expect(run.holesCompleted).toBe(9);
    expect(run.golfRounds).toBe(1);
    expect(run.golfUnderPar).toBeGreaterThan(0);
    const limits = definition.scoring!;
    expect(run.score).toBeLessThanOrEqual(limits.maxScore);
    expect(run.pickups).toBeLessThanOrEqual(limits.maxPickups);
    for (const [key, max] of Object.entries(limits.metrics!)) expect(Number(run[key])).toBeLessThanOrEqual(max);
    for (const a of definition.achievements!) expect(run).toHaveProperty(a.requirement.type);
    expect(golfSave.load()).toMatchObject({ rounds: 1 });

    step(h, 90);
    tap('Space');
    expect(h.game.isGameOver!()).toBe(true);
    expect(h.services.currency.addCoins).toHaveBeenCalledTimes(1);

    h.game.restart!();
    step(h, 2);
    expect(inside.state).toBe('title');
    expect(payload(h)).toMatchObject({ score: 0, pickups: 0 });
    expect(payload(h).holesCompleted).toBeUndefined();
  });

  it('counts a stroke from the keyboard', () => {
    const { h, inside, tap } = start();
    tap('Space');
    tap('ArrowUp');
    tap('Space');
    expect(inside.state).toBe('roll');
    until(h, () => inside.state !== 'roll');
  });

  it('does not let the key that started the run tee off', () => {
    const game = new MiniGolfGame();
    const h = initGame(game);
    (h.services.input.isKeyPressed as jest.Mock).mockImplementation((code: string) => code === 'Space');
    step(h, 10);
    expect((game as unknown as Inside).state).toBe('title');
  });
});
