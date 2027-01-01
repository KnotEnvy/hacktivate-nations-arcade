// The upright phone: a taller canvas, the same farm. The rules never see it.

import { initGame, step } from '@/games/shared/gameTestHarness';
import { SimFarmGame } from '../SimFarmGame';
import { stageFor } from '../render/stage';
import { newFarm } from '../sim/newFarm';
import { ownedTiles } from '../sim/rules';
import type { View, Widget } from '../ui/app';
import type { Session } from '../ui/session';

/** The shortest and tallest canvas the shell gives a phone, and two between. */
const HEIGHTS = [1200, 1330, 1620, 1650];
/** 44 CSS px on a 320 px phone, in canvas units. */
const THUMB = 110;

/** The canvas stub records every call, which makes a long game crawl. */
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

/** The real game on a canvas this tall, played with one finger. */
function play(height: number) {
  const h = initGame(new SimFarmGame());
  quiet(h.ctx);
  h.canvas.height = height;
  const game = h.game as SimFarmGame;
  let touches: Array<{ id: number; x: number; y: number }> = [];
  const input = h.services.input as unknown as Record<string, jest.Mock>;
  input.getTouches.mockImplementation(() => touches);
  const session = (game as unknown as { session: Session }).session;
  const wait = (frames = 3) => step(h, frames);
  wait();
  const widgets = () => (game as unknown as { view: View }).view.widgets;
  const down = (x: number, y: number, frames = 3) => {
    touches = [{ id: 1, x, y }];
    wait(frames);
  };
  const up = () => {
    touches = [];
    wait();
  };
  const widget = (id: string): Widget => {
    const found = widgets().find(w => w.id === id);
    if (!found) throw new Error(`no widget ${id} on ${session.screen}`);
    return found;
  };
  return {
    h,
    game,
    session,
    wait,
    widgets,
    widget,
    down,
    up,
    tap(id: string) {
      const w = widget(id);
      down(w.x + w.w / 2, w.y + w.h / 2);
      up();
    },
    sweep(beds: number[]) {
      const at = beds.map(i => {
        const r = session.stage.bed(i);
        return [r.x + r.w / 2, r.y + r.h / 2] as const;
      });
      down(at[0][0], at[0][1]);
      for (const [x, y] of at.slice(1)) down(x, y, 1);
      up();
    },
  };
}

type Pad = ReturnType<typeof play>;

/** A farm late enough in the story that every page has plenty on it. */
function rich(pad: Pad): void {
  const s = pad.session;
  s.start('endless');
  s.save.taught = true;
  const f = s.farm;
  f.day = 27;
  f.land = 4;
  f.money = 24000;
  Object.assign(f.upgrades, {
    house: 2,
    well: 2,
    coop: 1,
    byre: 1,
    mill: 1,
    kitchen: 1,
  });
  Object.assign(f.animals, { chicken: 7, cow: 2, sheep: 3, hive: 3 });
  for (const good of [
    'wheat',
    'corn',
    'pumpkin',
    'carrot',
    'egg',
    'milk',
    'wool',
    'honey',
    'tomato',
    'strawberry',
    'flour',
    'cheese',
  ] as const) {
    f.stock[good] = { qty: 12, age: 0 };
  }
  s.go('farm');
  pad.wait();
}

const overlaps = (a: Widget, b: Widget) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Every button on the page is on the page, thumb sized and on its own. */
function check(pad: Pad, height: number, where: string): void {
  const buttons = pad
    .widgets()
    .filter(w => w.press && w.tile === undefined && !w.spot);
  expect([where, buttons.length > 0]).toEqual([where, true]);
  for (const w of buttons) {
    expect([where, w.id, w.x >= 0 && w.x + w.w <= 800]).toEqual([
      where,
      w.id,
      true,
    ]);
    expect([where, w.id, w.y >= 0 && w.y + w.h <= height]).toEqual([
      where,
      w.id,
      true,
    ]);
    // A chore chip and the farm card are the shortest things on the farm.
    expect([where, w.id, Math.min(w.w, w.h) >= THUMB - 10]).toEqual([
      where,
      w.id,
      true,
    ]);
  }
  buttons.forEach((a, i) => {
    for (const b of buttons.slice(i + 1)) {
      expect([where, a.id, b.id, overlaps(a, b)]).toEqual([
        where,
        a.id,
        b.id,
        false,
      ]);
    }
  });
}

describe('Sim Farm on an upright phone', () => {
  // A farm left over from another test would make "new" ask first.
  beforeEach(() => localStorage.clear());

  it.each(HEIGHTS)('lays out beds a thumb can drag across at %i', height => {
    for (let land = 0; land <= 4; land++) {
      const stage = stageFor(height, land);
      expect(stage.tall).toBe(true);
      const farm = newFarm('endless', 5);
      farm.land = land;
      const beds = ownedTiles(farm).map(i => stage.bed(i));
      for (const bed of beds) {
        expect(bed.w).toBeGreaterThanOrEqual(98);
        // Five rows on the shortest phone are the tightest case.
        expect(bed.h).toBeGreaterThanOrEqual(height < 1300 ? 90 : 100);
        expect(bed.x).toBeGreaterThanOrEqual(0);
        expect(bed.x + bed.w).toBeLessThanOrEqual(800);
        // Below the yard's buildings, above the next job.
        expect(bed.y).toBeGreaterThanOrEqual(
          stage.spots.house.y + stage.spots.house.h
        );
        expect(bed.y + bed.h).toBeLessThanOrEqual(stage.next.y);
      }
      for (const key of Object.values(stage.shelf)) {
        expect(Math.min(key.w, key.h)).toBeGreaterThanOrEqual(THUMB);
        expect(key.y).toBeGreaterThanOrEqual(stage.next.y + stage.next.h);
        expect(key.y + key.h).toBeLessThanOrEqual(height);
      }
    }
  });

  it('keeps the 4:3 picture on a wide screen', () => {
    expect(stageFor(600, 0).tall).toBe(false);
    expect(stageFor(600, 0).bed(9)).not.toEqual(stageFor(1620, 0).bed(9));
  });

  it.each(HEIGHTS)('fits every page into %i units', height => {
    const pad = play(height);
    check(pad, height, 'title, first visit');
    rich(pad);
    check(pad, height, 'farm');
    const s = pad.session;
    const pages: Array<[Session['screen'], number]> = [
      ['title', 0],
      ['challenges', 0],
      ['help', 0],
      ['seeds', 0],
      ['soil', 0],
      ['market', 0],
      ['market', 1],
      ['town', 0],
      ['town', 1],
      ['town', 2],
      ['estate', 0],
      ['estate', 1],
      ['estate', 2],
    ];
    for (const [screen, tab] of pages) {
      s.go(screen, tab);
      pad.wait();
      check(pad, height, `${screen} ${tab}`);
    }
    s.ask({
      title: 'Start over?',
      lines: ['The old farm is kept.'],
      no: 'No',
      yes: 'Yes',
      back: 'title',
      run: () => {},
    });
    pad.wait();
    check(pad, height, 'confirm');
    s.go('farm');
    // The night that ends a season.
    s.farm.day = 35;
    s.night();
    pad.wait();
    expect(s.screen).toBe('report');
    check(pad, height, 'report');
    s.farm.report = null;
    s.farm.over = { won: true, goals: 4 };
    s.go('over');
    pad.wait();
    check(pad, height, 'over');
  });

  it('digs the bed under the finger and every bed it sweeps', () => {
    const pad = play(1620);
    pad.tap('new');
    const beds = ownedTiles(pad.session.farm);
    pad.sweep(beds.slice(0, 1));
    expect(beds.filter(i => pad.session.farm.tiles[i].tilled)).toEqual(
      beds.slice(0, 1)
    );
    pad.sweep(beds.slice(1, 4));
    expect(beds.filter(i => pad.session.farm.tiles[i].tilled)).toEqual(
      beds.slice(0, 4)
    );
  });

  it('drops a drag when the phone turns, and keeps the farm', () => {
    const pad = play(1620);
    pad.tap('new');
    const s = pad.session;
    const beds = ownedTiles(s.farm);
    const first = s.stage.bed(beds[0]);
    pad.down(first.x + first.w / 2, first.y + first.h / 2);
    const before = JSON.stringify(s.farm);

    pad.h.canvas.height = 600;
    pad.wait();
    expect(s.stage.tall).toBe(false);
    // The same finger wanders on across where the beds now are.
    for (const i of beds.slice(1, 5)) {
      const r = s.stage.bed(i);
      pad.down(r.x + r.w / 2, r.y + r.h / 2, 1);
    }
    pad.up();
    expect(JSON.stringify(s.farm)).toBe(before);
    expect(s.screen).toBe('farm');

    // And back again: the next touch works as usual.
    pad.h.canvas.height = 1620;
    pad.wait();
    pad.sweep(beds.slice(1, 3));
    expect(beds.filter(i => s.farm.tiles[i].tilled)).toEqual(beds.slice(0, 3));
  });

  it('plays by the same rules either way up', () => {
    const farms = [600, 1620].map(height => {
      localStorage.clear();
      const pad = play(height);
      pad.tap('new');
      // The same farm and the same weather for both.
      const s = pad.session;
      const beds = ownedTiles(s.farm);
      pad.sweep(beds.slice(0, 4));
      pad.tap('tool-seed');
      pad.tap('seed-radish');
      pad.sweep(beds.slice(0, 4));
      pad.tap('tool-water');
      pad.sweep(beds.slice(0, 4));
      const { money, energy, water, day } = s.farm;
      return {
        money,
        energy,
        water,
        day,
        beds: beds.map(i => [s.farm.tiles[i].tilled, s.farm.tiles[i].crop]),
      };
    });
    expect(farms[1]).toEqual(farms[0]);
  });
});
