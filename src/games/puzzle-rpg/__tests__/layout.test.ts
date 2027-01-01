// The upright page: the battle stacks without overlapping, and the road walked
// on it is the same road as on the 4:3 page, even when the phone keeps turning.

import { TextDecoder, TextEncoder } from 'util';
import { createRng } from '@/games/shared/fx/juice';
import { initGame, type Harness } from '@/games/shared/gameTestHarness';
import { COLS, ROWS } from '../battle/path';
import { definition } from '../definition';
import { PuzzleRpgGame } from '../PuzzleRpgGame';
import type { BattleScreen } from '../scenes/battle';
import { battleFrame, cellCentre } from '../scenes/layout';
import { Pilot, type Act } from '../testing/pilot';
import { quietCanvas } from '../testing/quiet';

Object.assign(globalThis, { TextEncoder, TextDecoder });
quietCanvas();

/** The shortest and tallest canvases the shell makes, and some between. */
const HEIGHTS = [1200, 1260, 1360, 1520, 1560, 1580, 1650];

const held = new Set<string>();
const mouse = { x: 0, y: 0, down: false };

function boot(height: number): { h: Harness; game: PuzzleRpgGame; reported: unknown[] } {
  const game = new PuzzleRpgGame();
  const h = initGame(game);
  h.canvas.height = height;
  const input = h.services.input as unknown as Record<string, jest.Mock>;
  input.isKeyPressed.mockImplementation((code: string) => held.has(code));
  input.getMousePosition.mockImplementation(() => ({ x: mouse.x, y: mouse.y }));
  input.isMousePressed.mockImplementation(() => mouse.down);
  input.isMouseDown.mockImplementation(() => mouse.down);
  // Everything the arcade is told: stats, coins and finished runs.
  const reported: unknown[] = [];
  const services = h.services as unknown as Record<string, Record<string, jest.Mock>>;
  for (const [service, method] of [
    ['analytics', 'trackGameEnd'],
    ['analytics', 'trackGameSpecificStat'],
    ['achievements', 'trackGameSpecificStat'],
    ['currency', 'addCoins'],
  ]) {
    services[service][method].mockImplementation((...args: unknown[]) => reported.push([method, ...args]));
  }
  game.update(1 / 60);
  return { h, game, reported };
}

const frames = (game: PuzzleRpgGame, n: number) => {
  for (let i = 0; i < n; i++) game.update(1 / 60);
};

function apply(game: PuzzleRpgGame, act: Act): void {
  if (act.kind === 'wait') return frames(game, 20);
  if (act.kind === 'key') {
    held.add(act.code);
    frames(game, 2);
    held.delete(act.code);
    return frames(game, 2);
  }
  const points = act.kind === 'click' ? [act] : act.points;
  Object.assign(mouse, { x: points[0].x, y: points[0].y, down: true });
  frames(game, 2);
  for (const p of points.slice(1)) {
    Object.assign(mouse, { x: p.x, y: p.y });
    frames(game, 1);
  }
  mouse.down = false;
  frames(game, 2);
}

/** From a new save until the first region is behind, on whatever shape `height` says. */
function walk(height: (action: number) => number) {
  jest.spyOn(Math, 'random').mockImplementation(createRng(4242));
  localStorage.clear();
  held.clear();
  mouse.down = false;
  const { h, game, reported } = boot(height(0));
  const pilot = new Pilot({ difficulty: 'traveller' });
  let actions = 0;
  while (!(game.save.region >= 1 && game.screen.constructor.name === 'MapScreen') && actions < 20_000) {
    if (game.isGameOver()) game.restart();
    h.canvas.height = height(actions);
    game.update(1 / 60);
    apply(game, pilot.next(game));
    actions++;
    if (actions % 10 === 0) {
      game.render(h.ctx);
      jest.clearAllMocks();
    }
  }
  return { actions, save: JSON.parse(JSON.stringify(game.save)), score: game.getScore(), reported };
}

describe('the upright page', () => {
  it('is asked for', () => {
    expect(definition.upright).toBe(true);
  });

  it.each(HEIGHTS)('stacks scene, stroke result, board and party on a %i tall screen', height => {
    const f = battleFrame(height);
    const boardBottom = f.grid.y + ROWS * f.grid.cell;
    expect(f.stage.y).toBeGreaterThanOrEqual(0);
    expect(f.readout.y).toBeGreaterThan(f.stage.y + 200);
    // The stroke's result sits wholly above the finger on the board.
    expect(f.readout.y + f.readout.h).toBeLessThanOrEqual(f.grid.y);
    expect(f.grid.x).toBeGreaterThanOrEqual(0);
    expect(f.grid.x + COLS * f.grid.cell).toBeLessThanOrEqual(800);
    for (const card of f.party) {
      expect(card.y).toBeGreaterThanOrEqual(boardBottom);
      expect(card.y + card.h).toBeLessThanOrEqual(height);
    }
    // 44 css px on the narrowest phone, where 800 units are 320 px.
    expect((f.grid.cell * 320) / 800).toBeGreaterThanOrEqual(44);
    expect((f.flee.h * 320) / 800).toBeGreaterThanOrEqual(44);
    // Height is all that keeps the board from the full width.
    expect(f.grid.cell).toBeGreaterThanOrEqual(height >= 1360 ? 128 : 120);
  });

  it('keeps the fight and the turn when the phone turns in mid-stroke', () => {
    jest.spyOn(Math, 'random').mockImplementation(createRng(4242));
    localStorage.clear();
    mouse.down = false;
    const { h, game } = boot(1580);
    const pilot = new Pilot({ difficulty: 'traveller' });
    for (let i = 0; i < 40 && game.screen.constructor.name !== 'BattleScreen'; i++) apply(game, pilot.next(game));
    const screen = game.screen as BattleScreen;
    expect(screen.constructor.name).toBe('BattleScreen');
    frames(game, 60);
    const before = JSON.stringify(screen.state);

    const colour = screen.state.tiles[0].e;
    const next = [1, COLS, COLS + 1].find(c => screen.state.tiles[c].e === colour) ?? 1;
    Object.assign(mouse, { ...cellCentre(0, screen.grid), down: true });
    frames(game, 2);
    Object.assign(mouse, cellCentre(next, screen.grid));
    frames(game, 2);
    expect(screen.path.length).toBeGreaterThan(0);

    h.canvas.height = 600;
    frames(game, 2);
    mouse.down = false;
    frames(game, 2);
    expect(game.screen).toBe(screen);
    expect(screen.path).toEqual([]);
    expect(JSON.stringify(screen.state)).toBe(before);
  });

  it(
    'walks the same first region on the 4:3 page, upright, and turning',
    () => {
      const wide = walk(() => 600);
      const upright = walk(() => 1580);
      const turning = walk(n => [600, 1200, 1650][Math.floor(n / 7) % 3]);
      expect(wide.save.region).toBe(1);
      expect(wide.save.stats.bosses).toBe(1);
      expect(wide.score.score).toBeGreaterThan(0);
      expect(wide.score.coinsEarned).toBeGreaterThan(0);
      expect(wide.reported.length).toBeGreaterThan(0);
      expect(upright).toEqual(wide);
      expect(turning).toEqual(wide);
    },
    600_000
  );
});
