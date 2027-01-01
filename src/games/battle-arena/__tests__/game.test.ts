import { initGame, step, type Harness } from '@/games/shared/gameTestHarness';
import { gameSaveKey } from '@/games/shared/save/GameSave';
import { validateTrustedGameSession } from '@/lib/trustedProgression';
import { BattleArenaGame } from '../BattleArenaGame';
import { definition } from '../definition';
import { parseProgress, progressSave } from '../save/progress';
import { strikeFighter } from '../sim/combat';
import { setState } from '../sim/fighter';
import { Bot } from '../testing/bot';
import { keysFor } from '../testing/drive';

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

function until(b: Bench, done: () => boolean, frames = 900): void {
  for (let i = 0; i < frames && !done(); i++) step(b, 1);
  expect(done()).toBe(true);
}

/** Many updates and one picture: drawing every frame only slows the suite. */
function skip(b: Bench, frames: number): void {
  for (let i = 1; i < frames; i++) b.game.update(1 / 60);
  step(b, 1);
}

/** Clears whatever is on screen until the run reaches `screen`. */
function playTo(b: Bench, done: () => boolean): void {
  for (let guard = 0; guard < 200 && !done(); guard++) {
    if (b.game.screen === 'fight') {
      clearSand(b.game);
      skip(b, 30);
    } else {
      skip(b, 100);
      if (!done()) b.press('Enter');
    }
  }
  expect(done()).toBe(true);
}

/** Title, gauntlet, the first fighter, to the sand. */
function intoGauntlet(b: Bench): void {
  step(b, 2);
  b.press('Enter'); // gauntlet
  b.press('Enter'); // fighter
  b.press('Enter'); // fight
  expect(b.game.screen).toBe('intro');
}

function report(b: Bench, timePlayedMs: number): Record<string, number> {
  const result = b.game.getScore() as unknown as Record<string, number>;
  const metrics = Object.fromEntries(
    Object.keys(definition.scoring!.metrics!)
      .filter(k => k in result)
      .map(k => [k, result[k]])
  );
  // What the server would accept, after a run played at a human pace.
  expect(Object.values(metrics).every(Number.isFinite)).toBe(true);
  expect(() =>
    validateTrustedGameSession({
      gameId: 'battle-arena',
      score: result.score,
      pickups: result.pickups,
      timePlayedMs,
      metrics,
    })
  ).not.toThrow();
  return result;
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

/** Past the intro card, standing on the sand. */
function toReady(b: Bench): void {
  intoGauntlet(b);
  step(b, 30);
  b.press('Enter');
  expect(b.game.screen).toBe('fight');
}

const places = (game: BattleArenaGame) =>
  game.world.fighters.map(f => [f.x, f.y, f.state]);

it('holds both sides for a beat before the first blow', () => {
  const b = bench();
  toReady(b);
  const before = places(b.game);
  b.held.add('KeyD'); // walking keys neither skip the beat nor move anyone
  step(b, 40);
  expect(b.game.world.time).toBe(0);
  expect(places(b.game)).toEqual(before);
  step(b, 40);
  expect(b.game.world.time).toBeGreaterThan(0);
  expect(places(b.game)).not.toEqual(before);
});

it('starts at once on a blow button, without swinging', () => {
  const b = bench();
  toReady(b);
  step(b, 20);
  b.press('KeyJ');
  expect(b.game.world.time).toBeGreaterThan(0);
  expect(b.game.world.fighters[0].state).toBe('free');
});

it('names the move still locked and what it takes, not the one carried', () => {
  const b = bench();
  step(b, 2);
  b.press('Enter'); // gauntlet
  const texts = () => {
    jest.mocked(b.ctx.fillText).mockClear();
    step(b, 1);
    return jest.mocked(b.ctx.fillText).mock.calls.map(c => c[0]);
  };
  let drawn = texts();
  expect(drawn).toEqual(
    expect.arrayContaining([
      'Cleave',
      'Sun Thrust',
      '300 XP to Mastery 2',
      'Noon Flash',
      '1500 XP to Mastery 4',
    ])
  );
  b.game.progress.xp.vela = 300;
  drawn = texts();
  expect(drawn).toContain('or Sun Thrust');
  expect(drawn).toContain('1200 XP to Mastery 4');
  expect(drawn).not.toContain('300 XP to Mastery 2');
});

it('plays a whole gauntlet to its ending card and a believable result', () => {
  const b = bench();
  intoGauntlet(b);
  playTo(b, () => b.game.screen === 'ending');
  expect(b.game.run!.victory).toBe(true);
  step(b, 120);
  b.press('Enter');
  expect(b.game.screen).toBe('results');
  expect(b.game.summary!.headline).toBe('Gauntlet cleared');
  const saved = progressSave.load();
  expect(saved.best.gauntletClears).toBe(1);
  expect(saved.totals.champions).toBe(3);
  expect(saved.taught).toBe(true);
  expect(saved.checkpoint).toBeNull();

  step(b, 70);
  b.press('Enter');
  expect(b.game.isGameOver()).toBe(true);
  const result = report(b, 10 * 60_000);
  expect(result.arenaGauntletClears).toBe(1);
  expect(result.arenaChampions).toBe(3);
  expect(result.arenaBiggestMelee).toBe(7);
  for (const a of definition.achievements!) {
    expect(definition.scoring!.metrics).toHaveProperty(a.requirement.type);
  }
});

it('sets a gauntlet down between bouts and picks it up in a new cabinet', () => {
  const first = bench();
  intoGauntlet(first);
  playTo(first, () => first.game.screen === 'draft');
  step(first, 60);
  first.press('Enter');
  const before = first.game.run!;
  expect(progressSave.load().checkpoint).toMatchObject({
    round: 1,
    drafting: false,
  });
  first.game.destroy();

  const b = bench();
  step(b, 2);
  expect(b.game.focus).toBe('continue');
  b.press('Enter');
  expect(b.game.screen).toBe('intro');
  const run = b.game.run!;
  expect(run).toMatchObject({
    round: 1,
    boons: before.boons,
    kos: before.kos,
  });
  // Only what is played now is paid for again.
  expect(b.game.getScore().score).toBe(0);

  playTo(b, () => b.game.screen === 'ending');
  expect(b.game.getScore().score).toBeLessThan(b.game.run!.score);
  report(b, 9 * 60_000);
});

it('passes a trial played through the keys and remembers it', () => {
  const b = bench();
  step(b, 2);
  b.game.startTrial('oryx-sweet');
  step(b, 40);
  b.press('Enter');
  const bot = new Bot('sharp', 3, { goal: 'sweet' });
  for (let i = 0; i < 60 * 90 && b.game.screen === 'fight'; i++) {
    b.held.clear();
    for (const key of keysFor(bot.act(b.game.world))) b.held.add(key);
    b.game.update(1 / 60);
  }
  b.held.clear();
  until(b, () => b.game.screen === 'results');
  expect(b.game.run!.victory).toBe(true);
  expect(progressSave.load().trials).toEqual(['oryx-sweet']);
  expect(report(b, 30_000).arenaTrials).toBe(1);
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

it('says who felled you, and goes easier on Squire afterwards', () => {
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
  expect(progressSave.load().mercy).toBe(1);
});

describe('the save', () => {
  it('survives a round trip and repairs damage', () => {
    const p = parseProgress(null);
    p.xp.oryx = 640;
    p.colours.oryx = 2;
    p.moves.oryx = { heavy: true, special: false };
    p.difficulty = 'champion';
    p.wonWith = ['oryx'];
    p.trials = ['vela-parry'];
    expect(progressSave.store(p)).toBe(true);
    expect(progressSave.load()).toEqual({
      ...p,
      moves: expect.objectContaining(p.moves),
    });

    localStorage.setItem(gameSaveKey('battle-arena', 'guest'), '{not json');
    expect(progressSave.load()).toEqual(parseProgress(null));

    const mended = parseProgress({
      difficulty: 'impossible',
      xp: { vela: -5, brugg: 'lots', sable: 200 },
      wonWith: ['nobody', 'sable'],
      trials: ['made-up'],
      mercy: 40,
      checkpoint: { mode: 'gauntlet' },
      totals: [1, 2],
      best: { survivalKos: Infinity },
    });
    expect(mended.difficulty).toBe('squire');
    expect(mended.xp).toMatchObject({ vela: 0, brugg: 0, sable: 200 });
    expect(mended.wonWith).toEqual(['sable']);
    expect(mended.trials).toEqual([]);
    expect(mended.mercy).toBe(3);
    expect(mended.checkpoint).toBeNull();
    expect(mended.totals.boutsWon).toBe(0);
    expect(mended.best.survivalKos).toBe(0);
  });
});
