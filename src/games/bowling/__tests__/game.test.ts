import { initGame, step, type Harness } from '@/games/shared/gameTestHarness';
import { ACHIEVEMENTS } from '@/data/Achievements';
import { BowlingGame } from '../BowlingGame';
import { definition } from '../definition';
import { bowlSave, parseSave } from '../logic/save';

interface Keys {
  down: Set<string>;
}

function start(): { h: Harness; game: BowlingGame; keys: Keys } {
  const game = new BowlingGame();
  const h = initGame(game);
  const keys: Keys = { down: new Set() };
  (h.services.input.isKeyPressed as jest.Mock).mockImplementation((code: string) => keys.down.has(code));
  step(h, 2);
  return { h, game, keys };
}

function tap(h: Harness, keys: Keys, code: string): void {
  keys.down.add(code);
  step(h, 1);
  keys.down.delete(code);
  step(h, 1);
}

/** Updates only: the drawing is covered by the screenshots. */
function until(h: Harness, done: () => boolean, limit = 4000): void {
  for (let i = 0; i < limit; i++) {
    if (done()) return;
    h.game.update(1 / 30);
  }
  throw new Error('The game stopped moving');
}

/** Bowls the whole match with the default line, stopping the meter at `power`. */
function bowlMatch(h: Harness, game: BowlingGame, keys: Keys, frames = 0.65): void {
  for (let ball = 0; ball < 30; ball++) {
    until(h, () => game.view.phase === 'setup' || game.view.phase === 'result');
    if (game.view.phase === 'result') return;
    tap(h, keys, 'Space');
    step(h, Math.round(frames * 63) - 1);
    tap(h, keys, 'Space');
    expect(game.view.phase).toBe('rolling');
    step(h, 1);
  }
  throw new Error('More than a game of balls');
}

const payload = (game: BowlingGame) => game.getScore() as unknown as Record<string, number | boolean>;

describe('Retro Strike through its own loop', () => {
  beforeEach(() => jest.spyOn(Math, 'random').mockReturnValue(0.42));
  afterEach(() => jest.restoreAllMocks());

  it('plays a league match through to the result and ends the run', () => {
    const save = parseSave(null);
    save.beaten = 0;
    bowlSave.store(save);
    const { h, game, keys } = start();
    tap(h, keys, 'ArrowDown');
    tap(h, keys, 'Space');
    expect(game.view.screen).toBe('ladder');
    tap(h, keys, 'Space');
    expect(game.view.screen).toBe('intro');
    tap(h, keys, 'Space');
    expect(game.view).toMatchObject({ screen: 'play', phase: 'setup', mode: 'league' });
    bowlMatch(h, game, keys);
    expect(game.view.phase).toBe('result');

    const run = payload(game);
    expect(run.totalScore).toBe(run.score);
    expect(run.score).toBeGreaterThan(80);
    // Every limit the server checks, and every achievement's metric.
    const limits = definition.scoring!;
    expect(run.score).toBeLessThanOrEqual(limits.maxScore);
    expect(run.pickups).toBeLessThanOrEqual(limits.maxPickups);
    for (const [key, max] of Object.entries(limits.metrics!)) expect(Number(run[key])).toBeLessThanOrEqual(max);
    const mine = [...ACHIEVEMENTS.filter(a => a.gameId === 'bowling'), ...definition.achievements!];
    for (const a of mine) {
      expect(run).toHaveProperty(a.requirement.type);
      expect(limits.metrics![a.requirement.type]).toBeGreaterThanOrEqual(a.requirement.value);
    }
    expect(bowlSave.load().games).toBe(1);

    step(h, 60);
    tap(h, keys, 'Space');
    expect(h.game.isGameOver!()).toBe(true);
    expect(h.services.currency.addCoins).toHaveBeenCalledTimes(1);

    h.game.restart!();
    step(h, 2);
    expect(game.view).toMatchObject({ screen: 'title', focus: 'league' });
    expect(payload(game)).toMatchObject({ score: 0, pickups: 0 });
    expect(payload(game).strikes).toBeUndefined();
  }, 120_000);

  it('lets one press skip a rival frame, then waits for your ball', () => {
    const { h, game, keys } = start();
    tap(h, keys, 'ArrowDown');
    tap(h, keys, 'Space');
    tap(h, keys, 'Space');
    tap(h, keys, 'Space');
    // Your frame: one ball for a strike, two otherwise.
    for (let ball = 0; ball < 2 && game.view.phase === 'setup'; ball++) {
      tap(h, keys, 'Space');
      step(h, 40);
      tap(h, keys, 'Space');
      until(h, () => game.view.phase === 'setup' || game.view.phase === 'rival');
    }
    expect(game.view.phase).toBe('rival');
    step(h, 30);
    tap(h, keys, 'Space');
    expect(game.view.phase).toBe('setup');
    step(h, 120);
    // The press that skipped does not also start your swing.
    expect(game.view.phase).toBe('setup');
  });

  it('counts a trick shot star and cashes out', () => {
    const { h, game, keys } = start();
    tap(h, keys, 'ArrowDown');
    tap(h, keys, 'ArrowDown');
    tap(h, keys, 'Space');
    expect(game.view.screen).toBe('tricks');
    tap(h, keys, 'Space');
    expect(game.view).toMatchObject({ screen: 'play', mode: 'trick' });
    // Plastic ball, board 33 to board 27, no hook: across the lane to the ten.
    tap(h, keys, 'KeyB');
    for (let i = 0; i < 15; i++) tap(h, keys, 'ArrowLeft');
    tap(h, keys, 'ArrowDown');
    for (let i = 0; i < 10; i++) tap(h, keys, 'ArrowLeft');
    tap(h, keys, 'ArrowDown');
    tap(h, keys, 'ArrowRight');
    tap(h, keys, 'ArrowRight');
    tap(h, keys, 'Space');
    step(h, 40);
    tap(h, keys, 'Space');
    until(h, () => game.view.phase === 'trickResult');
    expect(bowlSave.load().trickStars[0]).toBe(3);
    expect(payload(game)).toMatchObject({ score: 3, trickStars: 3, trickCleared: 1 });
    expect(payload(game).totalScore).toBeUndefined();

    step(h, 40);
    tap(h, keys, 'Backspace');
    expect(game.view.screen).toBe('tricks');
    // Down from the shot grid to the buttons under it, then across to cash out.
    for (let i = 0; i < 3; i++) tap(h, keys, 'ArrowDown');
    for (let i = 0; i < 4; i++) tap(h, keys, 'ArrowRight');
    expect(game.view.focus).toBe('finish');
    tap(h, keys, 'Space');
    expect(h.game.isGameOver!()).toBe(true);
  });

  it('keeps nothing from a run abandoned before the first ball', () => {
    const { h, game } = start();
    game.destroy();
    expect(payload(game).totalScore).toBeUndefined();
    expect(h.game.isGameOver!()).toBe(true);
  });

  it('does not let the key that started the run choose a mode', () => {
    const game = new BowlingGame();
    const h = initGame(game);
    (h.services.input.isKeyPressed as jest.Mock).mockImplementation((code: string) => code === 'Space');
    step(h, 10);
    expect(game.view.screen).toBe('title');
  });
});
