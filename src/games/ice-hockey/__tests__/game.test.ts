/**
 * The whole game through its own menus and keys, as the shell runs it.
 */
import { makeCanvas, makeCtx } from '@/games/shared/gameTestHarness';
import { definition } from '../definition';
import { profileStore } from '../season/save';
import { Bot, SKILLS } from '../testing/bot';
import { Driver } from '../testing/driver';

const fresh = (seed = 7) => {
  const canvas = makeCanvas();
  makeCtx(canvas);
  return new Driver(canvas, seed);
};

const startSeason = (d: Driver) => {
  d.click('season');
  d.click('club-comets');
  d.click('diff-rookie');
  d.click('start');
};

beforeEach(() => localStorage.clear());

it('plays a season to the cup through menus, matches, results and play again', () => {
  const d = fresh();
  startSeason(d);
  expect(d.screenName).toBe('HubScreen');

  const bot = new Bot(SKILLS.expert, 3);
  let matches = 0;
  const limits = definition.scoring!;
  const reported = new Set<string>();
  while (profileStore.load().season?.stage !== 'done' && matches < 12) {
    d.click('play');
    d.playOut(bot);
    expect(d.screenName).toBe('ResultScreen');
    d.frames(60);
    d.click('continue');
    expect(d.game.isGameOver()).toBe(true);
    matches++;

    const result = d.game.getScore() as unknown as Record<string, number>;
    const seconds = result.timePlayedMs / 1000;
    expect(result.score).toBeGreaterThan(0);
    expect(result.score).toBeLessThanOrEqual(limits.maxScore);
    expect(result.score).toBeLessThanOrEqual(
      limits.scoreGrace! + limits.maxScorePerSecond * seconds
    );
    for (const [key, max] of Object.entries(limits.metrics!)) {
      expect(result[key]).toBeLessThanOrEqual(max);
      if (result[key] > 0) reported.add(key);
    }
    d.game.restart();
    expect(d.game.getScore().score).toBe(0);
  }

  const profile = profileStore.load();
  expect(profile.season?.stage).toBe('done');
  expect(profile.season?.champion).toBe('comets');
  expect(profile.career.seasons).toBe(1);
  expect(profile.career.titles).toBe(1);
  // Seven league rounds, a semi-final and at least two finals.
  expect(matches).toBeGreaterThanOrEqual(10);
  expect([...reported]).toEqual(
    expect.arrayContaining(['ih_wins', 'ih_playoffs', 'ih_championships'])
  );
});

it('keeps a match left part-way and pays it only once', () => {
  const d = fresh();
  startSeason(d);
  d.click('play');
  const bot = new Bot(SKILLS.expert, 5);
  for (let i = 0; i < 60 * 70; i++) {
    const m = d.match!;
    if (m.score[0] >= 2 && m.phase === 'play') break;
    d.keys.clear();
    const c = bot.play(m, 1 / 60);
    if (c.mx > 0) d.keys.add('ArrowRight');
    if (c.mx < 0) d.keys.add('ArrowLeft');
    if (c.my > 0) d.keys.add('ArrowDown');
    if (c.my < 0) d.keys.add('ArrowUp');
    if (c.shootHeld) d.keys.add('Space');
    d.frames(1);
  }
  d.keys.clear();
  const before = [...d.match!.score];
  const goals = d.match!.goals.length;
  d.game.finishRun();
  const banked = d.game.getScore().score;

  const saved = profileStore.load().season!.suspended!;
  expect(saved.score).toEqual(before);
  expect(saved.goals).toHaveLength(goals);

  d.game.restart();
  expect(d.screenName).toBe('HubScreen');
  d.click('play');
  expect(d.match!.score).toEqual(before);
  d.frames(200);
  // Nothing is paid again for goals already banked.
  expect(d.game.getScore().score).toBe(0);
  if (before[0] > 0) expect(banked).toBeGreaterThan(0);
});

it('pays a friendly less each time the same pairing is replayed', () => {
  const d = fresh();
  const pays = () => {
    d.click('exhibition');
    d.click('club-herons');
    d.click('club-comets');
    d.click('start');
    const before = profileStore.load().paid['ex:rookie:comets'];
    d.game.finishRun();
    d.game.restart();
    return before;
  };
  expect(pays()).toBe(1);
  expect(pays()).toBe(2);
});

it('runs a shoot-out to a winner and reports it', () => {
  const d = fresh();
  d.click('shootout');
  d.click('club-anvils');
  d.click('club-comets');
  d.click('start');
  expect(d.screenName).toBe('ShootoutScreen');
  // Stand and shoot: hold, then let go.
  for (let i = 0; i < 60 * 400; i++) {
    const phase = i % 90;
    d.keys.clear();
    if (phase < 30) d.keys.add('ArrowRight');
    if (phase > 30 && phase < 55) d.keys.add('Space');
    d.frames(1);
    const s = d.screen as unknown as { winner: number | null };
    if (s.winner !== null) break;
  }
  d.keys.clear();
  d.frames(200);
  d.click('continue');
  expect(d.game.isGameOver()).toBe(true);
});

it('ignores a key already held when a screen opens', () => {
  const canvas = makeCanvas();
  makeCtx(canvas);
  const d = new Driver(canvas);
  d.game.restart();
  d.keys.add('Space');
  d.frames(30);
  expect(d.screenName).toBe('TitleScreen');
});

it('acts once on a click that is held across a screen change', () => {
  const d = fresh();
  startSeason(d);
  d.click('tactics');
  // Back sits in the same place on both screens.
  d.click('back', 6);
  expect(d.screenName).toBe('HubScreen');
});

it('draws every screen without throwing', () => {
  const canvas = makeCanvas();
  const ctx = makeCtx(canvas);
  const d = new Driver(canvas);
  const draw = () => {
    d.frames(5);
    d.game.render(ctx);
  };
  draw();
  d.click('settings');
  draw();
  d.click('back');
  startSeason(d);
  draw();
  d.click('tactics');
  draw();
  d.click('back');
  d.click('training');
  draw();
  d.click('back');
  d.click('play');
  draw();
  d.game.pause();
  d.game.resume();
  draw();
  d.game.finishRun();
  d.game.render(ctx);
  d.game.destroy();
});
