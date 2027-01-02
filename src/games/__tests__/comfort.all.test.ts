/**
 * The pause card's comfort settings, checked in every game that has been
 * fixed for them. Each game is driven to a moment with something to react to
 * (a hit, a flash, decoration in motion), the frame's draw calls are recorded,
 * and every setting has to change them. A setting a game ignores fails here.
 * Sound cannot show in a frame: it is one mute on the shared player, so a game
 * only has to have no other way of making noise.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { readdirSync, readFileSync } from 'fs';
import path from 'path';
import {
  resetPlayerSettingsCache,
  updatePlayerSettings,
  type PlayerSettings,
} from '@/lib/playerSettings';
import {
  contrastRatio,
  liftedInk,
  MARK_COLORS,
  parseColor,
} from '../shared/fx/comfort';
import { gameLoader } from '../registry';
import { makeStubServices } from '../shared/gameTestHarness';

// The rim behind every word is one shared change, tested at the foot of the
// file. It is off here so that each game has to answer High contrast itself.
jest.mock('@/games/shared/fx/comfort', () => ({
  ...jest.requireActual('@/games/shared/fx/comfort'),
  contrastText: () => () => {},
}));

// ------------------------------------------------------------ recording -----

/** Draw calls of the frame being recorded; null while nothing is. */
let tape: string[] | null = null;

const show = (v: unknown): string => {
  if (typeof v === 'number') return v.toFixed(2);
  if (typeof v === 'string') return v;
  if (Array.isArray(v)) return `[${v.map(show).join()}]`;
  if (v instanceof HTMLCanvasElement) return `canvas ${v.width}x${v.height}`;
  return typeof v;
};

/**
 * A 2d context that draws nothing and, while a frame is recorded, keeps a log.
 * Every canvas shares the log: some games compose the picture off screen.
 */
function fakeContext(canvas: HTMLCanvasElement) {
  const note = (line: string) => {
    tape?.push(line);
  };
  let state: Record<string, unknown> = {
    fillStyle: '#000000',
    strokeStyle: '#000000',
    globalAlpha: 1,
    lineWidth: 1,
    font: '10px sans-serif',
  };
  const saved: Array<Record<string, unknown>> = [];
  const gradient = () => ({
    addColorStop: (at: number, color: string) =>
      note(`stop ${show(at)} ${color}`),
  });
  const own: Record<string, unknown> = {
    canvas,
    save: () => {
      saved.push({ ...state });
      note('save');
    },
    restore: () => {
      state = saved.pop() ?? state;
      note('restore');
    },
    measureText: (text: string) => ({ width: String(text).length * 8 }),
    createLinearGradient: gradient,
    createRadialGradient: gradient,
    createConicGradient: gradient,
    createPattern: () => null,
    getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    createImageData: () => ({ data: new Uint8ClampedArray(4) }),
    getLineDash: () => [],
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    isPointInPath: () => false,
  };
  return new Proxy(own, {
    get(target, name: string) {
      if (name in target) return target[name];
      if (name in state) return state[name];
      return (...args: unknown[]) =>
        note(`${name} ${args.map(show).join(' ')}`);
    },
    set(target, name: string, value) {
      if (typeof value === 'function') target[name] = value;
      else {
        state[name] = value;
        note(`${name}=${show(value)}`);
      }
      return true;
    },
  }) as unknown as CanvasRenderingContext2D;
}

const contexts = new WeakMap<HTMLCanvasElement, CanvasRenderingContext2D>();

beforeAll(() => {
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement) {
    let ctx = contexts.get(this);
    if (!ctx) {
      ctx = fakeContext(this);
      contexts.set(this, ctx);
    }
    return ctx;
  } as unknown as HTMLCanvasElement['getContext'];
});

// -------------------------------------------------------------- driving -----

/** The same controls the browser capture harness gives a scripted scene. */
function rig(game: any, ctx: CanvasRenderingContext2D, clock: { ms: number }) {
  const held = new Set<string>();
  let mouse = { x: 0, y: 0 };
  const services = makeStubServices();
  const down = (...codes: string[]) => codes.some(code => held.has(code));
  Object.assign(services.input, {
    isKeyPressed: (code: string) => held.has(code),
    getMousePosition: () => ({ ...mouse }),
    isActionPressed: () => down('Space', 'Enter'),
    isLeftPressed: () => down('ArrowLeft', 'KeyA'),
    isRightPressed: () => down('ArrowRight', 'KeyD'),
    isUpPressed: () => down('ArrowUp', 'KeyW'),
    isDownPressed: () => down('ArrowDown', 'KeyS'),
  });
  const step = (frames: number) => {
    for (let i = 0; i < frames; i++) {
      clock.ms += 1000 / 60;
      game.update(1 / 60);
      game.render(ctx);
    }
  };
  return {
    services,
    game,
    step,
    hold: (code: string) => void held.add(code),
    release: (code: string) => void held.delete(code),
    press(code: string) {
      held.add(code);
      step(1);
      held.delete(code);
      step(2);
    },
    mouseMove(x: number, y: number) {
      mouse = { x, y };
      step(1);
    },
  };
}

type Rig = ReturnType<typeof rig>;

/** Each drives its game to a hit or a celebration with scenery still moving. */
const SCENES: Record<string, (gc: Rig) => void> = {
  runner(gc) {
    const g = gc.game;
    gc.step(10);
    g.startRun();
    gc.step(90);
    g.spawnObstacle(-260, 'cactus');
    g.spawnPowerUp();
    g.spawnCoinArc(-200, 5);
    gc.step(40);
    g.takeDamage(false);
    gc.step(12);
  },
  asteroids(gc) {
    gc.step(40);
    gc.hold('ArrowUp');
    gc.step(50);
    const world = gc.game.world;
    world.drop(300, 420, 'spread');
    world.mines.push({
      id: world.nextId(),
      x: 520,
      y: 380,
      vx: 0,
      vy: 0,
      fuse: -1,
      t: 1,
    });
    world.ship.invulnerable = 0;
    world.ship.shield = 0;
    world.hit('a rock', true);
  },
  space(gc) {
    gc.step(240);
    const { effects, world } = gc.game;
    const at = { x: world.player.x, y: world.player.y };
    effects.handle({ type: 'hurt', ...at });
    effects.handle({ type: 'bomb', ...at });
    gc.step(8);
  },
  'frog-hop'(gc) {
    gc.step(200);
    const { fx } = gc.game;
    fx.flashScreen('#fff6c8', 0.3);
    fx.shake.add(0.7);
    fx.confetti();
    gc.step(4);
  },
  'speed-racer'(gc) {
    gc.hold('ArrowUp');
    gc.step(420);
    const { fx, scene, race } = gc.game;
    fx.wound();
    fx.flashScreen('#fff6c8', 0.4);
    fx.shake.add(0.8);
    const at = scene.locate(race.player.z + 6, 0.3);
    fx.explode(at.x, at.y, 1.2);
    gc.step(6);
  },
  'platform-adventure'(gc) {
    const g = gc.game;
    for (let i = 0; i < 40 && g.screen !== 'playing'; i++) {
      gc.press('Space');
      gc.step(20);
      if (g.screen === 'title') {
        gc.press('Enter');
        gc.step(20);
      }
    }
    expect(g.screen).toBe('playing');
    gc.step(60);
    g.effects.flashScreen('#f87171', 0.4, 0.5);
    g.camera.shake(14, 0.6);
    gc.step(4);
  },
  'mini-golf'(gc) {
    const g = gc.game;
    gc.step(10);
    gc.press('Enter');
    gc.step(30);
    gc.press('Enter');
    gc.step(30);
    g.flash = 1;
    g.shake.add(0.8);
    g.burst(g.ball.x, g.ball.y - 40, 40, 0, ['#e2493b', '#2f7de1'], 200);
    g.bumperFlash.fill(1);
    gc.step(4);
  },
  bowling(gc) {
    const g = gc.game;
    gc.step(20);
    for (let i = 0; i < 8 && g.screen !== 'play'; i++) {
      gc.press('Enter');
      gc.step(20);
    }
    // Aiming, so the scorecard marks the frame in play.
    expect([g.screen, g.phase]).toEqual(['play', 'setup']);
    g.confetti(80);
    g.shake.add(0.6);
    g.mood = 1;
    gc.step(14);
  },
  'ice-hockey'(gc) {
    const g = gc.game;
    gc.step(10);
    for (let i = 0; i < 8 && !g.screen.scene; i++) {
      gc.press('Enter');
      gc.step(30);
    }
    gc.step(200);
    const { scene } = g.screen;
    scene.effects.goalLamp(1);
    scene.effects.confetti(600, 212, ['#ff0000', '#ffffff']);
    scene.effects.spray(370, 212, 1, 0, 30);
    scene.roar = 3;
    gc.step(3);
  },
  'target-shooter'(gc) {
    const g = gc.game;
    gc.step(10);
    for (let i = 0; i < 10 && g.screen.name !== 'play'; i++) {
      gc.press('Enter');
      gc.step(30);
    }
    expect(g.screen.name).toBe('play');
    gc.step(200);
    g.screen.flash = 1;
    g.screen.hurt = 1;
    g.screen.shake.add(0.8);
    g.effects.smoke(400, 300, 10, 14);
    g.effects.burst('chip', 300, 300, 20, '#ffd35c', 260, 7);
    gc.step(2);
  },
  'block-defense'(gc) {
    const g = gc.game;
    gc.step(10);
    g.startSheet(false);
    g.startSheet(false);
    gc.step(10);
    g.battle.march();
    gc.step(360);
    g.keepHurt = 0.6;
    g.fx.shake.add(0.9);
    g.fx.burst(240, 300, '#ffd86a', 30, 180);
    g.fx.ringAt(240, 300, 60, '#ffd86a', 0.6, 5);
    gc.step(4);
  },
  'side-scroll-action'(gc) {
    const g = gc.game;
    gc.step(10);
    g.act('mode:campaign');
    g.act('stage:yard');
    g.act('go');
    gc.step(30);
    gc.hold('KeyD');
    gc.hold('KeyJ');
    gc.step(150);
    const { player } = g.world;
    g.fx.handle({ type: 'hurt', x: player.x, y: player.y - 20, value: 1 });
    g.fx.handle({ type: 'kill', x: player.x + 90, y: player.y - 20 });
    player.invuln = 1;
    gc.step(14);
  },
  'battle-arena'(gc) {
    const g = gc.game;
    gc.step(10);
    g.startRun();
    gc.step(30);
    gc.press('Enter');
    gc.step(40);
    gc.press('Enter');
    gc.step(60);
    const { world } = g;
    const me = world.fighters.find((f: any) => f.isPlayer);
    const foe = world.fighters.find((f: any) => !f.isPlayer);
    const at = { x: me.x, y: me.y };
    g.scene.react(
      {
        t: 'hit',
        by: foe.id,
        to: me.id,
        heavy: true,
        angle: 0,
        dmg: 14,
        ...at,
      },
      world
    );
    g.scene.react({ t: 'parry', player: true, ...at }, world);
    me.flash = 0.3;
    gc.step(3);
  },
  'sim-farm'(gc) {
    const g = gc.game;
    gc.step(10);
    g.session.start('relaxed');
    g.session.finishLessons();
    gc.step(10);
    g.session.farm.tiles.slice(0, 5).forEach((tile: any, i: number) =>
      Object.assign(tile, {
        tilled: true,
        crop: 'radish',
        age: i % 2 ? 30 : 2,
        water: 0,
        pest: i === 2,
      })
    );
    g.session.farm.sky[0].w = 'storm';
    gc.step(30);
    gc.mouseMove(300, 300);
    g.fx.flash = 0.2;
    g.fx.shake.add(0.8);
    g.fx.burst(400, 300, '#8fbf4a', 30, 3, 200);
    g.fx.pay(300, 300, 120);
    gc.step(8);
  },
  puzzle(gc) {
    const g = gc.game;
    gc.step(10);
    g.choose('climb');
    gc.step(120);
    const board = g.round.board;
    const rows = [board.length - 1, board.length - 2];
    for (const row of rows) board[row].fill('T');
    g.fx.lock([[2, board.length - 9]]);
    g.celebrate({
      type: 'clear',
      rows,
      contents: rows.map(row => [...board[row]]),
      twist: false,
      perfect: true,
      award: { points: 800, combo: 2, afterglow: 0 },
    });
    g.fx.shake.add(0.8);
    gc.step(5);
  },
  tapdodge(gc) {
    const g = gc.game;
    gc.step(10);
    g.startPlay(true);
    gc.step(90);
    g.player.invuln = 0;
    g.takeHit();
    gc.step(12);
  },
  'color-drop'(gc) {
    const g = gc.game;
    gc.step(10);
    gc.press('Enter');
    gc.step(120);
    g.fx.blast({ r: 3, c: 3 }, 0, true);
    g.fx.beam({ r: 2, c: 2 }, false, 1);
    g.fx.splat(300, 300, 2);
    g.fx.shake.add(0.8);
    gc.step(3);
  },
  bubble(gc) {
    const g = gc.game;
    gc.step(60);
    g.special('bomb', 400, 200);
    g.flash = 1;
    gc.step(3);
  },
  'tower-builder'(gc) {
    const g = gc.game;
    gc.step(30);
    for (let i = 0; i < 3; i++) {
      gc.press('Space');
      gc.step(80);
    }
    g.flash = 1;
    g.shake.add(0.8);
    g.fx.confetti(400, 120, 120, 30);
    gc.step(3);
  },
  memory(gc) {
    const g = gc.game;
    gc.step(30);
    gc.press('ArrowRight'); // the timed game, for its low clock
    gc.press('Space');
    gc.step(240);
    g.timeLeft = 8;
    const [first] = g.cards;
    const twin = g.cards.find(
      (c: any) => c !== first && c.value === first.value
    );
    g.pick(first);
    g.pick(twin);
    gc.step(60);
    // Then two that differ, caught while they shake.
    const [a, b] = g.cards.filter(
      (c: any, i: number, all: any[]) =>
        !c.matched && all.findIndex(o => o.value === c.value) === i
    );
    g.pick(a);
    g.pick(b);
    gc.step(20);
  },
  snake(gc) {
    const g = gc.game;
    gc.step(10);
    gc.press('ArrowUp');
    gc.step(30);
    g.boardFlash = 1;
    g.invulnerableFor = 1;
    g.screenShake.shake(6, 1);
    gc.step(3);
  },
  minesweeper(gc) {
    const g = gc.game;
    gc.step(30);
    g.primaryAt(4, 4);
    gc.step(30);
    const mines: Array<[number, number]> = [];
    g.board.cells.forEach((row: any[], r: number) =>
      row.forEach((cell, c) => cell.mine && mines.push([r, c]))
    );
    g.secondaryAt(...mines[0]);
    g.primaryAt(...mines[1]);
    gc.step(22); // shaking, with the first of the wave going off
  },
  breakout(gc) {
    const g = gc.game;
    gc.step(10);
    gc.press('Space');
    gc.step(60);
    g.hurt = 1;
    g.flash = 1;
    g.quake(8, 1);
    gc.step(3);
  },
  'puzzle-quest'(gc) {
    const g = gc.game;
    gc.step(40); // past the held-key guard on the first page
    g.actions.newCampaign();
    g.actions.begin();
    gc.step(40);
    g.actions.enter(g.data.run.map[0].id);
    gc.step(60);
    const gem = { ...g.battle.board.gemAt(9), special: 'row' };
    g.battle.board.transform([{ index: 9, gem }]); // new glass lights up
    g.shake.add(0.8);
    gc.step(3);
  },
  'puzzle-rpg'(gc) {
    const g = gc.game;
    const run = (id?: string) => {
      const all = g.screen.buttons();
      (all.find((b: any) => b.id === id) ?? all[0]).run();
      gc.step(20);
    };
    gc.step(10);
    run('go'); // a new journey: the prologue
    run('skip'); // the region's opening words
    run('skip'); // the map
    run(); // the first fight
    const { fx, state } = g.screen;
    fx.struck.set(state.foes[0].uid, 0.3);
    fx.shake.add(0.8);
    gc.step(3);
  },
  'rhythm-challenge'(gc) {
    const g = gc.game;
    gc.step(10);
    const spec = { kind: 'song', songId: 'paper-lantern', difficulty: 'easy' };
    g.go({ name: 'play', spec });
    gc.step(60);
    const play = g.screen;
    play.run.tally.crowd = 10; // the low-crowd warning
    play.kick = 1; // the pulse across the page
    play.highway.hit(play.layout(), play.song.palette, 0, 'miss', 0);
    gc.step(3);
    // The page holds still while a song plays: only the results stamp shakes
    // it. Each frame from here draws the song, then the results over it.
    const { spec: played, run } = play;
    g.go({
      name: 'results',
      outcome: {
        spec: played,
        tally: run.tally,
        failed: false,
        progress: 1,
        blocks: 0,
      },
      reward: null,
    });
    const results = g.screen;
    const drawResults = results.render.bind(results);
    results.render = (ctx: CanvasRenderingContext2D) => {
      play.render(ctx);
      drawResults(ctx);
    };
    gc.step(28); // just after the stamp lands
  },
  'dungeon-crawl'(gc) {
    const g = gc.game;
    gc.step(10);
    g.state = 'playing'; // straight down to the first floor
    g.loadFloor();
    // Monster ids count up across runs and decide which way each one faces.
    g.enemies.forEach((e: any, i: number) => (e.id = i));
    gc.step(30);
    const { player } = g;
    player.hitFlash = 0.4; // just struck
    player.invuln = 1;
    const enemy = g.enemies.find((e: any) => !e.dormant) ?? g.enemies[0];
    Object.assign(enemy, { x: player.x + 60, y: player.y, windup: 0.5, flash: 1 });
    g.shake.add(0.8);
    gc.step(1);
  },
};

const mulberry32 = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const DEFAULTS: PlayerSettings = {
  reducedMotion: false,
  screenShake: 1,
  flashes: true,
  highContrast: false,
};

/** The last frame of a game's scene, played from the start under `settings`. */
async function frame(
  id: string,
  settings: Partial<PlayerSettings>
): Promise<string[]> {
  localStorage.clear();
  resetPlayerSettingsCache();
  updatePlayerSettings({ ...DEFAULTS, ...settings });
  const clock = { ms: 1_000 };
  const spies = [
    jest.spyOn(Math, 'random').mockImplementation(mulberry32(1337)),
    jest.spyOn(Date, 'now').mockImplementation(() => 1.7e12 + clock.ms),
    jest.spyOn(performance, 'now').mockImplementation(() => clock.ms),
  ];
  const canvas = document.createElement('canvas');
  canvas.width = 800;
  canvas.height = 600;
  const ctx = canvas.getContext('2d')!;
  const game: any = await gameLoader.loadGame(id);
  try {
    const gc = rig(game, ctx, clock);
    game.init(canvas, gc.services);
    game.start?.();
    SCENES[id](gc);
    // One more step under the tape: some games repaint only when they move.
    tape = [];
    gc.step(1);
    return tape;
  } finally {
    tape = null;
    game.destroy?.();
    spies.forEach(spy => spy.mockRestore());
  }
}

/** Ways to make a noise that the shared player's mute would not reach. */
const OWN_AUDIO =
  /new (window\.)?(Audio|AudioContext)\b|webkitAudioContext|createElement\(['"]audio|<audio/;

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory())
      return entry.name === '__tests__' ? [] : sources(full);
    return /\.tsx?$/.test(entry.name) ? [full] : [];
  });

// --------------------------------------------------------------- checks -----

describe.each(Object.keys(SCENES))('%s', id => {
  let plain: string;
  const drawn = async (settings: Partial<PlayerSettings>) =>
    (await frame(id, settings)).join('\n');

  beforeAll(async () => {
    // A game may paint a picture once and keep it, so the first frame is longer.
    await drawn({});
    plain = await drawn({});
  }, 60_000);

  it('draws the same frame twice, so a difference is the setting', async () => {
    expect((await drawn({})) === plain).toBe(true);
  });

  it('has no sound of its own that Sound off would miss', () => {
    // Block Puzzle's id is older than its folder's name.
    const files = sources(
      path.join(__dirname, '..', id === 'puzzle' ? 'block' : id)
    );
    expect(files.length).toBeGreaterThan(0);
    expect(
      files.filter(file => OWN_AUDIO.test(readFileSync(file, 'utf8')))
    ).toEqual([]);
  });

  it('answers Screen shake off', async () => {
    expect((await drawn({ screenShake: 0 })) === plain).toBe(false);
  });

  it('answers Reduce motion beyond the shake', async () => {
    const shakeless = await drawn({ screenShake: 0 });
    const still = await drawn({ screenShake: 0, reducedMotion: true });
    expect(still === shakeless).toBe(false);
  });

  it('answers Bright flashes off', async () => {
    expect((await drawn({ flashes: false })) === plain).toBe(false);
  });

  it('answers High contrast with more than the text rim', async () => {
    expect((await drawn({ highContrast: true })) === plain).toBe(false);
  });
});

describe('the rim High contrast puts behind text', () => {
  const black = parseColor('#000000')!;

  it.each(['#ffffff', '#fff4d8', '#b9b3c2', '#8c86a0', '#6f6a80', '#7a7a7a'])(
    'brings %s to 4.5:1 or better',
    ink => {
      const lifted = parseColor(liftedInk(parseColor(ink)!))!;
      expect(contrastRatio(lifted, black)).toBeGreaterThanOrEqual(4.5);
    }
  );

  it('is drawn under light words, and only when asked for', () => {
    const real = jest.requireActual<typeof import('../shared/fx/comfort')>(
      '../shared/fx/comfort'
    );
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    const write = (highContrast: boolean) => {
      resetPlayerSettingsCache();
      updatePlayerSettings({ highContrast });
      tape = [];
      const restore = real.contrastText(ctx);
      ctx.fillStyle = '#ffffff';
      ctx.fillText('SCORE', 0, 0);
      restore();
      const lines = tape;
      tape = null;
      return lines.filter(line => line.startsWith('strokeText'));
    };
    expect(write(false)).toHaveLength(0);
    expect(write(true)).toHaveLength(1);
  });

  it('keeps the three outline colours clear of its keyline', () => {
    for (const color of Object.values(MARK_COLORS)) {
      expect(contrastRatio(parseColor(color)!, black)).toBeGreaterThan(7);
    }
  });
});
