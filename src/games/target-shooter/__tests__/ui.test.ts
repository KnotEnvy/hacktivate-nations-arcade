// What the player reads on and around the range: the booth's name plate, the
// jam callout, each drill's advice and which score is banked.

import { initGame, type Harness } from '@/games/shared/gameTestHarness';
import { ALL_DRILLS, drillById } from '../content/booths';
import { TargetShooterGame } from '../TargetShooterGame';

const DT = 1 / 60;

function start(): { game: TargetShooterGame; h: Harness } {
  const game = new TargetShooterGame();
  const h = initGame(game);
  return { game, h };
}

/** Draw one frame and return everything it wrote. */
function words(game: TargetShooterGame, h: Harness): string[] {
  const fill = h.ctx.fillText as jest.Mock;
  fill.mockClear();
  game.render(h.ctx);
  return fill.mock.calls.map(c => String(c[0]));
}

function run(game: TargetShooterGame, seconds: number): void {
  for (let i = 0; i < seconds * 60; i++) game.update(DT);
}

const drill = (id: string) => ({ mode: 'drill' as const, def: drillById(id)! });

it('has its own advice for every drill after the first', () => {
  const [first, ...rest] = ALL_DRILLS;
  expect(first.id).toBe('warm-up');
  expect(rest.filter(d => !d.tip).map(d => d.id)).toEqual([]);
  expect(new Set(rest.map(d => d.tip)).size).toBe(rest.length);
});

it("shows a drill's advice on the first play, not the warm-up's", () => {
  const { game, h } = start();
  game.play(drill('duck-parade'));
  run(game, 1);
  const seen = words(game, h);
  expect(seen).toContain(drillById('duck-parade')!.tip);
  expect(seen.join(' ')).not.toContain('tin');
});

it('keeps the name plate off the menus and out from under a hint', () => {
  const { game, h } = start();
  for (const open of [
    () => game.toMap(),
    () => game.toBooth(0),
    () => game.toIntro(drill('warm-up')),
  ]) {
    open();
    run(game, 0.2);
    // The plate is the one thing that writes the name in capitals.
    expect(words(game, h)).not.toContain('TIN ALLEY');
  }

  game.play(drill('duck-parade'));
  run(game, 1);
  expect(words(game, h)).not.toContain('TIN ALLEY');

  // Once a newcomer has found the range and the advice has gone, it is back.
  const show = (game.screen as unknown as { show: { run: { hits: number } } })
    .show;
  show.run.hits = 3;
  run(game, 6);
  expect(words(game, h)).toContain('TIN ALLEY');
});

it('calls a jam above the sights, clear of the name plate', () => {
  const { game } = start();
  game.play(drill('warm-up'));
  run(game, 0.5);
  const inside = game as unknown as {
    effects: { float: (...args: unknown[]) => void };
    screen: {
      show: { run: { reticle: { x: number; y: number } } };
      react: (event: { type: string }) => void;
    };
  };
  const float = jest.spyOn(inside.effects, 'float');
  inside.screen.react({ type: 'jam' });
  const [, y, value] = float.mock.calls[0] as [number, number, string];
  expect(value).toBe('JAM');
  expect(y).toBeLessThan(inside.screen.show.run.reticle.y);
  // The plate starts at 453 and the lettering is 26 high.
  expect(y).toBeLessThanOrEqual(420);
});

it("says which number is the round's and which is banked", () => {
  const { game, h } = start();
  game.play(drill('warm-up'));
  run(game, 0.2);
  const seen = words(game, h);
  expect(seen).toContain('ROUND');
  expect(seen).toContain(`BANKED ${game.getScore().score}`);
});
