// Three farms can be saved at once. Nothing writes over one without saying
// which and asking, and what is replaced can be brought back.

import { initGame, step } from '@/games/shared/gameTestHarness';
import { gameSaveKey } from '@/games/shared/save/GameSave';
import { SimFarmGame } from '../SimFarmGame';
import { parseSave } from '../sim/save';
import type { Farm } from '../sim/types';
import type { View } from '../ui/app';
import type { Session } from '../ui/session';
import threeSlots from './fixtures/save-v1-three-slots.json';

const KEY = gameSaveKey('sim-farm', 'guest');

/** Written by the game as it stood before this change: every slot in use. */
const seed = (change: (raw: typeof threeSlots) => void = () => {}) => {
  const raw = JSON.parse(JSON.stringify(threeSlots));
  change(raw);
  localStorage.setItem(KEY, JSON.stringify(raw));
};

const finishStory = (raw: typeof threeSlots) => {
  raw.farms.campaign.day = 144;
  (raw.farms.campaign as { over: unknown }).over = { won: true, goals: 3 };
};

function open() {
  const h = initGame(new SimFarmGame());
  const mouse = { x: 0, y: 0, down: false };
  const input = h.services.input as unknown as Record<string, unknown>;
  input.getMousePosition = () => ({ x: mouse.x, y: mouse.y });
  input.isMousePressed = (button = 0) => button === 0 && mouse.down;
  const written: string[] = [];
  (h.ctx as unknown as { fillText: unknown }).fillText = (value: string) => written.push(value);
  step(h, 3);
  const internals = h.game as unknown as { session: Session; view: View };
  const tap = (id: string) => {
    const w = internals.view.widgets.find(entry => entry.id === id);
    if (!w) throw new Error(`no widget ${id} on ${internals.session.screen}`);
    Object.assign(mouse, { x: w.x + w.w / 2, y: w.y + w.h / 2, down: true });
    step(h, 3);
    mouse.down = false;
    step(h, 3);
  };
  const words = () => {
    written.length = 0;
    step(h, 1);
    return written.join(' | ');
  };
  const session = internals.session;
  const has = (id: string) => internals.view.widgets.some(entry => entry.id === id);
  return { h, session, tap, words, has };
}

const stored = () => parseSave(JSON.parse(localStorage.getItem(KEY)!));
const slots = () => JSON.stringify(stored().farms);
const where = (farm: Farm | null) => farm && [farm.mode, farm.day, farm.money, farm.score];

describe('a save made before the change', () => {
  beforeEach(() => seed());

  it('loads with all three farms, each on its own button', () => {
    const t = open();
    const page = t.words();
    expect(page).toContain('Continue');
    expect(page).toContain('Summer, year 1'); // the story
    expect(page).toContain('Summer, year 2'); // Endless
    expect(where(t.session.save.farms.campaign)).toEqual(where(parseSave(threeSlots).farms.campaign));
    expect(where(t.session.save.farms.endless)).toEqual(where(parseSave(threeSlots).farms.endless));
    expect(t.session.save.farms.challenge?.challenge).toBe('keeper');
    t.tap('continue');
    expect(t.session.farm.mode).toBe('campaign');
    expect(t.session.farm.day).toBe(17);
  });

  it('asks before a new story, and keeping it changes nothing', () => {
    const t = open();
    const before = slots();
    t.tap('new');
    expect(t.session.screen).toBe('confirm');
    expect(t.words()).toContain('Your story farm (Summer, year 1)');
    t.tap('keep');
    expect(t.session.screen).toBe('title');
    expect(slots()).toBe(before);
  });

  it('asks before one challenge replaces another', () => {
    const t = open();
    const before = slots();
    t.tap('challenges');
    t.tap('challenge-dry');
    expect(t.session.screen).toBe('confirm');
    t.tap('keep');
    expect(t.session.screen).toBe('challenges');
    expect(slots()).toBe(before);
    t.tap('challenge-dry');
    t.tap('wipe');
    expect(stored().farms.challenge?.challenge).toBe('dry');
    expect(t.session.spare('challenge')?.challenge).toBe('keeper');
  });
});

describe('a finished story', () => {
  beforeEach(() => seed(finishStory));

  it('asks before New farm clears the valley', () => {
    const t = open();
    const before = slots();
    t.tap('new');
    expect(t.session.screen).toBe('confirm');
    expect(t.words()).toContain('Your finished valley (Winter, year 3)');
    t.tap('keep');
    expect(slots()).toBe(before);
  });

  it('asks before Keep farming writes over Endless, and cancelling keeps both', () => {
    const t = open();
    const before = slots();
    t.tap('continue');
    expect(t.session.screen).toBe('over');
    t.tap('again');
    expect(t.session.screen).toBe('confirm');
    expect(t.words()).toContain('Your Endless farm (Summer, year 2)');
    t.tap('keep');
    expect(t.session.screen).toBe('over');
    expect(slots()).toBe(before);
    expect(t.session.spare('endless')).toBeNull();
  });

  it('keeps a copy of the Endless farm it replaces, and can bring it back', () => {
    const t = open();
    const old = where(t.session.save.farms.endless);
    t.tap('continue');
    t.tap('again');
    t.tap('wipe');
    const valley = where(stored().farms.endless);
    expect(valley?.slice(0, 2)).toEqual(['endless', 144]);
    expect(stored().farms.campaign).toBeNull();

    // A later visit: the copy is still there, on its own key.
    const later = open();
    expect(where(later.session.spare('endless'))).toEqual(old);
    later.tap('restore-endless');
    expect(later.words()).toContain('Old Endless farm (Summer, year 2)');
    later.tap('wipe');
    expect(where(stored().farms.endless)).toEqual(old);
    // Nothing is lost by it: the valley is now the kept copy.
    expect(where(later.session.spare('endless'))).toEqual(valley);
  });

  it('leaves the slots alone when no copy can be written', () => {
    const t = open();
    const before = slots();
    const write = Storage.prototype.setItem;
    const spy = jest.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
      if (key.includes('spare')) throw new Error('full');
      write.call(this, key, value);
    });
    t.tap('continue');
    t.tap('again');
    t.tap('wipe');
    spy.mockRestore();
    expect(slots()).toBe(before);
  });
});

it('keeps no copy of a farm that never saw a night, so it cannot push a real one out', () => {
  seed();
  const t = open();
  t.tap('new');
  t.tap('wipe'); // the Summer story is set aside
  t.h.game.restart?.();
  const again = open();
  again.tap('new');
  again.tap('wipe'); // replacing a farm begun a moment ago
  expect(again.session.spare('campaign')?.day).toBe(17);
});
