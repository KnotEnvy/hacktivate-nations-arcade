// The upright phone: a taller canvas changes the picture and where things are
// tapped, never the run.

import { TextEncoder } from 'util';
import { initGame, step, type Harness } from '@/games/shared/gameTestHarness';
import { createRng } from '@/games/shared/fx/juice';
import { definition } from '../definition';
import { card, outranks } from '../render/cards';
import { Effects } from '../render/fx';
import { layoutFor } from '../render/layout';
import { SideScrollGame } from '../SideScrollGame';
import { createWorld } from '../sim/world';

// jsdom has no TextEncoder, which the save helper needs.
Object.assign(global, { TextEncoder });

/** Every canvas height the shell hands out over a touch pad. */
const TALL = Array.from({ length: 43 }, (_, i) => 800 + i * 20);

const setup = (height = 600) => {
  const game = new SideScrollGame();
  const h = initGame(game);
  h.game.resize?.(800, height);
  const held = new Set<string>();
  (h.services.input.isKeyPressed as jest.Mock).mockImplementation((code: string) => held.has(code));
  step(h, 20);
  return { game, h, held };
};

/** A finger down and up again at a canvas point, as InputManager reports it. */
const tap = (h: Harness, x: number, y: number) => {
  const touches = h.services.input.getTouches as jest.Mock;
  const mouse = h.services.input.getMousePosition as jest.Mock;
  mouse.mockReturnValue({ x, y });
  touches.mockReturnValue([{ id: 1, x, y }]);
  step(h, 2);
  touches.mockReturnValue([]);
  step(h, 20);
};

interface Rect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
const items = (game: SideScrollGame): Rect[] =>
  (game as unknown as { build(): { items: Rect[] } }).build().items;

const press = (game: SideScrollGame, h: Harness, id: string) => {
  const item = items(game).find(i => i.id === id)!;
  expect(item).toBeDefined();
  tap(h, item.x + item.w / 2, item.y + item.h / 2);
};

beforeEach(() => {
  jest.spyOn(Math, 'random').mockImplementation(createRng(3));
});
afterEach(() => {
  jest.restoreAllMocks();
  localStorage.clear();
});

describe('the tall layout', () => {
  it('is asked for', () => {
    expect(definition.upright).toBe(true);
    expect(definition.showsScore).toBe(true);
  });

  it('leaves the 4:3 view as it was, and keeps all of it on a tall canvas', () => {
    expect(layoutFor(600)).toEqual({ tall: false, height: 600, top: 0, deck: 600 });
    for (const height of TALL) {
      const { tall, top, deck } = layoutFor(height);
      expect(tall).toBe(true);
      expect(top).toBeGreaterThan(0);
      // The whole 600-high view, then room for the deck's two lines.
      expect(deck - top).toBe(600);
      expect(height - deck).toBeGreaterThanOrEqual(92);
    }
  });

  it('keeps every menu button on the canvas, clear of the others and big enough to tap', () => {
    for (const height of [800, 940, 1120, 1340, 1640]) {
      const { game, h } = setup(height);
      const inner = game as unknown as Record<string, unknown>;
      inner.save = { ...(inner.save as object), weapons: ['rivet', 'scatter', 'arc', 'lance', 'disc'], cleared: ['yard'] };
      const screens: Array<[string, string?]> = [['title'], ['stages'], ['brief'], ['workshop', 'plates'], ['workshop', 'guns']];
      for (const [view, tab] of screens) {
        inner.view = view;
        if (tab) inner.tab = tab;
        const list = items(game);
        for (const a of list) {
          expect(a.x).toBeGreaterThanOrEqual(0);
          expect(a.y).toBeGreaterThanOrEqual(0);
          expect(a.x + a.w).toBeLessThanOrEqual(800);
          expect(a.y + a.h).toBeLessThanOrEqual(height);
          expect(Math.min(a.w, a.h)).toBeGreaterThanOrEqual(88);
          for (const b of list) {
            if (a === b) continue;
            const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
            expect([view, tab, height, a.id, b.id, apart]).toEqual([view, tab, height, a.id, b.id, true]);
          }
        }
      }
      h.game.destroy?.();
      localStorage.clear();
    }
  });

  it('takes a tap where the button is drawn, all the way to a run', () => {
    const { game, h } = setup(1340);
    press(game, h, 'mode:campaign');
    expect(game.snapshot().view).toBe('stages');
    press(game, h, 'stage:yard');
    expect(game.snapshot().view).toBe('brief');
    press(game, h, 'workshop');
    expect(game.snapshot().view).toBe('workshop');
    press(game, h, 'tab:guns');
    expect(items(game).some(i => i.id.startsWith('mod:rivet'))).toBe(true);
    press(game, h, 'back');
    press(game, h, 'go');
    expect(game.snapshot().view).toBe('play');
  });
});

describe('turning the phone', () => {
  /** A few seconds of running and shooting, turned at the given frames. */
  const play = (turns: Record<number, number>) => {
    jest.spyOn(Math, 'random').mockImplementation(createRng(3));
    const { game, h, held } = setup(turns[0] ?? 600);
    const inner = game as unknown as { act(id: string): void };
    inner.act('mode:campaign');
    inner.act('stage:yard');
    inner.act('go');
    const first = game.snapshot().world!;
    held.add('KeyD');
    held.add('KeyJ');
    for (let frame = 0; frame < 300; frame++) {
      if (frame && turns[frame]) h.game.resize?.(800, turns[frame]);
      // Hop, to get over the crates in the way.
      if (frame % 70 === 40) held.add('Space');
      if (frame % 70 === 58) held.delete('Space');
      step(h, 1);
    }
    const world = game.snapshot().world!;
    expect(world).toBe(first);
    const picture = {
      time: world.time,
      x: world.player.x,
      y: world.player.y,
      hp: world.player.hp,
      score: world.score,
      cam: { ...world.cam },
      foes: world.enemies.map(e => [e.type, e.x, e.y, e.hp]),
      bullets: world.bullets.map(b => [b.x, b.y]),
    };
    h.game.destroy?.();
    localStorage.clear();
    return picture;
  };

  it('keeps the run, and the run is the same on either shape', () => {
    const wide = play({});
    expect(wide.x).toBeGreaterThan(700);
    expect(wide.foes.length + wide.score).toBeGreaterThan(0);
    expect(play({ 0: 1340 })).toEqual(wide);
    expect(play({ 100: 1340, 200: 600, 250: 940 })).toEqual(wide);
  });

  it('draws the finished run at both shapes', () => {
    const { game, h } = setup(1340);
    const inner = game as unknown as { act(id: string): void };
    inner.act('mode:campaign');
    inner.act('stage:yard');
    inner.act('go');
    step(h, 30);
    game.snapshot().world!.status = 'over';
    step(h, 240);
    expect(game.snapshot().view).toBe('results');
    game.finishRun();
    const words = () => {
      jest.mocked(h.ctx.fillText).mockClear();
      game.render(h.ctx);
      return jest.mocked(h.ctx.fillText).mock.calls.map(c => String(c[0]));
    };
    for (const height of [1340, 600]) {
      h.game.resize?.(800, height);
      const drawn = words();
      expect(drawn).toEqual(expect.arrayContaining(['RUN SCORE', 'Time']));
      expect(drawn).not.toContain('RETRY STAGE');
    }
  });
});

describe('the big moments', () => {
  it('names a pickup above the lesson held in the sky, never across it', () => {
    const { game, h } = setup(1340);
    const inner = game as unknown as { act(id: string): void; fx: Effects };
    inner.act('mode:campaign');
    inner.act('stage:yard');
    inner.act('go');
    // Past the stage's title card, which holds the first lesson back.
    step(h, 220);
    const world = game.snapshot().world!;
    const { top } = layoutFor(1340);
    const lessonY = top + 110;
    // A plate picked up right where the lesson stands.
    inner.fx.handle(
      { type: 'pickup', tag: 'health', x: world.cam.x + 400, y: lessonY - top + world.cam.y + 22, x2: 0, y2: 0, value: 1 },
      world
    );
    jest.mocked(h.ctx.fillText).mockClear();
    game.render(h.ctx);
    const calls = jest.mocked(h.ctx.fillText).mock.calls;
    expect(calls.some(c => c[0] === 'Run')).toBe(true);
    const named = calls.find(c => c[0] === '+ PLATE')!;
    // The word's baseline, back in screen space, sits clear over the lesson's box.
    expect(named[2] - world.cam.y + top).toBeLessThan(lessonY - 28);
  });

  it('lets the weightier card hold the screen', () => {
    const phase = card('phase', 'PHASE 2');
    expect(outranks(card('down', 'SCRAPPED'), phase)).toBe(true);
    expect(outranks(card('chain', 'CHAIN x2'), phase)).toBe(false);
    phase.age = phase.life;
    expect(outranks(card('chain', 'CHAIN x2'), phase)).toBe(true);
  });

  it('names what is picked up, counting a trail of scrap as one', () => {
    const world = createWorld({
      stage: 'yard',
      difficulty: 'standard',
      mode: 'campaign',
      loadout: { runner: 'juno', rivetMod: null, secondary: null, secondaryMod: null, mods: {}, plating: 0, radiator: 0, dashCoil: 0, magnet: 0, punch: 0, spare: 0 },
    });
    const fx = new Effects();
    const take = (tag: string) => fx.handle({ type: 'pickup', x: 100, y: 100, x2: 0, y2: 0, tag, value: 1 } as never, world);
    take('scrap');
    take('scrap');
    take('health');
    const said = (fx as unknown as { popups: Array<{ text: string }> }).popups.map(p => p.text);
    expect(said).toEqual(['+2 SCRAP', '+ PLATE']);
  });
});
