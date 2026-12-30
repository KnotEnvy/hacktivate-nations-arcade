// A phone held upright gets a tall table. It must be the same game: the same
// taps on the same grid places pay the same, turning the phone mid-run keeps
// the run, and everything on the tall table can be read and pressed.

import { MemoryMatchGame } from '../MemoryMatchGame';
import { definition } from '../definition';
import { isTall, TALL_TOP, type Card } from '../entities/Card';
import { TABLES } from '../systems/rules';
import { quietCanvas } from '../testing/quietCanvas';
import { initGame, step, type Harness } from '@/games/shared/gameTestHarness';

jest.mock('../systems/device', () => ({
  isSmallScreen: () => true,
  isTouchScreen: () => true,
}));

/**
 * A 320px phone shows the 800-wide canvas at 0.4, the smallest there is:
 * 44 css px is 110 units, and 11 css px is 28.
 */
const BUTTON = 110;
const TEXT = 28;
/** The shortest and tallest canvas the shell hands out, and one between. */
const HEIGHTS = [1200, 1420, 1650];

type Box = { x: number; y: number; w: number; h: number };

interface Internals {
  cards: Card[];
  phase: string;
  reveal: unknown;
  compare: unknown;
  hintCooldown: number;
  tableIndex: number;
  timeLeft: number;
  startTable(index: number): void;
  beginRun(mode: 'classic' | 'timed', keyboard: boolean): void;
  layout: { originY: number; height: number; width: number; cardW: number };
  hud: {
    plates(): Record<'peek' | 'hint', Box>;
    modeTickets(): Record<'classic' | 'timed', Box>;
  };
}

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

const middle = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });

function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A game with a finger on it, on a canvas of the given height. */
function rig(height: number) {
  const h = initGame(new MemoryMatchGame());
  quietCanvas(h);
  h.game.resize?.(800, height);
  const touches: Array<{ id: number; x: number; y: number }> = [];
  (h.services.input.getTouches as jest.Mock).mockImplementation(() => [
    ...touches,
  ]);
  const g = h.game as unknown as Internals;
  const tap = (p: { x: number; y: number }) => {
    touches.push({ id: 1, ...p });
    step(h, 6);
    touches.length = 0;
    step(h, 2);
  };
  return { h, g, tap };
}

const until = (h: Harness, ok: () => boolean) => {
  for (let i = 0; i < 1200 && !ok(); i++) step(h, 1);
  expect(ok()).toBe(true);
};

/**
 * Plays a whole night by touch: a miss on each table, both assists, then every
 * pair. `turnAt` turns the phone over at that pair, and back a few later.
 */
function playNight(height: number, seed: number, turnAt?: number) {
  const random = jest.spyOn(Math, 'random').mockImplementation(seeded(seed));
  const { h, g, tap } = rig(height);
  const other = isTall(height) ? 600 : 1420;
  step(h, 10);
  tap(middle(g.hud.modeTickets().timed));
  let pairs = 0;
  for (let table = 0; table < TABLES.length; table++) {
    until(h, () => g.tableIndex === table && g.phase === 'play');
    const open = () => !g.compare && !g.reveal;
    const first = g.cards[0];
    const wrong = g.cards.find(c => c.value !== first.value)!;
    tap(middle(first));
    tap(middle(wrong));
    until(h, open);
    tap(middle(g.hud.plates().peek));
    until(h, open);
    tap(middle(g.hud.plates().hint));
    until(h, open);
    for (const card of [...g.cards]) {
      if (card.matched) continue;
      if (turnAt !== undefined && pairs === turnAt) {
        h.game.resize?.(800, other);
      }
      if (turnAt !== undefined && pairs === turnAt + 5) {
        h.game.resize?.(800, height);
      }
      const partner = g.cards.find(c => c !== card && c.value === card.value)!;
      tap(middle(card));
      tap(middle(partner));
      until(h, open);
      expect(card.matched).toBe(true);
      pairs++;
    }
  }
  until(h, () => h.game.isGameOver?.() === true);
  random.mockRestore();
  return h.game.getScore!();
}

describe('the upright table', () => {
  it('is asked for by the definition', () => {
    expect(definition.upright).toBe(true);
  });

  it.each(HEIGHTS)('fits every table on a %i tall canvas', height => {
    const { g } = rig(height);
    g.beginRun('classic', false);
    TABLES.forEach((def, i) => {
      g.startTable(i);
      const plates = Object.values(g.hud.plates());
      for (const plate of plates) {
        expect(Math.min(plate.w, plate.h)).toBeGreaterThanOrEqual(BUTTON);
        expect(plate.y + plate.h).toBeLessThanOrEqual(height);
      }
      expect(g.cards).toHaveLength(def.pairs * 2);
      g.cards.forEach((card, n) => {
        expect(Math.min(card.w, card.h)).toBeGreaterThanOrEqual(BUTTON);
        expect(card.x).toBeGreaterThanOrEqual(0);
        expect(card.x + card.w).toBeLessThanOrEqual(800);
        expect(card.y).toBeGreaterThanOrEqual(TALL_TOP);
        // Clear of the dealer's line, which sits above the plates.
        expect(card.y + card.h).toBeLessThanOrEqual(plates[0].y - 60);
        for (const other of g.cards.slice(n + 1)) {
          expect(overlaps(card, other)).toBe(false);
        }
      });
      // The whole width, less a margin.
      expect(g.layout.width).toBeGreaterThan(740);
    });
  });

  it.each(HEIGHTS)('stacks two large modes on a %i tall canvas', height => {
    const { g } = rig(height);
    const { classic, timed } = g.hud.modeTickets();
    expect(overlaps(classic, timed)).toBe(false);
    for (const t of [classic, timed]) {
      expect(t.w).toBeGreaterThanOrEqual(600);
      expect(t.h).toBeGreaterThanOrEqual(BUTTON);
      expect(t.y).toBeGreaterThanOrEqual(TALL_TOP);
      expect(t.y + t.h).toBeLessThan(height);
    }
  });

  it('letters its readouts and cards at 11 css px or more', () => {
    const { h, g } = rig(1200);
    const sizes: number[] = [];
    Object.defineProperty(h.ctx, 'font', {
      set: (font: string) => sizes.push(Number(/(\d+)px/.exec(font)?.[1])),
      get: () => '',
    });
    step(h, 3); // the mode card
    g.beginRun('classic', false);
    step(h, 3); // dealing
    until(h, () => g.phase === 'play');
    step(h, 30);
    expect(sizes.length).toBeGreaterThan(20);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(TEXT);
  });

  it('letters the shrunk end of a night at 42 or more', () => {
    const { h, g } = rig(1240);
    const sizes: number[] = [];
    Object.defineProperty(h.ctx, 'font', {
      set: (font: string) => sizes.push(Number(/(\d+)px/.exec(font)?.[1])),
      get: () => '',
    });
    g.beginRun('timed', false);
    until(h, () => g.phase === 'play');
    g.timeLeft = 0.1;
    until(h, () => h.game.isGameOver?.() === true);
    sizes.length = 0;
    h.game.render(h.ctx);
    expect(sizes.length).toBeGreaterThan(3);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(42);
  });
});

describe('the same game on either table', () => {
  it.each([3, 11])('pays the same night the same (seed %i)', seed => {
    const flat = playNight(600, seed);
    expect(flat.score).toBeGreaterThan(5000);
    expect(playNight(1420, seed)).toEqual(flat);
    expect(playNight(1200, seed)).toEqual(flat);
  });

  it('keeps the run when the phone turns over mid-table', () => {
    const still = playNight(600, 7);
    expect(playNight(1420, 7, 2)).toEqual(still);
    expect(playNight(600, 7, 17)).toEqual(still);
  });
});
