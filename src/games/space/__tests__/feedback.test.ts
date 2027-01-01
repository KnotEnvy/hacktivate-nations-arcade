import { initGame, step } from '@/games/shared/gameTestHarness';
import { Effects } from '../render/effects';
import { World } from '../sim/world';
import { SpaceShooterGame } from '../SpaceShooterGame';

interface Pop {
  x: number;
  y: number;
  text: string;
  plate?: string;
}

const pops = (fx: Effects) => (fx as unknown as { popups: Pop[] }).popups;

describe('score pops', () => {
  it('adds a run of kills in one place into one figure', () => {
    const fx = new Effects();
    fx.popup(400, 220, '+100', 'score');
    fx.popup(430, 228, '+120', 'score');
    fx.popup(380, 236, '+130', 'combo');
    expect(pops(fx).map(p => p.text)).toEqual(['+350']);
  });

  it('never letters one line over another', () => {
    const fx = new Effects();
    for (const text of ['SQUADRON DOWN', 'HULL REPAIRED', 'WINGMAN DOWN']) {
      fx.popup(400, 260, text, 'good');
    }
    fx.popup(400, 262, '+450', 'elite');
    const ys = pops(fx).map(p => p.y);
    for (let i = 1; i < ys.length; i++) {
      expect(ys[i - 1] - ys[i]).toBeGreaterThanOrEqual(25);
    }
  });

  it('names a pickup on a plate, clear of the ship that took it', () => {
    const fx = new Effects();
    fx.handle({ type: 'pickup', kind: 'shield', x: 400, y: 500 });
    fx.handle({
      type: 'popup',
      x: 400,
      y: 480,
      text: 'SHIELD',
      tone: 'good',
    });
    expect(pops(fx)[0].plate).toBeDefined();
    expect(pops(fx)[0].y).toBeLessThan(480);
  });
});

describe('the start hints', () => {
  const start = () => {
    const h = initGame(new SpaceShooterGame({ seed: 3 }));
    const game = h.game as unknown as {
      hintAlpha(): number;
      world: World;
    };
    return { h, game };
  };

  it('go by themselves in about four seconds', () => {
    const { h, game } = start();
    step(h, 90);
    expect(game.hintAlpha()).toBeGreaterThan(0.9);
    step(h, 190);
    expect(game.hintAlpha()).toBeLessThanOrEqual(0);
  });

  it('go at the first thing the player does', () => {
    const { h, game } = start();
    step(h, 60);
    (h.services.input.isKeyPressed as jest.Mock).mockImplementation(
      (key: string) => key === 'ArrowLeft'
    );
    step(h, 20);
    expect(game.hintAlpha()).toBeLessThanOrEqual(0);
  });

  it('draws a tanker that has waited past its shot', () => {
    const { h, game } = start();
    step(h, 240);
    const [enemy] = game.world.enemies;
    enemy.telegraph = 2.5;
    const arc = h.ctx.arc as jest.Mock;
    arc.mockClear();
    h.game.render(h.ctx);
    expect(arc.mock.calls.length).toBeGreaterThan(0);
    expect(arc.mock.calls.every(call => call[2] >= 0)).toBe(true);
  });
});
