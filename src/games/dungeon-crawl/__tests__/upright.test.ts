// An upright phone gives the canvas more height. The delve is the same delve:
// the camera and the chrome change, the game does not, and a turn keeps the run.

import { DungeonCrawlGame } from '@/games/dungeon-crawl/DungeonCrawlGame';
import { LIGHTING } from '@/games/dungeon-crawl/data/constants';
import { definition } from '@/games/dungeon-crawl/definition';
import { offscreenThreats, type WorldView } from '@/games/dungeon-crawl/rendering/sightlines';
import { cameraFor, SLOTS, viewFor } from '@/games/dungeon-crawl/rendering/view';
import type { UiHits } from '@/games/dungeon-crawl/ui/hits';
import { initGame } from '@/games/shared/gameTestHarness';

/** Canvas heights the shell asks for, from a small short phone to a tall one. */
const TALL = [820, 940, 1140, 1300, 1650];
const TORCH = LIGHTING.BASE_TORCH_RADIUS;

interface Internals {
  state: string;
  floor: number;
  score: number;
  sheetPage: number;
  enemies: Array<{ x: number; y: number; hp: number; alive: boolean }>;
  player: { x: number; y: number; hp: number; daggers: number };
  extendedGameData: Record<string, number>;
  town: { overlay: string; boardPage: string; selection: number; innRumor: string };
  hits: UiHits;
  camX: number;
  camY: number;
  draftFlow: { openRelicDraft(): void; choices: unknown[]; index: number };
  quests: {
    activeQuest: { name: string } | null;
    victoryLedger: unknown;
    victoryTimer: number;
    pendingInterlude: unknown;
    interludeTimer: number;
  };
  progression: { character(): { stash: string[]; spells: string[]; gold: number } | null };
  openRecap(cause: string): void;
  view(): { zoom: number };
  floatingText: { push(x: number, y: number, text: string, color: string, scale?: number): void };
  merchantShop: { items: unknown[] };
}

/** Every game a test opened, so its timers close with it. */
const opened: DungeonCrawlGame[] = [];

/** A game on a fixed die and calendar, driven by held keys and a finger. */
function rig(height: number) {
  let seed = 4242;
  jest.spyOn(Math, 'random').mockImplementation(() => (seed = (seed * 16807) % 2147483647) / 2147483647);
  jest.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000);
  localStorage.clear();
  const h = initGame(new DungeonCrawlGame());
  opened.push(h.game as DungeonCrawlGame);
  h.game.resize?.(800, height);
  const g = h.game as unknown as Internals;
  const held = new Set<string>();
  const input = h.services.input as unknown as Record<string, jest.Mock>;
  input.isKeyPressed.mockImplementation((code: string) => held.has(code));
  input.isLeftPressed.mockImplementation(() => held.has('ArrowLeft'));
  input.isRightPressed.mockImplementation(() => held.has('ArrowRight'));
  input.isUpPressed.mockImplementation(() => held.has('ArrowUp'));
  input.isDownPressed.mockImplementation(() => held.has('ArrowDown'));
  input.getTouches.mockImplementation(() => []);

  const ctx = h.ctx as unknown as { font: string; measureText: jest.Mock; fillText: jest.Mock };
  ctx.measureText = jest.fn((text: string) => ({
    width: text.length * parseInt(/(\d+)px/.exec(ctx.font)?.[1] ?? '20', 10) * 0.6,
  }));

  const frame = (n = 1) => {
    for (let i = 0; i < n; i++) {
      h.game.update(1 / 60);
      h.game.render(h.ctx);
      // The stub canvas records every call; thousands of frames fill the heap.
      jest.clearAllMocks();
    }
  };
  const press = (code: string) => {
    held.add(code);
    frame();
    held.delete(code);
    frame();
  };
  const hold = (code: string, n: number) => {
    held.add(code);
    frame(n);
    held.delete(code);
    frame();
  };
  /** Every word on the current frame, with the size it was set in. */
  const words = (): Array<{ text: string; size: number }> => {
    const seen: Array<{ text: string; size: number }> = [];
    ctx.fillText = jest.fn((text: string) => {
      seen.push({ text: String(text), size: parseInt(/(\d+)px/.exec(ctx.font)?.[1] ?? '0', 10) });
    });
    h.game.render(h.ctx);
    return seen;
  };
  frame();
  return { game: h.game, g, press, hold, frame, words };
}

type Rig = ReturnType<typeof rig>;

function toTown(t: Rig): void {
  t.press('Space'); // title
  t.press('Space'); // the first calling
  t.press('Space'); // the first bloodline
}

function toFloor(t: Rig): void {
  toTown(t);
  t.g.town.overlay = 'quests';
  t.g.town.selection = 0;
  t.frame();
  t.press('Space'); // depart
  t.frame(90); // the prologue's lockout
  t.press('Space');
}

/** Everything a run is made of. The camera is not part of it. */
function snapshot(t: Rig) {
  const { g } = t;
  return JSON.stringify({
    state: g.state,
    floor: g.floor,
    score: t.game.getScore?.(),
    player: [g.player.x, g.player.y, g.player.hp, g.player.daggers],
    enemies: g.enemies.map(e => [e.x, e.y, e.hp, e.alive]),
    stats: g.extendedGameData,
    // The save itself; its wall-clock stamp is another key.
    save: localStorage.getItem('dungeon-crawl-save:guest'),
  });
}

/** Walk about, swing and throw for some seconds; `turn` is called as it goes. */
function delve(t: Rig, turn: (step: number) => void = () => {}): string {
  toFloor(t);
  expect(t.g.state).toBe('playing');
  const route = ['ArrowRight', 'ArrowDown', 'Space', 'ArrowLeft', 'KeyX', 'ArrowUp', 'KeyC', 'ArrowRight'];
  for (let step = 0; step < 24; step++) {
    turn(step);
    t.hold(route[step % route.length], 25);
    t.hold('Space', 4);
  }
  return snapshot(t);
}

afterEach(() => {
  opened.splice(0).forEach(game => game.destroy());
  jest.restoreAllMocks();
});

describe('the same delve on either layout', () => {
  it('declares an upright layout', () => {
    expect(definition.upright).toBe(true);
  });

  it('plays identically on a wide canvas, a tall one and a phone being turned', () => {
    const wide = delve(rig(600));
    jest.restoreAllMocks();
    expect(delve(rig(820))).toBe(wide);
    jest.restoreAllMocks();
    expect(delve(rig(1300))).toBe(wide);
    jest.restoreAllMocks();
    const turning = rig(600);
    const heights = [1300, 600, 820, 1650];
    expect(delve(turning, step => step % 6 === 0 && turning.game.resize?.(800, heights[step / 6]))).toBe(wide);
  });

  it('places the camera again when the phone turns while a page is up', () => {
    const t = rig(600);
    toFloor(t);
    t.press('Tab'); // the sheet: the world stands still
    expect(t.g.state).toBe('sheet');
    const wide = [t.g.camX, t.g.camY];
    t.game.resize?.(800, 1300);
    t.frame();
    expect([t.g.camX, t.g.camY]).not.toEqual(wide);
    t.game.resize?.(800, 600);
    t.frame();
    expect([t.g.camX, t.g.camY]).toEqual(wide);
  });
});

describe('what an upright phone can see', () => {
  const reach = TORCH * 1.12;

  it('stands closer without cutting into the torchlight', () => {
    for (const height of TALL) {
      const view = viewFor(height, TORCH);
      expect(view.zoom).toBeGreaterThanOrEqual(1.5);
      expect(400 / view.zoom).toBeGreaterThanOrEqual(reach); // to either side
      expect(view.clear / 2 / view.zoom).toBeGreaterThanOrEqual(TORCH * 0.96); // up and down, above the slots
      expect(view.h / view.zoom).toBeLessThanOrEqual(640); // never farther than the wide view sees sideways
      expect(view.top + view.h).toBe(height);
    }
  });

  it('steps back as the torch grows, down to the wide view’s distance', () => {
    for (const height of TALL) {
      let last = Infinity;
      for (const stacks of [0, 1, 2, 3]) {
        const torch = TORCH + stacks * LIGHTING.RADIUS_PER_KEEN_EYE;
        const { zoom } = viewFor(height, torch);
        expect(zoom).toBeLessThanOrEqual(last);
        expect(zoom).toBeGreaterThanOrEqual(1.25);
        if (zoom > 1.25) expect(400 / zoom).toBeGreaterThanOrEqual(torch * 1.12);
        last = zoom;
      }
    }
  });

  it('keeps the wide camera exactly as it was', () => {
    const view = viewFor(600, TORCH);
    expect(view).toMatchObject({ tall: false, zoom: 1.25, top: 0, h: 600 });
    const map = [56 * 32, 40 * 32] as const;
    expect(cameraFor(view, { x: 900, y: 700 }, ...map)).toEqual({ x: 900 - 320, y: 700 - 240 });
    expect(cameraFor(view, { x: 10, y: 4000 }, ...map)).toEqual({ x: 0, y: 40 * 32 - 480 + 32 });
  });

  it('centres the hero above the slots', () => {
    const view = viewFor(1300, TORCH);
    const camera = cameraFor(view, { x: 900, y: 700 }, 56 * 32, 40 * 32);
    expect((900 - camera.x) * view.zoom).toBeCloseTo(400);
    expect((700 - camera.y) * view.zoom).toBeCloseTo(view.clear / 2);
  });

  it('flags a shot readied beyond the tall view, inside its edges', () => {
    const view = viewFor(940, TORCH);
    const world: WorldView = {
      camX: 0,
      camY: 0,
      zoom: view.zoom,
      top: view.top,
      bottom: view.height,
      slotsAt: view.height - SLOTS,
      hero: { x: 228, y: 188 },
      enemies: [
        { x: 228, y: 100, alive: true, windup: 0.3 }, // in view
        { x: 500, y: 188, alive: true, windup: 0.3 }, // the wide view would show this one
        { x: 228, y: 900, alive: true, windup: 0.3 }, // below
      ],
      boss: null,
      projectiles: [],
      things: [],
    };
    const [right, below] = offscreenThreats(world);
    expect(offscreenThreats(world)).toHaveLength(2);
    expect(right.x).toBe(776);
    expect(below.y).toBe(view.height - SLOTS - 24);
  });
});

/** Puts every page the game can stop on in front of `look`. */
function eachPage(t: Rig, look: (name: string) => void): void {
  look('title');
  t.press('Space');
  look('class');
  t.press('Space');
  look('lineage');
  t.press('Space');
  const hero = t.g.progression.character()!;
  hero.stash = [
    'soldiers-edge',
    'padded-jack',
    'lucky-knucklebone',
    'oathkeeper',
    'dawnsliver',
    'wardens-mail',
    'hawks-eye-locket',
    'philosophers-ring',
    'giants-knuckle',
    'drakescale-coat',
  ];
  const { town } = t.g;
  for (const overlay of ['quests', 'smith', 'alchemist', 'inn', 'temple', 'waydoor']) {
    town.overlay = overlay;
    town.selection = 0;
    town.innRumor = 'They say the old kiln below still burns, and that something tends it.';
    look(overlay);
  }
  town.overlay = 'quests';
  town.boardPage = 'sagas';
  look('sagas');
  town.overlay = 'none';
  t.g.state = 'sheet';
  for (const page of [0, 1, 2]) {
    t.g.sheetPage = page;
    look(`sheet ${page}`);
  }
  t.g.state = 'inventory';
  look('pack');
  t.g.draftFlow.openRelicDraft();
  t.g.state = 'relic';
  look('relic');
  t.g.draftFlow.choices = [
    { kind: 'stat', id: 'str' },
    { kind: 'stat', id: 'con' },
    { kind: 'stat', id: 'dex' },
  ];
  t.g.draftFlow.index = 0;
  t.g.state = 'levelUp';
  look('level up');
  t.g.quests.activeQuest = { name: 'EMBERS BELOW' };
  t.g.quests.victoryLedger = {
    carried: 120,
    rewardGold: 100,
    rewardXp: 120,
    banked: 220,
    treasury: 999,
    bankedFinds: 2,
    dupeGold: 40,
    veiledNames: ['Ember Band', 'Thorn Mail'],
    curseName: 'WEAKNESS',
  };
  t.g.quests.victoryTimer = 5;
  t.g.state = 'victory';
  look('victory');
  t.g.quests.pendingInterlude = {
    sagaName: 'THE PALE PROCESSION',
    title: 'THE SHALLOW GRAVES',
    text: 'The dead walk in step below Lastlight, and someone calls the cadence. '.repeat(3),
  };
  t.g.quests.interludeTimer = 5;
  t.g.state = 'interlude';
  look('interlude');
  t.g.state = 'town';
  t.g.openRecap('slime');
  t.frame(150);
  look('recap');
}

describe('the upright pages', () => {
  it.each(TALL)('fit %i with thumb-sized buttons and words 11 CSS px on a 320 phone', height => {
    const t = rig(height);
    eachPage(t, name => {
      const lines = t.words().filter(line => line.text.trim() !== '');
      expect([name, lines.filter(line => line.size < 28)]).toEqual([name, []]);
      const regions = t.g.hits.all();
      expect([name, regions.length > 0]).toEqual([name, true]);
      for (const r of regions) {
        expect([name, r.w >= 110 && r.h >= 110]).toEqual([name, true]); // 44 CSS px at 320
        expect([name, r.x >= 0 && r.y >= 0 && r.x + r.w <= 800 && r.y + r.h <= height]).toEqual([name, true]);
      }
      for (const [i, a] of regions.entries()) {
        for (const b of regions.slice(i + 1)) {
          const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
          expect([name, apart]).toEqual([name, true]);
        }
      }
    });
  });

  it.each(TALL)('keeps the floor’s readouts and slots legible at %i', height => {
    const t = rig(height);
    toFloor(t);
    const hero = t.g.progression.character()!;
    hero.spells = [];
    t.frame(200);
    const small = t.words().filter(line => line.text.trim() !== '' && line.size < 28);
    // Numbers in the world are sized before the zoom; the next test has them.
    expect(small.filter(line => !/^[-+]?\d+$/.test(line.text))).toEqual([]);
    for (const r of t.g.hits.all()) expect(r.w >= 110 && r.h >= 110).toBe(true);
  });

  /** A message, a damage number and a price tag, all drawn inside the world. */
  function worldWords(height: number) {
    const t = rig(height);
    toFloor(t);
    t.frame(200);
    const { floatingText, merchantShop, player } = t.g;
    floatingText.push(player.x, player.y, 'THE LOCK HOLDS', '#fff');
    floatingText.push(player.x, player.y, '7', '#fff', 0.85);
    merchantShop.items = [{ product: 'potion', price: 150, x: player.x, y: player.y, sold: false }];
    const lines = t.words().filter(line => ['THE LOCK HOLDS', '7', '150g'].includes(line.text));
    return { sizes: lines.map(line => line.size).sort((a, b) => a - b), zoom: t.g.view().zoom };
  }

  it.each(TALL)('sets words inside the world 11 CSS px on a 320 phone at %i', height => {
    const { sizes, zoom } = worldWords(height);
    expect(sizes).toHaveLength(3);
    for (const size of sizes) expect(size * zoom).toBeGreaterThanOrEqual(28);
  });

  it('leaves the wide view’s world type as it was', () => {
    expect(worldWords(600).sizes).toEqual([15, 18, 18]);
  });
});
