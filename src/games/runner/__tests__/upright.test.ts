// An upright phone gets more sky and more earth, and nothing else: the same
// road at the same size, the same run from the same inputs, and a run that
// carries on when the phone turns.

import { initGame, type Harness } from '@/games/shared/gameTestHarness';
import { definition } from '../definition';
import { RunnerGame } from '../RunnerGame';
import { Coin } from '../entities/Coin';
import { Obstacle } from '../entities/Obstacle';
import { Player } from '../entities/Player';
import { GameCamera } from '../systems/GameCamera';
import { HudRenderer, type HudState } from '../systems/HudRenderer';
import { TALL_BUTTON, TALL_TYPE, cardTop } from '../systems/HudTall';
import { ScorePopups } from '../systems/ScorePopups';
import { GROUND_Y, MAX_SCENE, viewFor, WIDE } from '../systems/view';
import { weight } from '../systems/weight';
import { resetPlayerSettingsCache, updatePlayerSettings } from '@/lib/playerSettings';
import { quietCanvas } from '../testing/quietCanvas';

/** Every canvas height the shell hands an upright game, with or without a pad. */
const TALL = Array.from({ length: 86 }, (_, i) => 800 + i * 10);

describe('the tall view', () => {
  it('is asked for', () => {
    expect(definition.upright).toBe(true);
  });

  it('leaves the 4:3 picture as it was', () => {
    expect(viewFor(600)).toBe(WIDE);
    expect(WIDE).toMatchObject({ tall: false, lift: 0, ground: GROUND_Y, scene: 1 });
  });

  it('puts the road near the foot of the canvas, with earth under it', () => {
    let last = 0;
    for (const height of TALL) {
      const view = viewFor(height);
      expect(view.tall).toBe(true);
      expect(view.ground + view.deck).toBe(height);
      expect(view.lift).toBe(view.ground - GROUND_Y);
      expect(view.deck).toBeGreaterThanOrEqual(130);
      expect(view.deck).toBeLessThanOrEqual(200);
      expect(view.scene).toBeGreaterThanOrEqual(1);
      expect(view.scene).toBeLessThanOrEqual(MAX_SCENE);
      // A taller phone never shows less sky.
      expect(view.ground).toBeGreaterThan(last);
      last = view.ground;
    }
  });

  it('shows the same stretch of road as a desktop, at every speed', () => {
    const still = { x: 0, y: 0 };
    for (const gameSpeed of [1, 1.8, 2.6, 3.1]) {
      const wide = new GameCamera(800);
      const tall = new GameCamera(800);
      tall.view = viewFor(1240);
      for (let i = 0; i < 240; i++) {
        wide.update(1 / 60, { gameSpeed, playerHeight: 0, punch: 0 }, still);
        tall.update(1 / 60, { gameSpeed, playerHeight: 0, punch: 0 }, still);
      }
      expect(tall.visibleRoad()).toEqual(wide.visibleRoad());
      // Never less than the 800 units the world is wide.
      const [left, right] = tall.visibleRoad();
      expect(right - left).toBeGreaterThanOrEqual(800);
    }
  });
});

interface RunnerInternals {
  gameState: string;
  groundY: number;
  score: number;
  pickups: number;
  lives: number;
  distance: number;
  gameSpeed: number;
  obstacles: Obstacle[];
  coins: Coin[];
  player: Player;
}

/**
 * A run on a canvas this tall, from a fixed seed and a fixed rhythm of jumps
 * and slides. `turnAt` turns the phone on that frame.
 */
function run(height: number, frames: number, turnAt?: { frame: number; height: number }) {
  let seed = 20270101;
  const random = jest.spyOn(Math, 'random').mockImplementation(() => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  });
  const h: Harness = initGame(new RunnerGame());
  quietCanvas(h);
  h.game.resize?.(800, height);
  const keys = { jump: false, slide: false };
  const input = h.services.input as unknown as Record<string, jest.Mock>;
  input.isActionPressed.mockImplementation(() => keys.jump);
  input.isDownPressed.mockImplementation(() => keys.slide);
  const g = h.game as unknown as RunnerInternals;
  g.gameState = 'playing';

  for (let i = 0; i < frames; i++) {
    if (turnAt && i === turnAt.frame) h.game.resize?.(800, turnAt.height);
    keys.jump = i % 52 < 9;
    keys.slide = i % 130 > 110;
    h.game.update(1 / 60);
  }
  random.mockRestore();

  return {
    h,
    g,
    facts: {
      state: g.gameState,
      groundY: g.groundY,
      score: g.score,
      pickups: g.pickups,
      lives: g.lives,
      distance: g.distance,
      speed: g.gameSpeed,
      player: [g.player.position.x, g.player.position.y],
      obstacles: g.obstacles.map(o => [o.type, o.position.x, o.position.y, o.size.x, o.size.y]),
      coins: g.coins.map(c => [c.position.x, c.position.y]),
    },
  };
}

describe('the rules on an upright phone', () => {
  const FRAMES = 1500;
  const desktop = run(600, FRAMES).facts;

  it('play the same run from the same inputs', () => {
    expect(desktop.distance).toBeGreaterThan(100);
    expect(desktop.groundY).toBe(GROUND_Y);
    for (const height of [840, 1240, 1650]) {
      expect(run(height, FRAMES).facts).toEqual(desktop);
    }
  });

  it('keep the run when the phone turns', () => {
    expect(run(1240, FRAMES, { frame: 400, height: 600 }).facts).toEqual(desktop);
    expect(run(600, FRAMES, { frame: 700, height: 1310 }).facts).toEqual(desktop);
  });

  it('draw every screen at every height without a fault', () => {
    for (const height of [600, 840, 1240, 1650]) {
      const { h, g } = run(height, 120);
      for (const state of ['menu', 'playing', 'tutorial', 'boss-victory', 'stats-recap']) {
        g.gameState = state;
        expect(() => h.game.render(h.ctx)).not.toThrow();
      }
    }
  });
});

/** The sizes of everything a drawing letters. */
function lettered(draw: (ctx: CanvasRenderingContext2D) => void): number[] {
  const sizes: number[] = [];
  const h = initGame(new RunnerGame());
  const ctx = h.ctx;
  const note = () => {
    sizes.push(Number(/(\d+(\.\d+)?)px/.exec(ctx.font)![1]));
  };
  const fill = jest.spyOn(ctx, 'fillText').mockImplementation(note);
  const stroke = jest.spyOn(ctx, 'strokeText').mockImplementation(note);
  draw(ctx);
  fill.mockRestore();
  stroke.mockRestore();
  return sizes;
}

const busy: HudState = {
  score: 12480,
  coins: 236,
  lives: 2,
  maxLives: 3,
  distance: 1820,
  speed: 2.4,
  combo: 14,
  comboTimeLeft: 1.2,
  comboTimeLimit: 3,
  comboMultiplier: 3,
  comboScale: 1,
  powerUps: [
    { type: 'coin-magnet', duration: 4, maxDuration: 8 },
    { type: 'invincibility', duration: 1.5, maxDuration: 6 },
  ],
  eventMeter: 40,
  eventThreshold: 100,
  activeEvent: 'none',
  eventTimeLeft: 0,
  eventDuration: 8,
  boss: null,
  bossIn: 120,
  grazeStreak: 3,
  grazeWindowLeft: 1,
  stageProgress: 0.8,
  cleanDistance: 300,
  practice: false,
  lesson: { now: false },
  hint: { title: 'SAND GUST', body: 'Hold RIGHT to keep your ground.', alpha: 1 },
  stageName: 'Ember Coast',
  stageNumber: 2,
  accent: '#FF8A3D',
  stageBanner: 1,
  invulnerable: false,
};

const fight: HudState = {
  ...busy,
  activeEvent: 'speed-zone',
  eventTimeLeft: 4,
  bossIn: null,
  boss: {
    name: 'Ancient Treant',
    number: 5,
    health: 6,
    maxHealth: 10,
    phase: 'rage',
    exposed: true,
    glowColor: '#34d399',
    primaryColor: '#166534',
    secondaryColor: '#14532d',
  },
};

describe('lettering and buttons on a phone', () => {
  const stats = [
    { label: 'Distance', value: '1820m' },
    { label: 'Coins', value: '236', highlight: true },
    { label: 'Best combo', value: '14x' },
    { label: 'Top speed', value: '2.4x' },
    { label: 'Stage reached', value: '2 / 5' },
    { label: 'Bosses beaten', value: '1' },
    { label: 'Near misses', value: '9' },
    { label: 'Best chain', value: '3x' },
  ];
  const grade = { letter: 'A', color: '#34d399', caption: 'A strong run' };

  it.each([840, 1240, 1650])('is at least 11 CSS px on a 320 px screen at %i tall', height => {
    const hud = new HudRenderer(800, 600);
    hud.setView(viewFor(height));
    hud.touch = true;
    hud.compact = true;
    const sizes = lettered(ctx => {
      hud.renderPlaying(ctx, busy);
      hud.renderPlaying(ctx, fight);
      hud.renderPlaying(ctx, { ...busy, practice: true, activeEvent: 'coin-shower' }, false);
      hud.renderMenu(ctx, 'play', 4200);
      for (let step = 0; step < 4; step++) hud.renderTutorial(ctx, step, 1, 3);
      hud.renderBossVictory(ctx, 2, 25, 'Neon Skyline', '#A78BFA', 2, 3);
      hud.renderRecap(ctx, stats, 12480, grade, true);
    });
    expect(sizes.length).toBeGreaterThan(60);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(TALL_TYPE);
    expect(TALL_TYPE * 0.4).toBeGreaterThanOrEqual(11);
  });

  it('letters the popups in the world as large, even at the widest zoom', () => {
    const popups = new ScorePopups();
    popups.textScale = 1.5;
    popups.minSize = 32;
    (['coin', 'graze', 'stomp', 'boss', 'bonus', 'warn'] as const).forEach((kind, i) =>
      popups.add(100 + i * 90, 300, '+10', kind)
    );
    const sizes = lettered(ctx => popups.render(ctx, 'sans-serif'));
    expect(sizes).toHaveLength(12);
    // The camera draws the world at 0.91 at top speed.
    expect(Math.min(...sizes) * 0.91).toBeGreaterThanOrEqual(TALL_TYPE);
  });

  it('gives the menu two buttons a thumb can hit, inside the canvas', () => {
    expect(TALL_BUTTON.height * 0.4).toBeGreaterThanOrEqual(44);
    for (const height of TALL) {
      const hud = new HudRenderer(800, 600);
      hud.setView(viewFor(height));
      const rects = hud.menuRects();
      expect(rects.map(r => r.id)).toEqual(['play', 'tutorial']);
      for (const r of rects) {
        expect(r.h).toBeGreaterThanOrEqual(110);
        expect(r.x).toBeGreaterThanOrEqual(0);
        expect(r.x + r.w).toBeLessThanOrEqual(800);
        expect(r.y).toBeGreaterThan(280);
        // Room under the last one for the best score and the footer.
        expect(r.y + r.h).toBeLessThanOrEqual(height - 150);
      }
      expect(rects[1].y).toBeGreaterThanOrEqual(rects[0].y + rects[0].h + 16);
    }
  });

  it('keeps the cards that speak to the player clear of the readouts and the runner', () => {
    for (const height of TALL) {
      const hud = new HudRenderer(800, 600);
      const view = viewFor(height);
      hud.setView(view);
      // Under the two panels and the boss, over the standing runner's head
      // (the figure is drawn 58 units tall).
      expect(cardTop(hud)).toBeGreaterThanOrEqual(330);
      expect(cardTop(hud) + 156 + 124).toBeLessThanOrEqual(view.ground - 58);
    }
  });

  it('leaves the wide layouts where they were', () => {
    const hud = new HudRenderer(800, 600);
    expect(hud.menuRects()[0]).toEqual({ id: 'play', x: 250, y: 262, w: 300, h: 56 });
    hud.compact = true;
    expect(hud.menuRects()[0]).toEqual({ id: 'play', x: 100, y: 250, w: 600, h: 96 });
  });
});

/** The widest line a drawing strokes. */
function widestStroke(ctx: CanvasRenderingContext2D, draw: () => void): number {
  let widest = 0;
  const stroke = jest.spyOn(ctx, 'stroke').mockImplementation(() => {
    widest = Math.max(widest, ctx.lineWidth);
  });
  draw();
  stroke.mockRestore();
  return widest;
}

describe('weight on a phone', () => {
  afterEach(() => {
    weight.tall = false;
  });

  it('follows the screen', () => {
    run(1240, 2);
    expect(weight.tall).toBe(true);
    run(600, 2);
    expect(weight.tall).toBe(false);
  });

  it('thickens the line round the runner and a hazard, and moves no hit area', () => {
    const { ctx } = initGame(new RunnerGame());
    const player = new Player(100, GROUND_Y - 32, GROUND_Y, 800);
    const crate = new Obstacle(400, GROUND_Y - 40, 'cactus', 'day');
    const coin = new Coin(300, 400);
    const boxes = () => [player.getBounds(), crate.getBounds(), coin.getBounds()];

    const before = boxes();
    const thin = [
      widestStroke(ctx, () => player.render(ctx)),
      widestStroke(ctx, () => crate.render(ctx)),
    ];
    weight.tall = true;
    const thick = [
      widestStroke(ctx, () => player.render(ctx)),
      widestStroke(ctx, () => crate.render(ctx)),
    ];
    expect(thick[0]).toBeGreaterThan(thin[0] * 1.4);
    expect(thick[1]).toBeGreaterThan(thin[1] * 1.4);
    expect(boxes()).toEqual(before);
  });

  it('gives every coin a dark edge', () => {
    const { ctx } = initGame(new RunnerGame());
    const inks: string[] = [];
    const stroke = jest.spyOn(ctx, 'stroke').mockImplementation(() => {
      inks.push(`${String(ctx.strokeStyle)} ${ctx.lineWidth}`);
    });
    new Coin(300, 400).render(ctx);
    weight.tall = true;
    new Coin(300, 400).render(ctx);
    stroke.mockRestore();
    // Half of each line is under the coin's own paint.
    expect(inks).toContain('#2E1A04 3.4');
    expect(inks).toContain('#2E1A04 5.2');
  });
});

describe('the last hit', () => {
  interface Hit {
    gameState: string;
    lives: number;
    isInvulnerable: boolean;
    takeDamage(forgiven: boolean): void;
  }

  /** The turns the frame makes once the runner has been hit for the last time. */
  function down(frames: number): { state: string; turns: number[] } {
    const { h, g } = run(600, 60);
    const hit = g as unknown as Hit;
    hit.lives = 1;
    hit.isInvulnerable = false;
    hit.takeDamage(false);
    for (let i = 0; i < frames; i++) h.game.update(1 / 60);
    const turns: number[] = [];
    const rotate = jest
      .spyOn(h.ctx, 'rotate')
      .mockImplementation((angle: number) => void turns.push(angle));
    h.game.render(h.ctx);
    rotate.mockRestore();
    return { state: hit.gameState, turns };
  }

  /** Flat on his back: a quarter turn, whatever whole turns came before it. */
  const flat = (angle: number) =>
    Math.abs(((angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) - Math.PI * 1.5) < 1e-6;

  afterEach(() => {
    updatePlayerSettings({ reducedMotion: false });
    resetPlayerSettingsCache();
  });

  it('tumbles the runner, then leaves him flat on the road for the recap', () => {
    const early = down(12);
    expect(early.state).toBe('death-animation');
    expect(early.turns.some(flat)).toBe(false);

    const late = down(100);
    expect(late.state).toBe('stats-recap');
    expect(late.turns.some(flat)).toBe(true);
  });

  it('has him down at once, with no tumble, when motion is reduced', () => {
    updatePlayerSettings({ reducedMotion: true });
    const early = down(12);
    expect(early.state).toBe('death-animation');
    expect(early.turns.some(flat)).toBe(true);
  });
});
