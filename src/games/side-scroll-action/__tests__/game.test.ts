import { TextEncoder } from 'util';
import { initGame, step, type Harness } from '@/games/shared/gameTestHarness';
import { STAGES } from '../content';
import { definition } from '../definition';
import { SideScrollGame } from '../SideScrollGame';

// jsdom has no TextEncoder, which the save helper needs.
Object.assign(global, { TextEncoder });

const setup = () => {
  const game = new SideScrollGame();
  const h = initGame(game);
  const held = new Set<string>();
  (h.services.input.isKeyPressed as jest.Mock).mockImplementation((code: string) => held.has(code));
  step(h, 20);
  /** One real press: the menus listen on the document, the run polls input. */
  const press = (code: string) => {
    document.dispatchEvent(new KeyboardEvent('keydown', { code }));
    held.add(code);
    step(h, 2);
    held.delete(code);
    document.dispatchEvent(new KeyboardEvent('keyup', { code }));
    step(h, 20);
  };
  return { game, h, held, press };
};

/** Title to the first stage with nothing but the confirm key. */
const rollOut = (press: (code: string) => void) => {
  press('Space');
  press('Space');
  press('Space');
};

/** Decides the current stage and waits for the tally. */
const end = (game: SideScrollGame, h: Harness, outcome: 'cleared' | 'over') => {
  const world = game.snapshot().world!;
  world.status = outcome;
  step(h, 240);
  expect(game.snapshot().view).toBe('results');
};

describe('the cabinet', () => {
  afterEach(() => localStorage.clear());

  it('gets from the title to play in three presses, and runs', () => {
    const { game, h, held, press } = setup();
    expect(game.snapshot().view).toBe('title');
    rollOut(press);
    expect(game.snapshot().view).toBe('play');
    const from = game.snapshot().world!.player.x;
    held.add('KeyD');
    held.add('KeyJ');
    step(h, 90);
    const world = game.snapshot().world!;
    expect(world.player.x).toBeGreaterThan(from + 200);
    expect(world.stats.shots).toBeGreaterThan(5);
  });

  it('ignores a key still repeating from the Start button', () => {
    const { game, h, held } = setup();
    held.add('Space');
    document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', repeat: true }));
    step(h, 30);
    expect(game.snapshot().view).toBe('title');
  });

  it('plays a whole campaign through to a believable score', () => {
    const { game, h, press } = setup();
    rollOut(press);
    for (let stage = 0; stage < 4; stage++) {
      end(game, h, 'cleared');
      step(h, 30);
      if (stage < 3) press('Space');
    }
    // The last tally has no next stage: finishing is the default.
    expect(game.isGameOver()).toBe(false);
    press('Space');
    expect(game.isGameOver()).toBe(true);
    const result = game.getScore() as ReturnType<SideScrollGame['getScore']> & Record<string, number>;
    expect(result.rustline_campaign).toBe(1);
    expect(result.rustline_stages).toBe(4);
    expect(result.score).toBeGreaterThan(0);
    expect(result.score).toBeLessThan(definition.scoring!.maxScore);
    expect(game.snapshot().save.cleared).toHaveLength(4);
  });

  it('offers a retry after a lost stage and restarts clean', () => {
    const { game, h, press } = setup();
    rollOut(press);
    end(game, h, 'over');
    step(h, 30);
    press('Space');
    expect(game.snapshot().view).toBe('play');
    expect(game.snapshot().world!.status).toBe('playing');

    game.finishRun();
    game.restart!();
    step(h, 20);
    expect(game.isGameOver()).toBe(false);
    expect(game.getScore()).toMatchObject({ score: 0, pickups: 0, rustline_stages: 0 });
    expect(game.snapshot().world).toBeNull();
    expect(game.snapshot().view).toBe('brief');
  });

  it('keeps the salvage when a run is abandoned mid-stage', () => {
    const { game, press } = setup();
    rollOut(press);
    game.snapshot().world!.stats.scrap = 25;
    game.finishRun();
    expect(JSON.parse(localStorage.getItem('hna-save:side-scroll-action:guest')!).scrap).toBe(25);
  });

  it('banks at a checkpoint, and pays each piece of scrap once', () => {
    const { game, h, press } = setup();
    const saved = () =>
      JSON.parse(localStorage.getItem('hna-save:side-scroll-action:guest') ?? '{}').scrap ?? 0;
    const hud = () => {
      jest.mocked(h.ctx.fillText).mockClear();
      step(h, 1);
      return jest.mocked(h.ctx.fillText).mock.calls.map(c => String(c[0]));
    };
    rollOut(press);
    const world = game.snapshot().world!;
    world.stats.scrap = 7;
    expect(hud()).toEqual(expect.arrayContaining(['CARRIED', '7', 'BANKED', '0']));
    expect(saved()).toBe(0);

    const checkpoint = STAGES.yard.checkpoints[1];
    Object.assign(world.player, { x: checkpoint.x, y: checkpoint.y });
    step(h, 1);
    expect(world.checkpoint).toBe(1);
    expect(saved()).toBe(7);
    expect(hud()).toEqual(expect.arrayContaining(['CARRIED', '0', 'BANKED', '7']));

    world.stats.scrap += 3;
    end(game, h, 'cleared');
    expect(saved()).toBe(10);
  });
});
