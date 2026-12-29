import { initGame, step, type Harness } from '@/games/shared/gameTestHarness';
import { HOLES } from '../content/holes';
import { definition } from '../definition';
import { compileCourse, forecastJump, rollOut } from '../logic/physics';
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

describe('the boost pad says what it will do', () => {
  const hole = HOLES[2];
  const course = compileCourse(hole);
  const pad = hole.jumps![0].rect;
  const angle = Math.atan2(
    pad.y + pad.h / 2 - hole.tee.y,
    pad.x + pad.w / 2 - hole.tee.x
  );
  const at = (power: number) => forecastJump(course, hole.tee, angle, power, 0);

  it('tells too soft, wet and safe apart, and agrees with the real roll', () => {
    expect(at(0.4)!.kind).toBe('slow');
    expect(at(0.84)!.kind).toBe('splash');
    expect(at(0.96)!.kind).toBe('lands');
    for (let power = 0.56; power <= 1; power += 0.02) {
      const wet = rollOut(course, hole.tee, angle, power, 0).events.some(
        e => e.kind === 'water'
      );
      expect([power, at(power)!.kind === 'splash']).toEqual([power, wet]);
    }
  });

  it('stays quiet for a putt that never reaches a pad', () => {
    expect(forecastJump(course, hole.tee, -Math.PI / 2, 0.8, 0)).toBeNull();
    expect(
      forecastJump(compileCourse(HOLES[0]), HOLES[0].tee, 0, 0.8, 0)
    ).toBeNull();
  });
});

describe('a drag carried off the picture', () => {
  it('keeps the aim out there, and putts from it on release', () => {
    const { h, inside, tap } = start();
    tap('Space');
    let fingers: Array<{ id: number; x: number; y: number }> = [];
    (h.services.input.getTouches as jest.Mock).mockImplementation(
      () => fingers
    );
    step(h, 2);
    fingers = [{ id: 1, x: 300, y: 500 }];
    step(h, 2);
    // Below the picture and off its left edge, as on a phone held upright
    fingers = [{ id: 1, x: -40, y: 690 }];
    step(h, 5);
    const aimed = inside.angle;
    expect(inside.state).toBe('aim');
    expect(inside.power).toBe(1);
    expect(aimed).toBeCloseTo(Math.atan2(500 - 690, 300 - -40));
    fingers = [];
    step(h, 1);
    expect(inside.state).toBe('roll');
  });
});
