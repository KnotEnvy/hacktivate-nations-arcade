// The felt beside the cards: a tray the won pairs are laid in and, on a desk,
// the night's five tables. None of it may lie on a card, and none of it may
// change what a pair pays.

import { MemoryMatchGame } from '../MemoryMatchGame';
import {
  BOTTOM_BAND,
  sideWells,
  TALL_BOTTOM,
  TALL_TOP,
  TOP_BAND,
  type Box,
  type Card,
} from '../entities/Card';
import { TABLES } from '../systems/rules';
import { SFX } from '../systems/sfx';
import { FAN } from '../systems/Tray';
import { quietCanvas } from '../testing/quietCanvas';
import { initGame, step } from '@/games/shared/gameTestHarness';

interface Internals {
  cards: Card[];
  phase: string;
  compare: unknown;
  score: number;
  dress: {
    slots: Box[];
    wells: { tray: Box; ladder: Box } | null;
    trayWell?: Box | null;
  };
  layout: { stack?: { x: number; y: number }; cardW: number; cardH: number };
  tray: { won: unknown[] };
  beginRun(mode: 'classic' | 'timed', keyboard: boolean): void;
  startTable(index: number): void;
  pick(card: Card): boolean;
}

const overlaps = (a: Box, b: Box) =>
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const inside = (a: Box, b: Box) =>
  a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;

function rig(height = 600) {
  const h = initGame(new MemoryMatchGame());
  quietCanvas(h);
  if (height !== 600) h.game.resize?.(800, height);
  const g = h.game as unknown as Internals;
  g.beginRun('classic', false);
  return { h, g };
}

describe('the desk table', () => {
  it('keeps both wells and every place in the tray clear of the cards', () => {
    const { g } = rig();
    const wells = sideWells(800, 600, false)!;
    TABLES.forEach((def, i) => {
      g.startTable(i);
      expect(g.dress.wells).not.toBeNull();
      expect(g.dress.slots).toHaveLength(def.pairs);
      for (const well of [wells.tray, wells.ladder]) {
        expect(well.y).toBeGreaterThanOrEqual(TOP_BAND);
        expect(well.y + well.h).toBeLessThanOrEqual(600 - BOTTOM_BAND);
        for (const c of g.cards) expect(overlaps(well, c)).toBe(false);
      }
      g.dress.slots.forEach((slot, n) => {
        // A won pair is two cards, the second fanned out to the right.
        const pair = { ...slot, w: slot.w * (1 + FAN) };
        expect(inside(pair, wells.tray)).toBe(true);
        for (const other of g.dress.slots.slice(n + 1)) {
          expect(overlaps(pair, { ...other, w: other.w * (1 + FAN) })).toBe(
            false
          );
        }
      });
      // The deck waits on the tray while the table is dealt.
      const { stack, cardW, cardH } = g.layout;
      expect(stack).toBeDefined();
      expect(
        inside({ x: stack!.x, y: stack!.y, w: cardW, h: cardH }, wells.tray)
      ).toBe(true);
    });
  });
});

describe('the upright table', () => {
  it.each([1200, 1434, 1650])(
    'lays the tray between the readouts and the cards on a %i tall canvas',
    height => {
      const { g } = rig(height);
      TABLES.forEach((_, i) => {
        g.startTable(i);
        expect(g.dress.wells).toBeNull();
        const top = Math.min(...g.cards.map(c => c.y));
        for (const slot of g.dress.slots) {
          expect(slot.x).toBeGreaterThanOrEqual(0);
          expect(slot.x + slot.w).toBeLessThanOrEqual(800);
          expect(slot.y).toBeGreaterThanOrEqual(TALL_TOP);
          expect(slot.y + slot.h).toBeLessThan(top);
        }
      });
    }
  );

  it.each([1200, 1434, 1650, 1699])(
    'stands the cards taller where a %i tall felt allows, never wider',
    height => {
      const { g } = rig(height);
      TABLES.forEach((def, i) => {
        g.startTable(i);
        const { cardW, cardH } = g.layout;
        // The same columns across the width, so the width is as it was.
        expect(new Set(g.cards.map(c => c.x)).size).toBe(def.cols);
        expect(new Set(g.cards.map(c => c.y)).size).toBe(def.rows);
        expect(cardW * def.cols).toBeLessThanOrEqual(800);
        // Never squatter than they are wide, never a sliver.
        expect(cardH).toBeLessThanOrEqual(cardW * 1.48);
        for (const c of g.cards) {
          expect(c.y).toBeGreaterThanOrEqual(TALL_TOP);
          expect(c.y + c.h).toBeLessThanOrEqual(height - TALL_BOTTOM);
        }
      });
    }
  );

  it('fills a long phone: the first table gets taller cards and its tray', () => {
    const { g } = rig(1699);
    const { cardW, cardH } = g.layout;
    expect(cardH).toBeGreaterThan(cardW * 1.4);
    expect(g.dress.slots).toHaveLength(TABLES[0].pairs);
    const well = g.dress.trayWell!;
    expect(well).toBeTruthy();
    for (const slot of g.dress.slots) {
      // Under the tray's name, inside its walls, big enough to show a card.
      expect(inside(slot, well)).toBe(true);
      expect(slot.y).toBeGreaterThanOrEqual(well.y + 44);
      expect(slot.w).toBeGreaterThanOrEqual(80);
    }
  });

  it('has room for the tray on the first table of an ordinary phone', () => {
    const { g } = rig(1434);
    expect(g.dress.slots).toHaveLength(TABLES[0].pairs);
  });
});

describe('a found pair', () => {
  it('rings a chord that rises, long enough for the music to step back', () => {
    const notes = SFX.match.layers.filter(
      l => l.freq >= 500 && !('to' in l) && l.decay >= 0.3
    );
    // Each note enters after the last and sits above it.
    for (let i = 1; i < notes.length; i++) {
      expect(notes[i].freq!).toBeGreaterThan(notes[i - 1].freq!);
      expect(notes[i].delay ?? 0).toBeGreaterThan(notes[i - 1].delay ?? 0);
    }
    expect(notes.length).toBeGreaterThanOrEqual(4);
    // AudioManager lets an effect longer than 0.6s through the music.
    const length = Math.max(
      ...SFX.match.layers.map(l => (l.delay ?? 0) + l.decay)
    );
    expect(length).toBeGreaterThan(0.6);
  });

  it('goes to the tray and rings higher with each pair of a streak', () => {
    const { h, g } = rig();
    for (let i = 0; i < 600 && g.phase !== 'play'; i++) step(h, 1);
    const play = h.services.audio.playSfx as jest.Mock;
    const rates: number[] = [];
    for (let n = 0; n < 3; n++) {
      const a = g.cards.find(c => !c.matched)!;
      const b = g.cards.find(c => c !== a && c.value === a.value)!;
      play.mockClear();
      g.pick(a);
      g.pick(b);
      for (let i = 0; i < 200 && g.compare !== null; i++) step(h, 1);
      const bell = play.mock.calls.find(call => call[0] === SFX.match);
      expect(bell).toBeDefined();
      rates.push(bell![1]?.rate ?? 1);
      expect(g.tray.won).toHaveLength(n + 1);
    }
    expect(rates[0]).toBe(1);
    expect(rates[1]).toBeGreaterThan(rates[0]);
    expect(rates[2]).toBeGreaterThan(rates[1]);
    // What a pair pays is the rules' business: 100, 120, 140.
    expect(g.score).toBe(360);
  });
});
