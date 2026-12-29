import { initGame, step, type Harness } from '@/games/shared/gameTestHarness';
import { definition } from '../definition';
import { SimFarmGame } from '../SimFarmGame';
import { tileRect } from '../render/layout';
import { ownedTiles } from '../sim/rules';
import { CAMPAIGN_DAYS } from '../sim/types';
import type { View } from '../ui/app';
import { runScoreFor, type Session } from '../ui/session';

interface Pad {
  h: Harness;
  game: SimFarmGame;
  session: Session;
  click(x: number, y: number): void;
  drag(points: Array<[number, number]>): void;
  key(code: string): void;
  wait(frames?: number): void;
  widget(id: string): void;
  shows(id: string): boolean;
}

/**
 * The shared canvas stub records every call, which makes a long game crawl.
 * Nothing here reads the calls, so swap them for plain functions.
 */
function quiet(ctx: CanvasRenderingContext2D): void {
  const stub = ctx as unknown as Record<string, unknown>;
  const gradient = { addColorStop: () => {} };
  for (const [name, value] of Object.entries(stub)) {
    if (typeof value !== 'function') continue;
    stub[name] = /Gradient$/.test(name)
      ? () => gradient
      : name === 'measureText'
        ? () => ({ width: 0 })
        : () => undefined;
  }
}

/** The real game, driven through the input service it reads. */
function play(): Pad {
  const h = initGame(new SimFarmGame());
  quiet(h.ctx);
  const game = h.game as SimFarmGame;
  const state = { x: 0, y: 0, down: false, keys: new Set<string>() };
  const input = h.services.input as unknown as Record<string, unknown>;
  input.getMousePosition = () => ({ x: state.x, y: state.y });
  input.isMousePressed = (button = 0) => button === 0 && state.down;
  input.isKeyPressed = (code: string) => state.keys.has(code);
  const wait = (frames = 3) => step(h, frames);
  const session = (game as unknown as { session: Session }).session;
  const click = (x: number, y: number) => {
    state.x = x;
    state.y = y;
    state.down = true;
    wait();
    state.down = false;
    wait();
  };
  wait();
  const widgets = () =>
    (game as unknown as { view: View }).view.widgets;
  return {
    h,
    game,
    session,
    wait,
    click,
    shows: id => widgets().some(entry => entry.id === id),
    drag(points) {
      [state.x, state.y] = points[0];
      state.down = true;
      wait();
      for (const [x, y] of points.slice(1)) {
        state.x = x;
        state.y = y;
        wait(1);
      }
      state.down = false;
      wait();
    },
    key(code) {
      state.keys.add(code);
      wait();
      state.keys.delete(code);
      wait();
    },
    widget(id) {
      const w = widgets().find(entry => entry.id === id);
      if (!w) throw new Error(`no widget ${id} on ${session.screen}`);
      click(w.x + w.w / 2, w.y + w.h / 2);
    },
  };
}

const centre = (tile: number): [number, number] => {
  // Every test farm here starts on the first parcel.
  const r = tileRect(tile, 0);
  return [r.x + r.w / 2, r.y + r.h / 2];
};

const sleep = (pad: Pad) => {
  pad.widget('sleep');
  pad.wait(60);
};

/** Dig, sow and water the starting plot, then grow and sell it. */
function firstCrop(pad: Pad): void {
  const beds = ownedTiles(pad.session.farm);
  const sweep = [...beds.slice(0, 4), ...beds.slice(4, 8).reverse(), ...beds.slice(8)].map(centre);
  pad.drag(sweep);
  pad.widget('tool-seed');
  pad.widget('seed-radish');
  pad.drag(sweep);
  for (let day = 0; day < 4; day++) {
    if (pad.shows('chore-water')) pad.widget('chore-water');
    sleep(pad);
  }
  pad.widget('chore-harvest');
  pad.widget('go-market');
  pad.widget('all-radish');
  pad.widget('close');
}

describe('playing Sim Farm', () => {
  it('takes a new player from grass to a sale with taps and drags', () => {
    const pad = play();
    pad.widget('new');
    firstCrop(pad);
    const farm = pad.session.farm;
    expect(farm.totals.harvests).toBeGreaterThanOrEqual(8);
    expect(farm.totals.sales).toBeGreaterThan(0);
    expect(pad.game.getScore().score).toBeGreaterThan(0);
    expect(pad.session.save.taught).toBe(false);
    pad.widget('go-town');
    pad.widget('close');
    expect(pad.session.save.taught).toBe(true);
  });

  it('can be played from the keyboard', () => {
    const pad = play();
    pad.key('Enter');
    expect(pad.session.screen).toBe('farm');
    pad.key('Space');
    pad.key('ArrowRight');
    pad.key('Space');
    expect(pad.session.farm.tiles.filter(t => t.tilled)).toHaveLength(2);
    pad.key('KeyM');
    expect(pad.session.screen).toBe('market');
    pad.key('KeyX');
    pad.key('KeyN');
    pad.wait(60);
    expect(pad.session.farm.day).toBe(1);
  });

  it('draws every screen', () => {
    const pad = play();
    pad.widget('help');
    pad.widget('close');
    pad.widget('challenges');
    pad.widget('challenge-keeper');
    for (const key of ['KeyM', 'KeyT', 'KeyF']) {
      pad.key(key);
      for (const tab of ['tab1', 'tab0']) pad.widget(tab);
      pad.key('KeyX');
    }
    pad.widget('go-estate');
    for (const tab of ['tab1', 'tab2', 'tab3', 'tab0']) pad.widget(tab);
    pad.widget('close');
    pad.widget('tool-soil');
    pad.widget('soil-compost');
    pad.widget('lens');
    expect(pad.session.screen).toBe('farm');
  });

  // On an upright phone the picture is 390 px wide: 20 is the smallest size
  // that can still be read there.
  it('writes nothing smaller than 20 on any screen', () => {
    const pad = play();
    const sizes = new Set<number>();
    Object.defineProperty(pad.h.ctx, 'font', {
      configurable: true,
      get: () => '',
      set: (value: string) => {
        sizes.add(Number(/([\d.]+)px/.exec(value)?.[1] ?? 0));
      },
    });
    pad.widget('help');
    pad.widget('close');
    pad.widget('new');
    pad.widget('skip');
    firstCrop(pad);
    for (const lens of ['water', 'soil']) {
      pad.widget('lens');
      expect(pad.session.lens).toBe(lens);
    }
    pad.widget('lens');
    pad.widget('tool-seed');
    pad.widget('close');
    for (const [screen, tabs] of [
      ['go-town', 3],
      ['go-estate', 4],
      ['go-market', 2],
    ] as const) {
      pad.widget(screen);
      for (let tab = 0; tab < tabs; tab++) pad.widget(`tab${tab}`);
      pad.widget('close');
    }
    // The last night of the story: report, then the ending.
    pad.session.farm.day = CAMPAIGN_DAYS - 1;
    sleep(pad);
    expect(pad.session.screen).toBe('report');
    pad.widget('onward');
    expect(pad.session.screen).toBe('over');
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(20);
  });

  it('stops each season with a report that can end the run', () => {
    const pad = play();
    pad.widget('new');
    pad.widget('skip');
    firstCrop(pad);
    while (pad.session.screen === 'farm') sleep(pad);
    expect(pad.session.screen).toBe('report');
    const earned = pad.session.save.unpaid;
    pad.widget('rest');
    expect(pad.game.isGameOver()).toBe(true);
    expect(pad.h.services.currency.addCoins).toHaveBeenCalledTimes(1);
    expect(pad.game.getScore().score).toBeGreaterThan(0);
    expect(pad.session.save.unpaid).toBe(earned - pad.game.getScore().score);
    pad.h.game.render(pad.h.ctx);
  });

  it('cannot be paid twice by reloading or restarting', () => {
    const first = play();
    first.widget('new');
    first.widget('skip');
    firstCrop(first);
    first.game.finishRun();
    expect(first.session.save.unpaid).toBe(0);
    const day = first.session.farm.day;

    const again = play();
    again.widget('continue');
    expect(again.session.farm.day).toBe(day);
    expect(again.game.getScore().score).toBe(0);

    again.game.restart();
    again.wait();
    expect(again.session.screen).toBe('title');
    expect(again.game.getScore()).toMatchObject({ score: 0, pickups: 0 });
  });

  it('pays nothing for leaving without ending, and keeps it for later', () => {
    const first = play();
    first.widget('new');
    first.widget('skip');
    firstCrop(first);
    const unpaid = first.session.save.unpaid;
    expect(unpaid).toBeGreaterThan(0);
    first.game.destroy();
    expect(first.game.getScore().score).toBe(0);
    const again = play();
    expect(again.session.save.unpaid).toBe(unpaid);
  });

  it('banks no more than the time played allows', () => {
    expect(runScoreFor(1_000_000, 0)).toBe(2000);
    expect(runScoreFor(1_000_000, 100)).toBe(5500);
    const limits = definition.scoring!;
    for (const seconds of [1, 60, 3600]) {
      expect(runScoreFor(1e9, seconds)).toBeLessThan(
        limits.scoreGrace! + limits.maxScorePerSecond * seconds
      );
    }
  });

  it('sends every metric an achievement waits for', () => {
    const sent = play().game.getScore() as unknown as Record<string, unknown>;
    for (const achievement of definition.achievements!) {
      expect(typeof sent[achievement.requirement.type]).toBe('number');
    }
  });
});
