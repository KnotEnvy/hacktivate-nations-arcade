import { TextEncoder } from 'util';
import { initGame, step, type Harness } from '@/games/shared/gameTestHarness';
import { gameSaveKey } from '@/games/shared/save/GameSave';
import { validateTrustedGameSession } from '@/lib/trustedProgression';
import { BattleArenaGame } from '../BattleArenaGame';
import { definition } from '../definition';
import { parseProgress, progressSave } from '../save/progress';
import { strikeFighter } from '../sim/combat';
import { setState } from '../sim/fighter';

// jsdom has no TextEncoder, which GameSave uses to size a save.
Object.assign(globalThis, { TextEncoder });

interface Bench extends Harness {
  game: BattleArenaGame;
  held: Set<string>;
  press(code: string): void;
}

function bench(held = new Set<string>()): Bench {
  const game = new BattleArenaGame();
  const h = initGame(game);
  jest
    .mocked(h.services.input.isKeyPressed)
    .mockImplementation((code: string) => held.has(code));
  return {
    ...h,
    game,
    held,
    press(code) {
      held.add(code);
      step(this, 2);
      held.delete(code);
      step(this, 2);
    },
  };
}

/** Fells every rival with real blows, so the tally counts them. */
function clearSand(game: BattleArenaGame): void {
  const w = game.world;
  const me = w.fighters.find(f => f.isPlayer)!;
  for (const f of w.fighters) {
    if (f === me || f.state === 'ko') continue;
    f.invuln = 0;
    setState(f, 'free');
    strikeFighter(
      w,
      me,
      f,
      { dmg: 9999, poise: 0, push: 0, unblockable: true },
      { source: 'script', moveId: 'test', x: me.x, y: me.y, sweet: false }
    );
  }
}

function until(b: Bench, done: () => boolean, frames = 600): void {
  for (let i = 0; i < frames && !done(); i++) step(b, 1);
  expect(done()).toBe(true);
}

/** Clears whatever is on screen until the run reaches its results. */
function playOut(b: Bench): void {
  const { game } = b;
  for (let guard = 0; guard < 80 && game.screen !== 'results'; guard++) {
    if (game.screen === 'fight') {
      clearSand(game);
      until(b, () => game.screen !== 'fight');
    } else {
      step(b, 40);
      b.press('Enter');
    }
  }
  expect(game.screen).toBe('results');
}

beforeEach(() => localStorage.clear());

it('ignores a key still held from the start button', () => {
  const held = new Set(['Enter']);
  const b = bench(held);
  step(b, 30);
  expect(b.game.screen).toBe('title');
  held.clear();
  step(b, 2);
  b.press('Enter');
  expect(b.game.screen).toBe('select');
});

it('plays a whole gauntlet from the title to a saved, believable result', () => {
  const b = bench();
  step(b, 2);
  b.press('Enter'); // gauntlet
  b.press('Enter'); // fighter
  b.press('Enter'); // fight
  expect(b.game.screen).toBe('intro');
  playOut(b);

  const run = b.game.run!;
  expect(run.victory).toBe(true);
  expect(b.game.summary!.headline).toBe('Gauntlet cleared');
  const saved = progressSave.load();
  expect(saved.best.gauntletClears).toBe(1);
  expect(saved.totals.champions).toBe(3);
  expect(saved.taught).toBe(true);

  step(b, 70);
  b.press('Enter');
  expect(b.game.isGameOver()).toBe(true);
  const result = b.game.getScore() as unknown as Record<string, number>;
  expect(result.arenaGauntletClears).toBe(1);
  expect(result.arenaChampions).toBe(3);
  expect(result.arenaBiggestMelee).toBe(7);

  // What the server would accept, after a gauntlet played at a human pace.
  const metrics = Object.fromEntries(
    Object.keys(definition.scoring!.metrics!).map(k => [k, result[k]])
  );
  expect(Object.values(metrics).every(Number.isFinite)).toBe(true);
  expect(() =>
    validateTrustedGameSession({
      gameId: 'battle-arena',
      score: result.score,
      pickups: result.pickups,
      timePlayedMs: 4 * 60_000,
      metrics,
    })
  ).not.toThrow();
  for (const a of definition.achievements!) {
    expect(Object.keys(metrics)).toContain(a.requirement.type);
  }
});

it('starts clean again after a restart, one press from the next fight', () => {
  const b = bench();
  step(b, 2);
  b.game.startRun('vela');
  clearSand(b.game);
  b.game.restart();
  expect(b.game.screen).toBe('select');
  expect(b.game.run).toBeNull();
  expect(b.game.getScore().score).toBe(0);
  step(b, 2);
  b.press('Enter');
  expect(b.game.screen).toBe('intro');
  expect(b.game.run!.boutsWon).toBe(0);
});

it('says who felled you', () => {
  const b = bench();
  step(b, 2);
  b.game.startRun('vela');
  step(b, 30);
  b.press('Enter');
  const w = b.game.world;
  const [me, rival] = w.fighters;
  me.invuln = 0;
  strikeFighter(
    w,
    rival,
    me,
    { dmg: 9999, poise: 0, push: 0, unblockable: true },
    { source: 'script', moveId: 'test', x: rival.x, y: rival.y, sweet: false }
  );
  until(b, () => b.game.screen === 'verdict');
  step(b, 20);
  const drawn = jest.mocked(b.ctx.fillText).mock.calls.map(c => c[0]);
  expect(drawn).toContain(`${rival.name} landed the last blow`);
});

describe('the save', () => {
  it('survives a round trip and repairs damage', () => {
    const p = parseProgress(null);
    p.xp.oryx = 640;
    p.colours.oryx = 2;
    p.difficulty = 'champion';
    p.wonWith = ['oryx'];
    expect(progressSave.store(p)).toBe(true);
    expect(progressSave.load()).toEqual(p);

    localStorage.setItem(gameSaveKey('battle-arena', 'guest'), '{not json');
    expect(progressSave.load()).toEqual(parseProgress(null));

    const mended = parseProgress({
      difficulty: 'impossible',
      xp: { vela: -5, brugg: 'lots', sable: 200 },
      wonWith: ['nobody', 'sable'],
      totals: [1, 2],
      best: { survivalKos: Infinity },
    });
    expect(mended.difficulty).toBe('gladiator');
    expect(mended.xp).toMatchObject({ vela: 0, brugg: 0, sable: 200 });
    expect(mended.wonWith).toEqual(['sable']);
    expect(mended.totals.boutsWon).toBe(0);
    expect(mended.best.survivalKos).toBe(0);
  });
});
