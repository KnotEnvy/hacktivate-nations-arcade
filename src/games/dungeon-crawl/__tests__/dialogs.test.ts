// Every page the game stops on: what it says about its own keys, what a tap or
// a number does there, and whether it answers when it refuses.

import { DungeonCrawlGame } from '@/games/dungeon-crawl/DungeonCrawlGame';
import type { TownController } from '@/games/dungeon-crawl/town/TownController';
import { WORLD_ZOOM } from '@/games/dungeon-crawl/ui/draw';
import type { UiHits } from '@/games/dungeon-crawl/ui/hits';
import { initGame, type Harness } from '@/games/shared/gameTestHarness';

interface Internals {
  state: string;
  town: TownController;
  hits: UiHits;
  draftFlow: {
    classIndex: number;
    lineageIndex: number;
    relicIndex: number;
    index: number;
    choices: unknown[];
    openRelicDraft(): void;
  };
  progression: { character(): { gold: number; level: number; provisions: string[] } | null };
  openRecap(cause: string): void;
}

function rig() {
  const h = initGame(new DungeonCrawlGame());
  const g = h.game as unknown as Internals;
  const held = new Set<string>();
  let finger: { x: number; y: number } | null = null;
  const input = h.services.input as unknown as Record<string, jest.Mock>;
  input.isKeyPressed.mockImplementation((code: string) => held.has(code));
  input.isLeftPressed.mockImplementation(() => held.has('ArrowLeft'));
  input.isRightPressed.mockImplementation(() => held.has('ArrowRight'));
  input.isUpPressed.mockImplementation(() => held.has('ArrowUp'));
  input.isDownPressed.mockImplementation(() => held.has('ArrowDown'));
  input.getTouches.mockImplementation(() => (finger ? [{ id: 1, ...finger }] : []));

  // A monospace ruler, so names wrap in the test where they wrap on screen.
  const ctx = h.ctx as unknown as { font: string; measureText: jest.Mock; fillText: jest.Mock };
  ctx.measureText = jest.fn((text: string) => ({
    width: text.length * parseInt(/(\d+)px/.exec(ctx.font)?.[1] ?? '20', 10) * 0.6,
  }));

  const frame = (n = 1) => {
    for (let i = 0; i < n; i++) {
      h.game.update(1 / 60);
      h.game.render(h.ctx);
    }
  };
  const press = (code: string) => {
    held.add(code);
    frame();
    held.delete(code);
    frame();
  };
  const tap = (x: number, y: number) => {
    finger = { x, y };
    frame(6);
    finger = null;
    frame(2);
  };
  /** Everything written on the current frame. */
  const words = (): string[] => {
    ctx.fillText.mockClear();
    h.game.render(h.ctx);
    return ctx.fillText.mock.calls.map(call => String(call[0]));
  };
  frame();
  return { h: h as Harness, g, press, tap, frame, words };
}

type Rig = ReturnType<typeof rig>;

function toTown(t: Rig): void {
  t.press('Space'); // title
  t.press('Space'); // the first calling
  t.press('Space'); // the first bloodline
  expect(t.g.state).toBe('town');
}

function openCounter(t: Rig, overlay: TownController['overlay']): void {
  t.g.town.overlay = overlay;
  t.g.town.selection = 0;
  t.frame();
}

describe('a number key shows before it commits', () => {
  it('previews a calling and a bloodline, and waits for the confirm', () => {
    const t = rig();
    t.press('Space');
    t.press('Digit3');
    expect(t.g.state).toBe('classSelect');
    expect(t.g.draftFlow.classIndex).toBe(2);
    t.press('Space');
    expect(t.g.state).toBe('lineageSelect');
    t.press('Digit4');
    expect(t.g.state).toBe('lineageSelect');
    expect(t.g.draftFlow.lineageIndex).toBe(3);
    t.press('Space');
    expect(t.g.state).toBe('town');
  });

  it('previews a relic without claiming it', () => {
    const t = rig();
    toTown(t);
    t.g.draftFlow.openRelicDraft();
    t.g.state = 'relic';
    t.press('Digit2');
    expect(t.g.state).toBe('relic');
    expect(t.g.draftFlow.relicIndex).toBe(1);
  });

  it('previews a training without taking it', () => {
    const t = rig();
    toTown(t);
    t.g.draftFlow.choices = [
      { kind: 'stat', id: 'str' },
      { kind: 'stat', id: 'con' },
    ];
    t.g.draftFlow.index = 0;
    t.g.state = 'levelUp';
    t.press('Digit2');
    expect(t.g.state).toBe('levelUp');
    expect(t.g.draftFlow.index).toBe(1);
  });
});

describe('key hints follow the layout', () => {
  it('says up and down on every page whose choices are stacked', () => {
    const t = rig();
    t.press('Space');
    const pages = [t.words()];
    t.press('Space');
    pages.push(t.words());
    t.press('Space');
    for (const overlay of ['quests', 'smith', 'alchemist', 'inn', 'temple', 'waydoor'] as const) {
      openCounter(t, overlay);
      pages.push(t.words());
    }
    t.g.town.overlay = 'quests';
    t.g.town.boardPage = 'sagas';
    pages.push(t.words());
    t.g.town.overlay = 'none';
    t.g.draftFlow.openRelicDraft();
    t.g.state = 'relic';
    pages.push(t.words());

    for (const page of pages) {
      const text = page.join(' | ');
      expect(text).toContain('UP/DOWN');
      expect(text).not.toMatch(/LEFT\/RIGHT (choose|patrons)|LEFT\/RIGHT · SPACE/);
    }
  });

  it('moves down the quest board with down, and turns its page with right', () => {
    const t = rig();
    toTown(t);
    openCounter(t, 'quests');
    t.press('ArrowDown');
    expect(t.g.town.boardPage).toBe('quests');
    expect(t.g.town.selection).toBe(1);
    t.press('ArrowRight');
    expect(t.g.town.boardPage).toBe('sagas');
    expect(t.g.town.selection).toBe(0);
    t.press('ArrowDown');
    expect(t.g.town.selection).toBe(1);
    t.press('ArrowLeft');
    expect(t.g.town.boardPage).toBe('quests');
  });
});

it('labels the chapter on every saga, however long its name', () => {
  const t = rig();
  toTown(t);
  openCounter(t, 'quests');
  t.g.town.boardPage = 'sagas';
  const tags = t.words().filter(line => /^CHAPTER \d+ OF \d+$/.test(line));
  expect(tags).toHaveLength(4); // a new hero sees four tales
});

describe('a counter answers', () => {
  it('says the purse is short', () => {
    const t = rig();
    toTown(t);
    openCounter(t, 'smith');
    t.g.progression.character()!.gold = 0;
    t.press('Space');
    expect(t.words().join(' ')).toContain('NOT ENOUGH GOLD');
  });

  it('shows the refusal over the open counter, not behind it', () => {
    const t = rig();
    toTown(t);
    t.frame(200); // the arrival banner fades
    openCounter(t, 'alchemist');
    const hero = t.g.progression.character()!;
    hero.gold = 1000;
    t.press('Space'); // buy
    t.press('Space'); // and again
    expect(t.words().join(' ')).toContain('ALREADY PACKED');
  });

  it('has another word to say when asked for one', () => {
    const t = rig();
    toTown(t);
    openCounter(t, 'inn');
    const town = t.g.town;
    const ctx = { hero: null, pickRumor: (pool: readonly string[]) => pool[0], playSound: jest.fn() };
    town.select(1, ctx);
    const first = town.innRumor;
    town.update({
      dt: 1 / 60,
      input: {
        isKeyPressed: code => code === 'Space',
        isLeftPressed: () => false,
        isRightPressed: () => false,
        isUpPressed: () => false,
        isDownPressed: () => false,
      },
      edges: {
        interactWas: false,
        confirmWas: false,
        navLeftWas: false,
        navRightWas: false,
        navUpWas: false,
        navDownWas: false,
      },
      player: null as never,
      save: jest.fn(),
      showBanner: jest.fn(),
      depart: jest.fn(),
      onCurseLifted: jest.fn(),
      onAscended: jest.fn(),
      ...ctx,
    });
    expect(town.innRumor).not.toBe(first);
  });
});

it('tells the fallen what is kept and what is lost', () => {
  const t = rig();
  toTown(t);
  t.g.openRecap('skeleton');
  t.frame(30);
  const text = t.words().join(' | ');
  expect(text).toMatch(/KEPT: .*XP.*treasury/);
  expect(text).toMatch(/LOST: .*gold.*relics.*finds/);
});

it('leaves a finished run with nothing to press', () => {
  const t = rig();
  toTown(t);
  t.g.openRecap('skeleton');
  t.frame(90); // past the input lockout
  expect(t.words().join(' ')).toContain('CONTINUE');
  t.h.game.finishRun?.();
  expect(t.words().join(' ')).not.toMatch(/CONTINUE|RETIRE/);
  expect(t.words().join(' ')).toContain('YOU HAVE FALLEN');
});

// The playtest called these buttons dead. With a finger held as long as a real
// one is, they are not; this keeps it so.
/** Tap a town station where it shows on screen. */
function tapBuilding(t: Rig, station: 'quests' | 'gate'): void {
  const { camX, camY, town } = t.g as unknown as {
    camX: number;
    camY: number;
    town: { spots: Record<string, { x: number; y: number }> };
  };
  const spot = town.spots[station];
  t.tap((spot.x - camX) * WORLD_ZOOM, (spot.y - camY) * WORLD_ZOOM);
}

it('goes from the title to the first floor on taps alone', () => {
  const t = rig();
  t.tap(400, 430); // title
  t.tap(180, 135); // a calling
  t.tap(654, 544); // CHOOSE
  t.tap(180, 135); // a bloodline
  t.tap(654, 544); // FORGE
  expect(t.g.state).toBe('town');
  expect(t.words().join(' ')).toContain('TAP THE QUEST BOARD');
  tapBuilding(t, 'quests'); // no walking: tap the board where it stands
  expect(t.g.town.overlay).toBe('quests');
  t.tap(394, 118); // SAGAS tab
  expect(t.g.town.boardPage).toBe('sagas');
  t.tap(150, 118); // CONTRACTS tab
  expect(t.g.town.boardPage).toBe('quests');
  t.tap(146, 544); // CLOSE
  expect(t.g.town.overlay).toBe('none');
  tapBuilding(t, 'gate');
  t.tap(654, 544); // DEPART
  expect(t.g.state).toBe('interlude');
  t.frame(70);
  t.tap(400, 482); // CONTINUE
  expect(t.g.state).toBe('playing');
});
