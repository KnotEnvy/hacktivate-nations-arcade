// The whole road, walked through the real screens with nothing but clicks,
// keys and strokes, reloading from the save along the way. A short leg always
// runs; PROOF=1 walks all five regions and ten floors of the stair.

import { TextDecoder, TextEncoder } from 'util';
import { createRng } from '@/games/shared/fx/juice';
import { initGame, type Harness } from '@/games/shared/gameTestHarness';
import type { Difficulty } from '../battle/types';
import { PuzzleRpgGame } from '../PuzzleRpgGame';
import { Pilot, type Act } from '../testing/pilot';
import { quietCanvas } from '../testing/quiet';

Object.assign(globalThis, { TextEncoder, TextDecoder });
quietCanvas();

const held = new Set<string>();
const mouse = { x: 0, y: 0, down: false };

function boot(): { h: Harness; game: PuzzleRpgGame } {
  const game = new PuzzleRpgGame();
  const h = initGame(game);
  const input = h.services.input as unknown as Record<string, jest.Mock>;
  input.isKeyPressed.mockImplementation((code: string) => held.has(code));
  input.getMousePosition.mockImplementation(() => ({ x: mouse.x, y: mouse.y }));
  input.isMousePressed.mockImplementation(() => mouse.down);
  input.isMouseDown.mockImplementation(() => mouse.down);
  return { h, game };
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

interface Walk {
  pilot: Pilot;
  game: PuzzleRpgGame;
  reloads: string[];
  actions: number;
}

function walk(difficulty: Difficulty, floors: number, until: (w: Walk) => boolean): Walk {
  let { h, game } = boot();
  frames(game, 2);
  const pilot = new Pilot({ difficulty, floors });
  const out: Walk = { pilot, game, reloads: [], actions: 0 };
  const reloaded = new Set<string>();
  let same = 0;
  let last = '';
  while (!until(out) && out.actions < 60_000) {
    if (game.isGameOver()) {
      game.restart();
      frames(game, 2);
    }
    apply(game, pilot.next(game));
    out.actions++;
    if (out.actions % 25 === 0) {
      game.render(h.ctx);
      jest.clearAllMocks();
    }
    const screen = game.screen.constructor.name;
    const fingerprint = `${screen}${JSON.stringify(game.save)}`;
    same = fingerprint === last ? same + 1 : 0;
    last = fingerprint;
    if (same > 400) throw new Error(`stuck on ${screen} at ${game.save.battle?.node ?? game.save.puzzle?.node ?? game.save.region}`);

    // Once per region and kind of place, shut the game and start it again.
    const place = game.save.place;
    const midway =
      (screen === 'BattleScreen' && (game.save.battle?.state.turn ?? 0) >= 3) ||
      (screen === 'PuzzleScreen' && (game.save.puzzle?.history.length ?? 0) >= 1) ||
      screen === 'MapScreen';
    const key = `${game.save.region}:${screen}`;
    if (midway && !reloaded.has(key)) {
      reloaded.add(key);
      const before = JSON.parse(JSON.stringify(game.save));
      ({ h, game } = boot());
      frames(game, 2);
      expect(game.save).toEqual(before);
      // Back through the cover to exactly where the road was left.
      apply(game, pilot.next(game));
      expect([place, game.screen.constructor.name]).toEqual([place, screen]);
      out.game = game;
      out.reloads.push(key);
    }
  }
  return out;
}

const report = (difficulty: string, { pilot, game, reloads, actions }: Walk): string =>
  [
    `${difficulty}: ${actions} inputs, ${reloads.length} reloads, level ${Math.max(...pilot.log.map(r => r.level))}, tower best ${game.save.stats.towerBest}, ${game.save.solved.length} rooms`,
    ...pilot.log.map((r, i) => `  ${i < 5 ? `region ${i + 1}` : 'stair   '} fights ${r.battles} strokes ${r.strokes} losses ${r.losses} level ${r.level} oil +${r.oilIn} -${r.oilOut}`),
    `  skills ${Object.values(game.save.heroes).reduce((n, h) => n + h.skills.length, 0)}, charms ${game.save.charms.length}, brushes ${game.save.brushes.length}, oil left ${game.save.oil}`,
  ].join('\n');

beforeEach(() => {
  jest.spyOn(Math, 'random').mockImplementation(createRng(4242));
  localStorage.clear();
  held.clear();
  mouse.down = false;
});

const full = process.env.PROOF === '1';

describe('the road, walked through the screens', () => {
  it('gets from a new save past the first great foe, reloading on the way', () => {
    const w = walk('traveller', 0, x => x.game.save.region >= 1 && x.game.screen.constructor.name === 'MapScreen');
    expect(w.game.save.region).toBe(1);
    expect(w.reloads).toEqual(expect.arrayContaining(['0:BattleScreen', '0:PuzzleScreen', '0:MapScreen']));
    expect(w.game.save.stats.bosses).toBe(1);
  }, 120_000);

  (full ? it.each(['traveller', 'adept'] as const) : it.skip.each(['traveller', 'adept'] as const))(
    'finishes the story and ten stair floors on %s',
    difficulty => {
      const w = walk(difficulty, 10, x => x.pilot.done);
      process.stdout.write(`${report(difficulty, w)}\n`);
      expect(w.pilot.done).toBe(true);
      expect(w.game.save.seen).toContain('ending');
      expect(w.game.save.stats.towerBest).toBeGreaterThanOrEqual(10);
      expect(w.game.save.stats.bosses).toBeGreaterThanOrEqual(5);
    },
    900_000
  );
});
